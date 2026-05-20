"""
Ask Anything Route — /ai/query
Grounded Q&A with session support, citation linking, and follow-up suggestions.
(SDD Features #11–#15, PRD §6.2)
"""

from fastapi import APIRouter, HTTPException, Header
from pydantic import BaseModel, Field
from typing import Optional, List, Dict, Any
import time

from ..services.llm_orchestrator import (
    call_llm, build_system_prompt, build_context_block,
    truncate_context_to_budget
)
from ..services.citation_linker import link_answer_citations
from ..services.grounding_validator import validate_grounding
from ..services.session_manager import (
    get_or_create_session, add_message, get_conversation_history,
    set_retrieval_cache, get_retrieval_cache, get_session_info,
    end_session, list_active_sessions
)

router = APIRouter()


# ── Request/Response Models ───────────────────────────────────────────────────

class QueryRequest(BaseModel):
    question: str = Field(..., min_length=3, description="Natural language question")
    context_type: str = Field(default="", description="CALL | DEAL | ACCOUNT | CONTACT")
    context_id: str = Field(default="", description="Scoped entity ID")
    session_id: str = Field(default="", description="Session ID for multi-turn")
    chunks: List[Dict[str, Any]] = Field(default=[], description="Retrieved data chunks")
    crm_data: Dict[str, Any] = Field(default={}, description="CRM field data")
    email_data: List[Dict[str, Any]] = Field(default=[], description="Email data")
    org_id: str = ""
    user_id: str = ""
    model: str = "groq/llama-3.3-70b-versatile"


class QueryResponse(BaseModel):
    answer: str
    citations: List[Dict[str, Any]]
    follow_up_questions: List[str]
    session_id: str
    metadata: Dict[str, Any]


class EscalateRequest(BaseModel):
    """Escalate an Ask Anything query to Deep Researcher (PRD §5.4)."""
    session_id: str
    question: str = ""
    context_type: str = ""
    context_id: str = ""
    scope: str = ""
    period_days: int = 30


# ── Endpoints ─────────────────────────────────────────────────────────────────

