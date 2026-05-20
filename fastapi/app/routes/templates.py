"""
Template Management Route — /ai/templates
CRUD for brief templates with section management and versioning.
(SDD Feature #2, PRD §6.1.5, §10.1)
"""

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from typing import List, Dict, Optional, Any
import uuid
import time

router = APIRouter()

# In-memory template store (proxied from NestJS in production)
_templates: Dict[str, Dict[str, Any]] = {}

# Seed defaults on import
def _seed_defaults():
    """Seed the 6 default templates per PRD §15.1."""
    defaults = [
        {
            "id": "tmpl-call-highlights",
            "name": "Call Highlights",
            "type": "DEFAULT",
            "context_types": ["CALL"],
            "default_period_days": 30,
            "default_scope": "THIS_CALL",
            "sections": [
                {"id": "s1", "name": "Key Themes", "ai_question": "What were the main themes discussed?", "data_sources": ["CALLS"], "sort_order": 1},
                {"id": "s2", "name": "Objections Raised", "ai_question": "What objections did the customer raise?", "data_sources": ["CALLS"], "sort_order": 2},
                {"id": "s3", "name": "Next Steps", "ai_question": "What action items were agreed?", "data_sources": ["CALLS"], "sort_order": 3},
                {"id": "s4", "name": "Sentiment", "ai_question": "What was the overall sentiment?", "data_sources": ["CALLS"], "sort_order": 4},
                {"id": "s5", "name": "Follow-ups", "ai_question": "What follow-up commitments were made?", "data_sources": ["CALLS"], "sort_order": 5},
            ],
        },
        {
            "id": "tmpl-discovery-call",
            "name": "Discovery Call Summary",
            "type": "DEFAULT",
            "context_types": ["CALL"],
            "default_period_days": 30,
            "default_scope": "THIS_CALL",
            "sections": [
                {"id": "s1", "name": "Customer Needs", "ai_question": "What business needs did the customer express?", "data_sources": ["CALLS"], "sort_order": 1},
                {"id": "s2", "name": "Decision Process", "ai_question": "What was revealed about the decision-making process?", "data_sources": ["CALLS"], "sort_order": 2},
                {"id": "s3", "name": "Budget Signals", "ai_question": "Were there any budget or pricing signals?", "data_sources": ["CALLS"], "sort_order": 3},
                {"id": "s4", "name": "Competition", "ai_question": "Were any competitors mentioned?", "data_sources": ["CALLS"], "sort_order": 4},
                {"id": "s5", "name": "Timeline", "ai_question": "What timeline signals were expressed?", "data_sources": ["CALLS"], "sort_order": 5},
            ],
        },
        {
            "id": "tmpl-deal-status",
            "name": "Deal Status",
            "type": "DEFAULT",
            "context_types": ["DEAL"],
            "default_period_days": 30,
            "default_scope": "THIS_DEAL",
            "sections": [
                {"id": "s1", "name": "Deal Health", "ai_question": "What is the current health of this deal?", "data_sources": ["CALLS", "EMAILS", "CRM"], "sort_order": 1},
                {"id": "s2", "name": "Recent Activity", "ai_question": "What key activities occurred recently?", "data_sources": ["CALLS", "EMAILS", "CRM"], "sort_order": 2},
                {"id": "s3", "name": "Risks & Blockers", "ai_question": "What risks or blockers exist?", "data_sources": ["CALLS", "EMAILS"], "sort_order": 3},
                {"id": "s4", "name": "Champions", "ai_question": "Who are the key stakeholders?", "data_sources": ["CALLS", "EMAILS", "CRM"], "sort_order": 4},
                {"id": "s5", "name": "Recommended Actions", "ai_question": "What actions should be taken?", "data_sources": ["CALLS", "EMAILS", "CRM"], "sort_order": 5},
            ],
        },
        {
            "id": "tmpl-account-health",
            "name": "Account Health",
            "type": "DEFAULT",
            "context_types": ["ACCOUNT"],
            "default_period_days": 90,
            "default_scope": "ENTIRE_ACCOUNT",
            "sections": [
                {"id": "s1", "name": "Relationship Summary", "ai_question": "What is the overall relationship state?", "data_sources": ["CALLS", "EMAILS", "CRM"], "sort_order": 1},
                {"id": "s2", "name": "Open Deals", "ai_question": "What deals are currently active?", "data_sources": ["CRM"], "sort_order": 2},
                {"id": "s3", "name": "Cross-Deal Themes", "ai_question": "What themes emerge across interactions?", "data_sources": ["CALLS", "EMAILS"], "sort_order": 3},
                {"id": "s4", "name": "Risks", "ai_question": "What account-level risks exist?", "data_sources": ["CALLS", "EMAILS", "CRM"], "sort_order": 4},
                {"id": "s5", "name": "Opportunities", "ai_question": "What expansion opportunities exist?", "data_sources": ["CALLS", "EMAILS", "CRM"], "sort_order": 5},
            ],
        },
        {
            "id": "tmpl-meeting-prep",
            "name": "Meeting Prep",
            "type": "DEFAULT",
            "context_types": ["DEAL", "ACCOUNT"],
            "default_period_days": 14,
            "default_scope": "THIS_DEAL",
            "sections": [
                {"id": "s1", "name": "Context Recap", "ai_question": "What context should be known before this meeting?", "data_sources": ["CALLS", "EMAILS", "CRM"], "sort_order": 1},
                {"id": "s2", "name": "Recent Changes", "ai_question": "What has changed since the last interaction?", "data_sources": ["CALLS", "EMAILS", "CRM"], "sort_order": 2},
                {"id": "s3", "name": "Open Items", "ai_question": "What open items or unanswered questions exist?", "data_sources": ["CALLS", "EMAILS"], "sort_order": 3},
                {"id": "s4", "name": "Talking Points", "ai_question": "What should be discussed in the upcoming meeting?", "data_sources": ["CALLS", "EMAILS", "CRM"], "sort_order": 4},
            ],
        },
        {
            "id": "tmpl-account-handoff",
            "name": "Account Handoff",
            "type": "DEFAULT",
            "context_types": ["ACCOUNT"],
            "default_period_days": 90,
            "default_scope": "ENTIRE_ACCOUNT",
            "sections": [
                {"id": "s1", "name": "Account History", "ai_question": "What is the engagement history?", "data_sources": ["CALLS", "EMAILS", "CRM"], "sort_order": 1},
                {"id": "s2", "name": "Key Contacts", "ai_question": "Who are the key contacts?", "data_sources": ["CALLS", "EMAILS", "CRM"], "sort_order": 2},
                {"id": "s3", "name": "Deal Status", "ai_question": "What is the current deal status?", "data_sources": ["CRM"], "sort_order": 3},
                {"id": "s4", "name": "Known Risks", "ai_question": "What risks should the new owner know?", "data_sources": ["CALLS", "EMAILS"], "sort_order": 4},
                {"id": "s5", "name": "Recommendations", "ai_question": "What should the new owner prioritize?", "data_sources": ["CALLS", "EMAILS", "CRM"], "sort_order": 5},
            ],
        },
    ]
    for tmpl in defaults:
        tmpl["is_enabled"] = True
        tmpl["current_version"] = 1
        tmpl["created_at"] = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
        _templates[tmpl["id"]] = tmpl

