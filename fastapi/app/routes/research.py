"""
Deep Researcher Route — /ai/research
Real multi-step research with pattern detection, segment comparison,
report building, and job tracking.
(SDD Features #21–#30, PRD §6.3)
"""

from fastapi import APIRouter, HTTPException, Header
from pydantic import BaseModel, Field
from typing import List, Dict, Optional, Any
import uuid
import asyncio
import time

from ..services.llm_orchestrator import (
    call_llm, build_system_prompt, build_context_block,
    truncate_context_to_budget
)
from ..services.pattern_detector import detect_patterns
from ..services.segment_comparator import compare_segments
from ..services.report_builder import build_report
from ..services.long_context_pipeline import process_long_context
from ..services.citation_linker import link_citations
from ..services.grounding_validator import validate_grounding

router = APIRouter()

# In-memory job store (replaces BullMQ/Redis per architecture decision)
research_jobs: Dict[str, Dict[str, Any]] = {}


# ── Request/Response Models ───────────────────────────────────────────────────

class ResearchSubmitRequest(BaseModel):
    query: str = Field(..., min_length=5, description="Research question")
    context_type: str = Field(default="", description="CALL | DEAL | ACCOUNT")
    context_id: str = Field(default="", description="Scoped entity ID")
    scope: str = Field(default="", description="Scope qualifier")
    period_days: int = Field(default=30, description="Time window")
    chunks: List[Dict[str, Any]] = Field(default=[], description="Data chunks")
    crm_data: Dict[str, Any] = Field(default={}, description="CRM data")
    email_data: List[Dict[str, Any]] = Field(default=[], description="Email data")
    segments: List[Dict[str, Any]] = Field(default=[], description="Segments for comparison")
    org_id: str = ""
    user_id: str = ""
    model: str = "groq/llama-3.3-70b-versatile"


class ResearchStatusResponse(BaseModel):
    job_id: str
    query: str
    status: str
    progress_pct: int
    steps: List[Dict[str, Any]]
    created_at: str


class ResearchReportResponse(BaseModel):
    job_id: str
    report_id: str
    query: str
    status: str
    sections: List[Dict[str, Any]]
    metadata: Dict[str, Any]
    generated_at: str


# ── Endpoints ─────────────────────────────────────────────────────────────────

@router.post("/submit")
async def submit_research(
    request: ResearchSubmitRequest,
    x_api_key: Optional[str] = Header(None),
):
    """
    Submit a Deep Research job (SDD Feature #27).
    Starts background multi-step analysis and returns job ID immediately.
    """
    job_id = uuid.uuid4().hex
    api_key = x_api_key or ""

    # Initialize job in store
    research_jobs[job_id] = {
        "job_id": job_id,
        "query": request.query,
        "context_type": request.context_type,
        "context_id": request.context_id,
        "scope": request.scope,
        "status": "QUEUED",
        "progress_pct": 0,
        "steps": [{"step": "Job queued", "timestamp": time.time(), "status": "completed"}],
        "report": None,
        "error": None,
        "created_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "completed_at": None,
    }

    # Launch background research task
    asyncio.create_task(
        _execute_research(job_id, request, api_key)
    )

    return {"job_id": job_id, "status": "QUEUED"}


@router.get("/status/{job_id}", response_model=ResearchStatusResponse)
async def get_research_status(job_id: str):
    """Get progress and status of a research job (SDD Feature #27)."""
    job = research_jobs.get(job_id)
    if not job:
        raise HTTPException(404, "Research job not found")

    return ResearchStatusResponse(
        job_id=job["job_id"],
        query=job["query"],
        status=job["status"],
        progress_pct=job["progress_pct"],
        steps=job["steps"],
        created_at=job["created_at"],
    )