@router.post("/ask", response_model=QueryResponse)
async def ask_anything(
    request: QueryRequest,
    x_api_key: Optional[str] = Header(None),
):
    """
    Ask Anything pipeline (SDD Features #11–15, PRD §6.2):
    1. Get or create session
    2. Retrieve relevant context (chunks passed from NestJS)
    3. Build prompt with conversation history + grounding rules
    4. Call LLM
    5. Link citations to answer
    6. Validate grounding
    7. Generate follow-up suggestions
    8. Return grounded answer with citations
    """
    api_key = x_api_key or ""
    start_time = time.time()

    # Step 1: Session management
    session = get_or_create_session(
        session_id=request.session_id or None,
        user_id=request.user_id,
        org_id=request.org_id,
        context_type=request.context_type,
        context_id=request.context_id,
    )
    session_id = session["session_id"]

    # Add user message to session
    add_message(session_id, "user", request.question)

    # Step 2: Prepare context
    retrieval_context = request.chunks or []

    # Use cached retrieval if available and no new chunks provided
    if not retrieval_context:
        cached = get_retrieval_cache(session_id)
        if cached:
            retrieval_context = cached
    else:
        # Cache for follow-up queries
        set_retrieval_cache(session_id, retrieval_context)

    # Build context block
    context = build_context_block(
        chunks=retrieval_context,
        crm_data=request.crm_data if request.crm_data else None,
        email_data=request.email_data if request.email_data else None,
    )
    context = truncate_context_to_budget(context)

    # Step 3: Build prompt with conversation history
    conversation_history = get_conversation_history(session_id)
    system_prompt = build_system_prompt("ask_anything")

    # Build user prompt with history
    history_text = ""
    if len(conversation_history) > 2:  # Has prior turns
        history_text = "\nCONVERSATION HISTORY:\n"
        for msg in conversation_history[:-1]:  # Exclude current question
            history_text += f"{msg['role'].upper()}: {msg['content']}\n"

    user_prompt = ""
    if history_text:
        user_prompt += history_text + "\n"
    user_prompt += f"CURRENT QUESTION: {request.question}\n"
    if request.context_type:
        user_prompt += f"SCOPE: {request.context_type}"
        if request.context_id:
            user_prompt += f" (ID: {request.context_id})"
        user_prompt += "\n"
    user_prompt += f"\nCONTEXT:\n{context}"

    messages = [
        {"role": "system", "content": system_prompt},
        {"role": "user", "content": user_prompt},
    ]

    # Step 4: Call LLM
    result = await call_llm(messages, task_type="ask_anything", api_key=api_key)

    if result.get("error") or not result.get("content"):
        # Handle error per PRD §6.2.8
        error_msg = result.get("error", "Failed to generate answer")
        return QueryResponse(
            answer=f"I was unable to answer your question. {error_msg}",
            citations=[],
            follow_up_questions=["Could you rephrase your question?", "Try narrowing the scope."],
            session_id=session_id,
            metadata={"error": error_msg, "status": "FAILED"},
        )

    content = result["content"]

    # Step 5: Link citations
    linked = link_answer_citations(content, retrieval_context)

    # Step 6: Grounding validation
    grounding = validate_grounding(content, retrieval_context, task_type="ask_anything")

    answer = linked.get("answer", content.get("answer", ""))
    follow_ups = linked.get("followUpQuestions", [])

    # Handle insufficient data (PRD §6.2.8)
    if not answer or (grounding.get("pass_rate", 0) < 0.3 and retrieval_context):
        answer = (
            "I don't have enough relevant information in the available data to answer this question confidently. "
            "The available context may not cover this topic."
        )
        if not retrieval_context:
            answer = "No data is available for this scope. Please ensure data has been ingested for this context."

    # Step 7: Add assistant response to session
    add_message(session_id, "assistant", answer, linked.get("citations", []))

    latency_ms = int((time.time() - start_time) * 1000)

    return QueryResponse(
        answer=answer,
        citations=linked.get("citations", []),
        follow_up_questions=follow_ups[:5],
        session_id=session_id,
        metadata={
            "model_used": result.get("model_used", "unknown"),
            "tokens": result.get("tokens", {}),
            "latency_ms": latency_ms,
            "grounding_rate": grounding.get("pass_rate", 0),
            "citation_count": linked.get("citation_count", 0),
            "session_turn": len(get_conversation_history(session_id)) // 2,
            "context_chunks_used": len(retrieval_context),
        },
    )


@router.post("/escalate")
async def escalate_to_research(request: EscalateRequest):
    """
    Escalate an Ask Anything session to Deep Researcher (PRD §5.4).
    Transfers context, scope, and question to a research job.
    """
    session_info = get_session_info(request.session_id)
    question = request.question

    if session_info and not question:
        # Use last user message from session as research query
        from ..services.session_manager import get_session
        session = get_session(request.session_id)
        if session and session["messages"]:
            user_msgs = [m for m in session["messages"] if m["role"] == "user"]
            if user_msgs:
                question = user_msgs[-1]["content"]

    if not question:
        raise HTTPException(400, "No question available for escalation")

    return {
        "escalated": True,
        "research_query": question,
        "context_type": request.context_type or (session_info or {}).get("context_type", ""),
        "context_id": request.context_id or (session_info or {}).get("context_id", ""),
        "scope": request.scope,
        "period_days": request.period_days,
        "from_session": request.session_id,
        "message": "Query escalated to Deep Researcher. Submit this to /ai/research/submit.",
    }


@router.get("/sessions")
async def get_sessions(user_id: str = ""):
    """List active Ask Anything sessions."""
    sessions = list_active_sessions(user_id if user_id else None)
    return {"sessions": sessions, "count": len(sessions)}


@router.delete("/sessions/{session_id}")
async def delete_session(session_id: str):
    """End an Ask Anything session."""
    ended = end_session(session_id)
    if not ended:
        raise HTTPException(404, "Session not found")
    return {"ended": True, "session_id": session_id}