_seed_defaults()


# ── Request Models ────────────────────────────────────────────────────────────

class TemplateCreateRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=100)
    context_types: List[str] = Field(default=["CALL"])
    default_period_days: int = 30
    default_scope: str = "THIS_CALL"
    sections: List[Dict[str, Any]] = []


class SectionUpdateRequest(BaseModel):
    name: str = ""
    ai_question: str = ""
    instructions: str = ""
    data_sources: List[str] = []
    sort_order: int = 0


# ── Endpoints ─────────────────────────────────────────────────────────────────

@router.get("/")
async def list_templates(context_type: str = ""):
    """List all templates, optionally filtered by context type (SDD Feature #2)."""
    templates = list(_templates.values())
    if context_type:
        templates = [t for t in templates if context_type in t.get("context_types", [])]
    templates = [t for t in templates if t.get("is_enabled", True)]
    return {"templates": templates, "total": len(templates)}


@router.get("/{template_id}")
async def get_template(template_id: str):
    """Get a single template with its sections."""
    tmpl = _templates.get(template_id)
    if not tmpl:
        raise HTTPException(404, "Template not found")
    return tmpl


@router.post("/")
async def create_template(request: TemplateCreateRequest):
    """Create a new custom template (SDD Feature #2, PRD §10.1)."""
    template_id = f"tmpl-{uuid.uuid4().hex[:12]}"
    sections = []
    for i, sec in enumerate(request.sections):
        sections.append({
            "id": f"s{i+1}",
            "name": sec.get("name", f"Section {i+1}"),
            "ai_question": sec.get("ai_question", ""),
            "instructions": sec.get("instructions", ""),
            "data_sources": sec.get("data_sources", ["CALLS"]),
            "sort_order": sec.get("sort_order", i + 1),
        })

    template = {
        "id": template_id,
        "name": request.name,
        "type": "CUSTOM",
        "context_types": request.context_types,
        "default_period_days": request.default_period_days,
        "default_scope": request.default_scope,
        "is_enabled": True,
        "current_version": 1,
        "sections": sections,
        "created_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
    }
    _templates[template_id] = template
    return template


@router.put("/{template_id}")
async def update_template(template_id: str, request: TemplateCreateRequest):
    """Update a template (creates new version, SDD Feature #2)."""
    tmpl = _templates.get(template_id)
    if not tmpl:
        raise HTTPException(404, "Template not found")
    if tmpl.get("type") == "DEFAULT":
        raise HTTPException(400, "Cannot modify default templates. Create a custom copy instead.")

    tmpl["name"] = request.name
    tmpl["context_types"] = request.context_types
    tmpl["default_period_days"] = request.default_period_days
    tmpl["default_scope"] = request.default_scope
    tmpl["current_version"] = tmpl.get("current_version", 1) + 1

    if request.sections:
        sections = []
        for i, sec in enumerate(request.sections):
            sections.append({
                "id": sec.get("id", f"s{i+1}"),
                "name": sec.get("name", f"Section {i+1}"),
                "ai_question": sec.get("ai_question", ""),
                "instructions": sec.get("instructions", ""),
                "data_sources": sec.get("data_sources", ["CALLS"]),
                "sort_order": sec.get("sort_order", i + 1),
            })
        tmpl["sections"] = sections

    tmpl["updated_at"] = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
    return tmpl


@router.delete("/{template_id}")
async def delete_template(template_id: str):
    """Disable a template (soft delete, SDD Feature #2)."""
    tmpl = _templates.get(template_id)
    if not tmpl:
        raise HTTPException(404, "Template not found")
    if tmpl.get("type") == "DEFAULT":
        raise HTTPException(400, "Cannot delete default templates. Disable instead.")

    tmpl["is_enabled"] = False
    return {"deleted": True, "template_id": template_id}