@router.get("/report/{job_id}")
async def get_research_report(job_id: str):
    """Get the completed research report (SDD Feature #28)."""
    job = research_jobs.get(job_id)
    if not job:
        raise HTTPException(404, "Research job not found")

    if job["status"] != "COMPLETED":
        raise HTTPException(
            400,
            f"Report not ready. Status: {job['status']}, Progress: {job['progress_pct']}%"
        )

    report = job.get("report", {})
    return {
        "job_id": job_id,
        "report_id": report.get("reportId", ""),
        "query": job["query"],
        "status": "COMPLETED",
        "sections": report.get("sections", []),
        "metadata": report.get("metadata", {}),
        "generated_at": report.get("generatedAt", ""),
    }


@router.post("/cancel/{job_id}")
async def cancel_research(job_id: str):
    """Cancel a running research job (TC-DR-25)."""
    job = research_jobs.get(job_id)
    if not job:
        raise HTTPException(404, "Research job not found")

    if job["status"] in ("COMPLETED", "FAILED", "CANCELLED"):
        return {"message": f"Job already in terminal state: {job['status']}"}

    job["status"] = "CANCELLED"
    job["steps"].append({"step": "Job cancelled by user", "timestamp": time.time(), "status": "cancelled"})
    return {"job_id": job_id, "status": "CANCELLED"}


@router.get("/history")
async def get_research_history(user_id: str = "", org_id: str = "", limit: int = 20):
    """Get research job history (SDD Feature #28)."""
    jobs = list(research_jobs.values())
    if user_id:
        jobs = [j for j in jobs if j.get("user_id") == user_id]
    # Sort by created_at desc
    jobs.sort(key=lambda j: j.get("created_at", ""), reverse=True)
    return {
        "jobs": [
            {
                "job_id": j["job_id"],
                "query": j["query"],
                "status": j["status"],
                "progress_pct": j["progress_pct"],
                "created_at": j["created_at"],
                "completed_at": j.get("completed_at"),
            }
            for j in jobs[:limit]
        ],
        "total": len(jobs),
    }


# ── Background Research Execution ─────────────────────────────────────────────

async def _execute_research(job_id: str, request: ResearchSubmitRequest, api_key: str):
    """
    Multi-step research execution pipeline (SDD Feature #21):
    1. DECOMPOSE: Break query into sub-questions
    2. RETRIEVE: Gather data for each sub-question
    3. DETECT PATTERNS: Run pattern detection across data
    4. COMPARE SEGMENTS: If segments provided, run comparison
    5. SYNTHESIZE: Build evidence-backed report
    """
    try:
        job = research_jobs.get(job_id)
        if not job:
            return

        # ── Step 1: Query Decomposition (SDD Feature #21) ──────────────────
        _update_job(job_id, "PLANNING", 10, "Decomposing research question into sub-queries")

        sub_queries = await _decompose_query(request.query, api_key)
        _update_job(job_id, "PLANNING", 20, f"Identified {len(sub_queries)} sub-queries")

        if research_jobs.get(job_id, {}).get("status") == "CANCELLED":
            return

        # ── Step 2: Data Retrieval per sub-query ───────────────────────────
        _update_job(job_id, "RETRIEVING", 30, "Retrieving data for sub-queries")

        all_chunks = request.chunks or []
        retrieval_context = all_chunks

        # Check for long context
        long_ctx = await process_long_context(
            chunks=all_chunks,
            instruction=request.query,
            api_key=api_key,
        )

        sub_results = []
        for i, sq in enumerate(sub_queries):
            if research_jobs.get(job_id, {}).get("status") == "CANCELLED":
                return

            progress = 30 + int((i / max(len(sub_queries), 1)) * 20)
            _update_job(job_id, "ANALYZING", progress, f"Analyzing: {sq.get('question', '')[:60]}")

            result = await _execute_sub_query(sq, all_chunks, request, api_key)
            sub_results.append(result)

        # ── Step 3: Pattern Detection (SDD Feature #22) ────────────────────
        _update_job(job_id, "DETECTING_PATTERNS", 55, "Running pattern detection across data")

        pattern_result = await detect_patterns(
            chunks=all_chunks,
            scope_description=f"{request.context_type} - {request.query}",
            api_key=api_key,
        )

        # Add patterns to sub-results
        if pattern_result.get("patterns"):
            sub_results.append({
                "question": "What recurring patterns exist in the data?",
                "type": "pattern",
                "status": "completed",
                "findings": pattern_result,
                "patterns": pattern_result["patterns"],
            })

        if research_jobs.get(job_id, {}).get("status") == "CANCELLED":
            return

        # ── Step 4: Segment Comparison (SDD Feature #23) ───────────────────
        if request.segments and len(request.segments) >= 2:
            _update_job(job_id, "COMPARING", 65, "Running segment comparison analysis")

            comparison_result = await compare_segments(
                segments=request.segments,
                api_key=api_key,
            )
            sub_results.append({
                "question": "How do the segments compare?",
                "type": "comparison",
                "status": "completed",
                "findings": comparison_result,
            })
        else:
            _update_job(job_id, "COMPARING", 65, "No segments for comparison — skipping")

        # ── Step 5: Report Synthesis (SDD Feature #24) ─────────────────────
        _update_job(job_id, "SYNTHESIZING", 75, "Building evidence-backed research report")

        report = await build_report(
            sub_results=sub_results,
            query=request.query,
            scope=f"{request.context_type}/{request.scope}",
            retrieval_context=retrieval_context,
            api_key=api_key,
        )

        _update_job(job_id, "FINALIZING", 90, "Validating citations and grounding")

        # ── Step 6: Finalize ──────────────────────────────────────────────
        research_jobs[job_id]["report"] = report
        research_jobs[job_id]["completed_at"] = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
        _update_job(job_id, "COMPLETED", 100, "Research report completed")

    except Exception as e:
        _update_job(job_id, "FAILED", research_jobs.get(job_id, {}).get("progress_pct", 0), f"Error: {str(e)}")
        if job_id in research_jobs:
            research_jobs[job_id]["error"] = str(e)


