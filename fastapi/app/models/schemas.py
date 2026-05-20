"""
SalesIQ AI Schemas — Pydantic Models
Strict typed contracts for all AI outputs.
"""

from pydantic import BaseModel, Field, validator
from typing import List, Optional, Dict, Any, Literal
from enum import Enum


# ── Enums ──────────────────────────────────────────────────────────────────────

class Priority(str, Enum):
    HIGH = "HIGH"
    MEDIUM = "MEDIUM"
    LOW = "LOW"


class ImpactLevel(str, Enum):
    HIGH = "HIGH"
    MEDIUM = "MEDIUM"
    LOW = "LOW"


class Sentiment(str, Enum):
    POSITIVE = "Positive"
    NEGATIVE = "Negative"
    NEUTRAL = "Neutral"
    MIXED = "Mixed"


class AnalysisMode(str, Enum):
    EXECUTIVE = "executive"
    ANALYST = "analyst"


class DocumentStatus(str, Enum):
    UPLOADED = "UPLOADED"
    PROCESSING = "PROCESSING"
    READY = "READY"
    FAILED = "FAILED"


# ── Core Output Schema ─────────────────────────────────────────────────────────

class ActionItem(BaseModel):
    task: str = Field(..., description="Concrete executable action")
    suggested_owner: str = Field(default="TBD", description="Role/team responsible")
    suggested_deadline: str = Field(default="To be determined", description="Timeframe or date")
    priority: Priority = Field(default=Priority.MEDIUM)


class Risk(BaseModel):
    risk: str = Field(..., description="Risk description")
    impact: ImpactLevel = Field(default=ImpactLevel.MEDIUM)
    mitigation: str = Field(default="", description="Suggested mitigation strategy")


class KeyEntities(BaseModel):
    people: List[str] = Field(default_factory=list)
    dates: List[str] = Field(default_factory=list)
    amounts: List[str] = Field(default_factory=list)
    organizations: List[str] = Field(default_factory=list)


class DetailedSection(BaseModel):
    """Only present in Analyst mode"""
    title: str
    content: str


class SentimentSignal(BaseModel):
    signal: str
    context: str
    polarity: Literal["positive", "negative", "neutral"]


class CostMetrics(BaseModel):
    model: str
    prompt_tokens: int
    completion_tokens: int
    total_tokens: int
    estimated_cost_usd: float


# ── MAIN ANALYSIS OUTPUT ───────────────────────────────────────────────────────

class DocumentAnalysis(BaseModel):
    """
    Strict JSON schema for all document analysis outputs.
    Executive mode: concise (3-5 bullet executive_summary, minimal sections).
    Analyst mode: detailed (30+ lines, deep reasoning, all sections populated).
    """
    executive_summary: str = Field(
        ...,
        description=(
            "EXECUTIVE MODE: 3-5 crisp bullet points for a manager — impact, risk, decision needed. "
            "ANALYST MODE: 8-10 paragraph deep-dive with supporting evidence, deal context, "
            "competitive landscape, financial implications, and recommended next steps."
        )
    )
    key_decisions: List[str] = Field(
        default_factory=list,
        description="Concrete decisions or recommendations extracted from the document"
    )
    action_items: List[ActionItem] = Field(
        default_factory=list,
        description="Structured, executable action items with owner, deadline, priority"
    )
    risks: List[Risk] = Field(
        default_factory=list,
        description="Identified risks with impact assessment and mitigation"
    )
    key_entities: KeyEntities = Field(default_factory=KeyEntities)
    sentiment: Sentiment = Field(default=Sentiment.NEUTRAL)
    document_type: str = Field(default="Unknown")
    confidence_score: int = Field(default=75, ge=0, le=100)

    # Analyst-mode-only fields
    key_insights: List[str] = Field(default_factory=list)
    detailed_sections: List[DetailedSection] = Field(
        default_factory=list,
        description="Analyst mode: deep-dive sections (competitive analysis, deal strategy, etc.)"
    )
    themes: List[str] = Field(default_factory=list)
    sentiment_signals: List[SentimentSignal] = Field(default_factory=list)

    # Follow-up questions for RAG chat seeding
    follow_up_questions: List[str] = Field(
        default_factory=list,
        description="3 context-aware follow-up questions specific to this document"
    )

    # Cost tracking
    cost_metrics: Optional[CostMetrics] = None
    token_count_estimate: int = Field(default=0)


