"""
Feedback Route — /ai/feedback
User feedback collection and admin review.
(SDD Feature #10, PRD §6.1.8, §10.4)
"""

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from typing import List, Dict, Optional, Any
import uuid
import time

router = APIRouter()

# In-memory feedback store
_feedback: List[Dict[str, Any]] = []


class FeedbackRequest(BaseModel):
    """Submit feedback on a brief or research report."""
    brief_id: str = Field(default="", description="Brief ID (for brief feedback)")
    report_id: str = Field(default="", description="Report ID (for research feedback)")
    bullet_id: str = Field(default="", description="Specific bullet ID")
    feedback_type: str = Field(..., description="THUMBS_UP | THUMBS_DOWN | FLAG_INACCURATE | FLAG_IRRELEVANT | FLAG_MISSING")
    template_id: str = ""
    section_id: str = ""
    note: str = Field(default="", description="Optional note explaining the feedback")
    org_id: str = ""
    user_id: str = ""


class FeedbackResponse(BaseModel):
    id: str
    status: str
    message: str


@router.post("/submit", response_model=FeedbackResponse)
async def submit_feedback(request: FeedbackRequest):
    """
    Submit feedback on a brief bullet or research finding (SDD Feature #10).
    Supports: THUMBS_UP, THUMBS_DOWN, FLAG_INACCURATE, FLAG_IRRELEVANT, FLAG_MISSING.
    """
    valid_types = {"THUMBS_UP", "THUMBS_DOWN", "FLAG_INACCURATE", "FLAG_IRRELEVANT", "FLAG_MISSING"}
    if request.feedback_type not in valid_types:
        raise HTTPException(400, f"Invalid feedback type. Must be one of: {valid_types}")

    feedback_id = uuid.uuid4().hex[:12]
    entry = {
        "id": feedback_id,
        "brief_id": request.brief_id,
        "report_id": request.report_id,
        "bullet_id": request.bullet_id,
        "feedback_type": request.feedback_type,
        "template_id": request.template_id,
        "section_id": request.section_id,
        "note": request.note,
        "org_id": request.org_id,
        "user_id": request.user_id,
        "created_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
    }
    _feedback.append(entry)

    return FeedbackResponse(
        id=feedback_id,
        status="recorded",
        message="Feedback recorded. Thank you for helping improve AI quality.",
    )


@router.get("/dashboard")
async def get_feedback_dashboard(org_id: str = "", template_id: str = ""):
    """
    Admin feedback dashboard (PRD §10.4).
    Aggregates thumbs up/down, flags, and patterns.
    """
    entries = _feedback
    if org_id:
        entries = [e for e in entries if e.get("org_id") == org_id]
    if template_id:
        entries = [e for e in entries if e.get("template_id") == template_id]

    # Aggregate
    thumbs_up = sum(1 for e in entries if e["feedback_type"] == "THUMBS_UP")
    thumbs_down = sum(1 for e in entries if e["feedback_type"] == "THUMBS_DOWN")
    flags = sum(1 for e in entries if e["feedback_type"].startswith("FLAG_"))

    positive_rate = thumbs_up / max(thumbs_up + thumbs_down, 1)

    # Group flags by type
    flag_breakdown = {}
    for e in entries:
        ft = e["feedback_type"]
        flag_breakdown[ft] = flag_breakdown.get(ft, 0) + 1

    # Recent flags
    flagged = [e for e in entries if e["feedback_type"].startswith("FLAG_")]
    flagged.sort(key=lambda e: e["created_at"], reverse=True)

    return {
        "summary": {
            "total_feedback": len(entries),
            "thumbs_up": thumbs_up,
            "thumbs_down": thumbs_down,
            "flags": flags,
            "positive_rate": round(positive_rate, 3),
            "alert": positive_rate < 0.6,  # SDD §13 alert threshold
        },
        "breakdown": flag_breakdown,
        "recent_flags": flagged[:20],
    }


@router.get("/flags")
async def get_flagged_items(org_id: str = "", limit: int = 50):
    """Get flagged items for admin review (PRD §10.4)."""
    flagged = [e for e in _feedback if e["feedback_type"].startswith("FLAG_")]
    if org_id:
        flagged = [e for e in flagged if e.get("org_id") == org_id]
    flagged.sort(key=lambda e: e["created_at"], reverse=True)

    return {
        "flags": flagged[:limit],
        "total": len(flagged),
    }
