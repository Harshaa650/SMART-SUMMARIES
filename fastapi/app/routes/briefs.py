"""
Brief Generation Route — /ai/briefs
Enhanced summarization with template-driven brief generation,
citation linking, grounding validation, and 4 brief types.
(SDD Feature #1, PRD §6.1)
"""

from fastapi import APIRouter, HTTPException, Header
from pydantic import BaseModel, Field
from typing import Optional, List, Dict, Any
import uuid
import time

from ..services.llm_orchestrator import (
    call_llm, build_system_prompt, build_context_block,
    truncate_context_to_budget
)
from ..services.citation_linker import link_citations
from ..services.grounding_validator import validate_grounding
from ..services.long_context_pipeline import process_long_context

router = APIRouter()


# ── Request/Response Models ───────────────────────────────────────────────────

class BriefGenerateRequest(BaseModel):
    context_type: str = Field(..., description="CALL | DEAL | ACCOUNT | CONTACT")
    context_id: str = Field(default="", description="ID of the call/deal/account/contact")
    template_id: str = Field(default="", description="Template ID to use")
    scope: str = Field(default="THIS_CALL", description="Scope: THIS_CALL | THIS_DEAL | ENTIRE_ACCOUNT")
    period_days: int = Field(default=30, description="Time window in days")
    chunks: List[Dict[str, Any]] = Field(default=[], description="Pre-fetched data chunks")
    crm_data: Dict[str, Any] = Field(default={}, description="CRM field data")
    email_data: List[Dict[str, Any]] = Field(default=[], description="Email data")
    template_sections: List[Dict[str, Any]] = Field(default=[], description="Template section definitions")
    org_id: str = ""
    user_id: str = ""
    parent_brief_id: str = Field(default="", description="For regeneration: parent brief ID")
    model: str = "groq/llama-3.3-70b-versatile"


class BriefSection(BaseModel):
    section_id: str
    title: str
    summary: str = ""
    bullets: List[Dict[str, Any]]
    data_sources_used: List[str]
    grounding_rate: float
    status: str = "COMPLETED"


class BriefResponse(BaseModel):
    brief_id: str
    context_type: str
    context_id: str
    template_id: str
    scope: str
    period_days: int
    status: str
    sections: List[BriefSection]
    metadata: Dict[str, Any]
    generated_at: str


# ── Default Template Sections (when no template specified) ────────────────────

DEFAULT_SECTIONS = {
    "CALL": [
        {"name": "Key Themes", "ai_question": "What were the main themes and topics discussed?", "data_sources": ["CALLS"]},
        {"name": "Objections Raised", "ai_question": "What objections or concerns did the customer raise?", "data_sources": ["CALLS"]},
        {"name": "Next Steps", "ai_question": "What action items and next steps were agreed upon?", "data_sources": ["CALLS"]},
        {"name": "Sentiment", "ai_question": "What was the overall sentiment and tone?", "data_sources": ["CALLS"]},
        {"name": "Follow-ups", "ai_question": "What follow-up commitments were made?", "data_sources": ["CALLS"]},
    ],
    "DEAL": [
        {"name": "Deal Health", "ai_question": "What is the current health and status of this deal?", "data_sources": ["CALLS", "EMAILS", "CRM"]},
        {"name": "Recent Activity", "ai_question": "What key activities occurred in the recent period?", "data_sources": ["CALLS", "EMAILS", "CRM"]},
        {"name": "Risks & Blockers", "ai_question": "What risks or blockers exist?", "data_sources": ["CALLS", "EMAILS"]},
        {"name": "Champions & Stakeholders", "ai_question": "Who are key stakeholders and is there an identified champion?", "data_sources": ["CALLS", "EMAILS", "CRM"]},
        {"name": "Recommended Actions", "ai_question": "What actions should be taken to advance this deal?", "data_sources": ["CALLS", "EMAILS", "CRM"]},
    ],
    "ACCOUNT": [
        {"name": "Relationship Summary", "ai_question": "What is the overall state of the relationship with this account?", "data_sources": ["CALLS", "EMAILS", "CRM"]},
        {"name": "Open Deals", "ai_question": "What deals are currently active?", "data_sources": ["CRM"]},
        {"name": "Cross-Deal Themes", "ai_question": "What recurring themes emerge across interactions?", "data_sources": ["CALLS", "EMAILS"]},
        {"name": "Risk Assessment", "ai_question": "What account-level risks should be monitored?", "data_sources": ["CALLS", "EMAILS", "CRM"]},
        {"name": "Opportunities", "ai_question": "What expansion or upsell opportunities exist?", "data_sources": ["CALLS", "EMAILS", "CRM"]},
    ],
    "CONTACT": [
        {"name": "Interaction History", "ai_question": "What has this contact discussed and what do they care about?", "data_sources": ["CALLS", "EMAILS"]},
        {"name": "Key Concerns", "ai_question": "What objections or concerns has this contact raised?", "data_sources": ["CALLS", "EMAILS"]},
        {"name": "Relationship Notes", "ai_question": "What is the relationship dynamic with this contact?", "data_sources": ["CALLS", "EMAILS", "CRM"]},
        {"name": "Recommended Approach", "ai_question": "How should the rep approach this contact in the next conversation?", "data_sources": ["CALLS", "EMAILS"]},
    ],
}