# ── RAG CHAT SCHEMA ────────────────────────────────────────────────────────────

class RAGResponse(BaseModel):
    answer: str = Field(..., description="Answer grounded in retrieved chunks")
    follow_up_questions: List[str] = Field(
        default_factory=list,
        description="3 context-aware follow-up questions"
    )
    source_chunks: List[str] = Field(
        default_factory=list,
        description="Referenced chunk snippets for transparency"
    )
    cost_metrics: Optional[CostMetrics] = None


# ── COMPARISON SCHEMA ──────────────────────────────────────────────────────────

class DocComparison(BaseModel):
    consolidated_summary: str
    core_insight: str = Field(default="")
    business_evolution: str = Field(default="")
    key_differences: List[Dict[str, Any]] = Field(default_factory=list)
    common_themes: List[str] = Field(default_factory=list)
    unique_to_each: Dict[str, List[str]] = Field(default_factory=dict)
    detailed_sections: List[DetailedSection] = Field(
        default_factory=list,
        description="Analyst mode: deep-dive sections for multi-doc comparison"
    )
    unified_action_items: List[ActionItem] = Field(default_factory=list)
    consolidated_risks: List[Risk] = Field(default_factory=list)
    key_entities: KeyEntities = Field(default_factory=KeyEntities)
    recommendation: str = Field(default="")
    version_changes: Optional[str] = None
    sentiment_by_doc: Dict[str, str] = Field(default_factory=dict)
    follow_up_questions: List[str] = Field(default_factory=list)
    cost_metrics: Optional[CostMetrics] = None


# ── VERSIONING SCHEMA ──────────────────────────────────────────────────────────

class VersionDiff(BaseModel):
    added_items: List[str] = Field(default_factory=list)
    removed_items: List[str] = Field(default_factory=list)
    changed_items: List[Dict[str, str]] = Field(default_factory=list)
    change_summary: str = Field(default="")
    significance: Literal["major", "minor", "cosmetic"] = "minor"
    recommendation: str = Field(default="")
    action_items: List[ActionItem] = Field(default_factory=list)
    risks: List[Risk] = Field(default_factory=list)
    key_entities: KeyEntities = Field(default_factory=KeyEntities)
    detailed_sections: List[DetailedSection] = Field(default_factory=list)
    follow_up_questions: List[str] = Field(default_factory=list)
    cost_metrics: Optional[CostMetrics] = None


# ── EXTRACTION SCHEMA ──────────────────────────────────────────────────────────

class InsightExtraction(BaseModel):
    action_items: List[ActionItem] = Field(default_factory=list)
    risks: List[Risk] = Field(default_factory=list)
    key_entities: KeyEntities = Field(default_factory=KeyEntities)
    sentiment_signals: List[SentimentSignal] = Field(default_factory=list)
    cost_metrics: Optional[CostMetrics] = None


# ── REQUEST SCHEMAS ────────────────────────────────────────────────────────────

class ProcessDocumentRequest(BaseModel):
    document_id: str
    storage_path: str
    mode: AnalysisMode = AnalysisMode.EXECUTIVE
    audience: str = ""
    model: str = "groq/meta-llama/llama-4-scout-17b-16e-instruct"


class RAGChatRequest(BaseModel):
    document_ids: List[str]
    question: str
    chat_history: List[Dict[str, str]] = Field(default_factory=list)
    mode: AnalysisMode = AnalysisMode.EXECUTIVE
    model: str = "groq/meta-llama/llama-4-scout-17b-16e-instruct"


class CompareRequest(BaseModel):
    document_ids: List[str]
    mode: AnalysisMode = AnalysisMode.EXECUTIVE
    model: str = "groq/meta-llama/llama-4-scout-17b-16e-instruct"


class VersionRequest(BaseModel):
    original_document_id: str
    new_document_id: str
    mode: AnalysisMode = AnalysisMode.EXECUTIVE


class ExtractRequest(BaseModel):
    document_id: str
    mode: AnalysisMode = AnalysisMode.EXECUTIVE


class TextSummarizeRequest(BaseModel):
    """Direct text summarization (for frontend-direct calls without storage)"""
    text: str
    doc_name: str
    mode: AnalysisMode = AnalysisMode.EXECUTIVE
    audience: str = ""
    model: str = "groq/llama-3.1-8b-instant"