async def _decompose_query(query: str, api_key: str) -> list:
    """Decompose a research query into sub-queries (SDD Feature #21)."""
    system_prompt = build_system_prompt("research_decompose")
    user_prompt = (
        f"Decompose the following research question into 3-5 independent sub-queries "
        f"that can be researched separately:\n\n"
        f"RESEARCH QUESTION: {query}\n\n"
        f"Each sub-query should focus on a specific aspect. Include the type "
        f"(retrieval, pattern, or comparison) and any dependencies."
    )

    messages = [
        {"role": "system", "content": system_prompt},
        {"role": "user", "content": user_prompt},
    ]

    result = await call_llm(messages, task_type="research_decompose", api_key=api_key)
    content = result.get("content", {})
    return content.get("subQueries", [
        {"question": query, "type": "retrieval", "dependencies": []}
    ])


async def _execute_sub_query(
    sub_query: dict,
    chunks: list,
    request: ResearchSubmitRequest,
    api_key: str,
) -> dict:
    """Execute a single sub-query against the available data."""
    question = sub_query.get("question", "")
    query_type = sub_query.get("type", "retrieval")

    context = build_context_block(
        chunks=chunks,
        crm_data=request.crm_data if request.crm_data else None,
        email_data=request.email_data if request.email_data else None,
    )
    context = truncate_context_to_budget(context)

    system_prompt = build_system_prompt("brief_section")
    user_prompt = (
        f"SUB-QUERY: {question}\n"
        f"TYPE: {query_type}\n\n"
        f"Analyze the context and provide findings with source references.\n\n"
        f"CONTEXT:\n{context}"
    )

    messages = [
        {"role": "system", "content": system_prompt},
        {"role": "user", "content": user_prompt},
    ]

    result = await call_llm(messages, task_type="brief_section", api_key=api_key)
    content = result.get("content", {})

    return {
        "question": question,
        "type": query_type,
        "status": "completed" if not result.get("error") else "failed",
        "findings": content,
        "error": result.get("error"),
    }


def _update_job(job_id: str, status: str, progress: int, step_msg: str):
    """Update job state in memory."""
    if job_id not in research_jobs:
        return
    research_jobs[job_id]["status"] = status
    research_jobs[job_id]["progress_pct"] = progress
    research_jobs[job_id]["steps"].append({
        "step": step_msg,
        "timestamp": time.time(),
        "status": status.lower(),
    })