@router.post("/generate", response_model=BriefResponse)
async def generate_brief(
    request: BriefGenerateRequest,
    x_api_key: Optional[str] = Header(None),
):
    """
    Full brief generation pipeline (SDD Feature #1):
    1. Resolve template sections
    2. Check for long-context → map-reduce if needed
    3. Generate each section via LLM
    4. Link citations for every bullet
    5. Validate grounding
    6. Assemble final brief
    """
    brief_id = uuid.uuid4().hex
    api_key = x_api_key or ""

    # Step 1: Resolve template sections
    sections_config = request.template_sections
    if not sections_config:
        sections_config = DEFAULT_SECTIONS.get(request.context_type, DEFAULT_SECTIONS["CALL"])

    # Step 2: Check data volume → long-context pipeline if needed
    all_chunks = request.chunks
    long_ctx_result = await process_long_context(
        chunks=all_chunks,
        instruction=f"Generate a {request.context_type} brief",
        task_type="brief_section",
        api_key=api_key,
    )

    # Prepare retrieval context for citation linking
    retrieval_context = all_chunks if all_chunks else []

    # Build context block
    context = build_context_block(
        chunks=all_chunks,
        crm_data=request.crm_data if request.crm_data else None,
        email_data=request.email_data if request.email_data else None,
    )
    context = truncate_context_to_budget(context)

    # Step 3: Generate each section
    generated_sections = []
    total_tokens = {"prompt": 0, "completion": 0}
    total_stripped = 0

    for i, sec_config in enumerate(sections_config):
        section_result = await _generate_section(
            sec_config=sec_config,
            context=context,
            context_type=request.context_type,
            retrieval_context=retrieval_context,
            api_key=api_key,
            model=request.model,
        )
        generated_sections.append(section_result["section"])
        total_stripped += section_result.get("stripped_count", 0)
        tokens = section_result.get("tokens", {})
        total_tokens["prompt"] += tokens.get("prompt", 0)
        total_tokens["completion"] += tokens.get("completion", 0)

    return BriefResponse(
        brief_id=brief_id,
        context_type=request.context_type,
        context_id=request.context_id,
        template_id=request.template_id,
        scope=request.scope,
        period_days=request.period_days,
        status="COMPLETED",
        sections=[BriefSection(**s) for s in generated_sections],
        metadata={
            "model_used": request.model,
            "tokens_used": total_tokens,
            "sections_generated": len(generated_sections),
            "bullets_stripped": total_stripped,
            "used_map_reduce": long_ctx_result.get("used_map_reduce", False),
            "chunks_processed": len(all_chunks),
            "is_regeneration": bool(request.parent_brief_id),
        },
        generated_at=time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
    )


async def _generate_section(
    sec_config: dict,
    context: str,
    context_type: str,
    retrieval_context: list,
    api_key: str,
    model: str,
) -> dict:
    """Generate a single brief section with citation linking + grounding."""
    section_name = sec_config.get("name", "Section")
    ai_question = sec_config.get("ai_question", "Analyze the context.")
    instructions = sec_config.get("instructions", "")

    system_prompt = build_system_prompt("brief_section")
    user_prompt = (
        f"SECTION: {section_name}\n"
        f"QUESTION: {ai_question}\n"
    )
    if instructions:
        user_prompt += f"INSTRUCTIONS: {instructions}\n"
    user_prompt += f"\nCONTEXT TYPE: {context_type}\n\nCONTEXT:\n{context}"

    messages = [
        {"role": "system", "content": system_prompt},
        {"role": "user", "content": user_prompt},
    ]

    result = await call_llm(messages, task_type="brief_section", api_key=api_key)

    if result.get("error") or not result.get("content"):
        return {
            "section": {
                "section_id": f"sec_{uuid.uuid4().hex[:8]}",
                "title": section_name,
                "summary": f"Generation failed: {result.get('error', 'Unknown error')}",
                "bullets": [],
                "data_sources_used": sec_config.get("data_sources", []),
                "grounding_rate": 0,
                "status": "FAILED",
            },
            "stripped_count": 0,
            "tokens": {},
        }

    content = result["content"]

    # Citation linking
    linked = link_citations(content, retrieval_context)

    # Grounding validation
    grounding = validate_grounding({"bullets": linked["bullets"]}, retrieval_context)

    return {
        "section": {
            "section_id": f"sec_{uuid.uuid4().hex[:8]}",
            "title": section_name,
            "summary": "",
            "bullets": [
                {
                    "bulletId": b.get("bulletId", ""),
                    "text": b.get("text", ""),
                    "citations": b.get("citations", []),
                }
                for b in grounding.get("grounded", linked["bullets"])
            ],
            "data_sources_used": sec_config.get("data_sources", []),
            "grounding_rate": grounding.get("pass_rate", 1.0),
            "status": "COMPLETED",
        },
        "stripped_count": linked.get("stripped_count", 0),
        "tokens": result.get("tokens", {}),
    }


@router.get("/latest")
async def get_latest_brief(
    context_type: str = "CALL",
    context_id: str = "",
):
    """
    Get the latest brief for a given context (SDD §7).
    Returns null if no brief exists (empty state per PRD §9.6).
    """
    # This would query Supabase in production — stub for now
    return {
        "brief": None,
        "context_type": context_type,
        "context_id": context_id,
        "message": "No brief found for this context. Generate one to get started.",
    }
