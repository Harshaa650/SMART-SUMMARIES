"""
LLM Orchestration Layer (SDD Feature #14)
Unified LLM gateway via LiteLLM/Groq.
Handles prompt assembly, token budgeting, model fallback, and response parsing.
"""
import hashlib
import json
import time
import os
from typing import Optional

# --------------------------------------------------------------------------- #
#  LiteLLM integration — all LLM calls go through this module                #
# --------------------------------------------------------------------------- #

try:
    import litellm
    LITELLM_AVAILABLE = True
except ImportError:
    LITELLM_AVAILABLE = False

GROQ_API_KEY = os.getenv("GROQ_API_KEY", "")

# Model cascade per SDD §6
MODEL_CASCADE = [
    {"model": "groq/llama-3.3-70b-versatile", "max_retries": 2, "timeout_ms": 45000},
    {"model": "groq/llama-3.1-8b-instant", "max_retries": 1, "timeout_ms": 30000, "quality_degradation": True},
]

# Token budget per SDD §6
TOKEN_BUDGET = {
    "system_prompt": 500,
    "context_window": 80_000,
    "section_instruction": 300,
    "output_reserve": 4_000,
    "safety_buffer": 1_000,
}


def compute_prompt_hash(messages: list) -> str:
    """SHA-256 hash of prompt content for audit logging."""
    content = json.dumps(messages, sort_keys=True)
    return hashlib.sha256(content.encode()).hexdigest()[:16]


def build_system_prompt(task_type: str = "brief_section") -> str:
    """Build the grounding-enforced system prompt per SDD §6."""
    base = (
        "You are a sales intelligence assistant. "
        "Every claim you make MUST cite a specific source from the provided CONTEXT. "
        "Return ONLY valid JSON matching the required schema. No markdown, no preamble.\n\n"
        "GROUNDING RULES (MANDATORY):\n"
        "1. Every bullet point MUST include at least one sourceRef from the provided CONTEXT.\n"
        "2. sourceRef must reference an exact source_id from the context.\n"
        "3. If you cannot find supporting evidence for a claim, do NOT generate that bullet.\n"
        "4. Return ONLY valid JSON. No markdown fences, no extra text.\n"
    )

    if task_type == "brief_section":
        base += (
            "\nOUTPUT SCHEMA:\n"
            '{"bullets": [{"text": "...", "sourceRefs": [{"type": "TRANSCRIPT|EMAIL|CRM", "ref": "source_id", "label": "display label"}]}]}\n'
        )
    elif task_type == "ask_anything":
        base += (
            "\nOUTPUT SCHEMA:\n"
            '{"answer": "...", "citations": [{"type": "TRANSCRIPT|EMAIL|CRM", "ref": "source_id", "label": "display label", "snippet": "relevant quote"}], '
            '"followUpQuestions": ["question1", "question2", "question3"]}\n'
        )
    elif task_type == "research_decompose":
        base += (
            "\nOUTPUT SCHEMA:\n"
            '{"subQueries": [{"question": "...", "type": "retrieval|pattern|comparison", "dependencies": []}]}\n'
        )
    elif task_type == "research_synthesize":
        base += (
            "\nOUTPUT SCHEMA:\n"
            '{"sections": [{"title": "...", "summary": "...", "bullets": [{"text": "...", "sourceRefs": [{"type": "...", "ref": "...", "label": "..."}]}]}]}\n'
        )
    elif task_type == "pattern_detection":
        base += (
            "\nOUTPUT SCHEMA:\n"
            '{"patterns": [{"label": "...", "frequency": 0, "examples": [{"text": "...", "sourceRef": "..."}], "trend": "increasing|stable|decreasing"}]}\n'
        )
    elif task_type == "segment_comparison":
        base += (
            "\nOUTPUT SCHEMA:\n"
            '{"comparison": {"dimensions": [{"name": "...", "segments": [{"label": "...", "finding": "...", "evidence": [{"text": "...", "sourceRef": "..."}]}]}]}}\n'
        )
    elif task_type == "followup_suggestions":
        base += (
            "\nOUTPUT SCHEMA:\n"
            '{"suggestions": ["question1", "question2", "question3"]}\n'
        )

    return base


def build_context_block(chunks: list, crm_data: dict = None, email_data: list = None) -> str:
    """Format retrieved context with source IDs for injection into prompt."""
    parts = []

    if chunks:
        parts.append("=== TRANSCRIPT CONTEXT ===")
        for i, chunk in enumerate(chunks):
            source_id = chunk.get("source_id", f"chunk_{i}")
            text = chunk.get("text", chunk.get("content", ""))
            meta = chunk.get("metadata", {})
            speaker = meta.get("speaker", "Unknown")
            timestamp = meta.get("timestamp", "")
            parts.append(f"[SOURCE_ID: {source_id}] [Speaker: {speaker}] [Time: {timestamp}]\n{text}\n")

    if email_data:
        parts.append("\n=== EMAIL CONTEXT ===")
        for i, email in enumerate(email_data):
            source_id = email.get("source_id", f"email_{i}")
            subject = email.get("subject", "No subject")
            sender = email.get("sender", "Unknown")
            date = email.get("date", "")
            body = email.get("body", "")[:500]
            parts.append(f"[SOURCE_ID: {source_id}] [From: {sender}] [Subject: {subject}] [Date: {date}]\n{body}\n")

    if crm_data:
        parts.append("\n=== CRM CONTEXT ===")
        for field_path, value in crm_data.items():
            source_id = f"crm_{field_path}"
            parts.append(f"[SOURCE_ID: {source_id}] {field_path}: {value}")

    return "\n".join(parts)


def estimate_tokens(text: str) -> int:
    """Rough token estimate (4 chars per token)."""
    return len(text) // 4


def truncate_context_to_budget(context: str, max_tokens: int = None) -> str:
    """Truncate context to fit within token budget."""
    if max_tokens is None:
        max_tokens = TOKEN_BUDGET["context_window"]
    max_chars = max_tokens * 4
    if len(context) > max_chars:
        return context[:max_chars] + "\n\n[CONTEXT TRUNCATED DUE TO TOKEN BUDGET]"
    return context


async def call_llm(
    messages: list,
    task_type: str = "brief_section",
    temperature: float = 0.1,
    max_output_tokens: int = 4000,
    api_key: str = None,
) -> dict:
    """
    Call LLM with model cascade fallback.
    Returns: {"content": parsed_json, "model_used": str, "tokens": {...}, "latency_ms": int, "prompt_hash": str}
    """
    effective_key = api_key or GROQ_API_KEY
    prompt_hash = compute_prompt_hash(messages)
    
    if not LITELLM_AVAILABLE:
        return _mock_llm_response(messages, task_type, prompt_hash)

    last_error = None
    for model_config in MODEL_CASCADE:
        model_name = model_config["model"]
        max_retries = model_config["max_retries"]

        for attempt in range(max_retries + 1):
            try:
                start_time = time.time()
                response = await litellm.acompletion(
                    model=model_name,
                    messages=messages,
                    max_tokens=max_output_tokens,
                    temperature=temperature,
                    response_format={"type": "json_object"},
                    timeout=model_config["timeout_ms"] / 1000,
                    api_key=effective_key,
                )
                latency_ms = int((time.time() - start_time) * 1000)

                raw_content = response.choices[0].message.content
                parsed = _safe_parse_json(raw_content)
                
                usage = response.usage if hasattr(response, "usage") else None
                tokens_info = {
                    "prompt": usage.prompt_tokens if usage else 0,
                    "completion": usage.completion_tokens if usage else 0,
                }

                return {
                    "content": parsed,
                    "model_used": model_name,
                    "tokens": tokens_info,
                    "latency_ms": latency_ms,
                    "prompt_hash": prompt_hash,
                    "quality_degraded": model_config.get("quality_degradation", False),
                }
            except Exception as e:
                last_error = e
                if attempt < max_retries:
                    await _async_sleep(2 ** attempt)  # Exponential backoff

    # All models failed — return error
    return {
        "content": None,
        "model_used": "none",
        "tokens": {"prompt": 0, "completion": 0},
        "latency_ms": 0,
        "prompt_hash": prompt_hash,
        "error": str(last_error),
    }


def _safe_parse_json(text: str) -> dict:
    """Parse JSON from LLM output, handling markdown fences."""
    text = text.strip()
    # Remove markdown fences if present
    if text.startswith("```"):
        lines = text.split("\n")
        text = "\n".join(lines[1:-1] if lines[-1].strip() == "```" else lines[1:])
        text = text.strip()
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        # Try to extract JSON from text
        start = text.find("{")
        end = text.rfind("}") + 1
        if start >= 0 and end > start:
            try:
                return json.loads(text[start:end])
            except json.JSONDecodeError:
                pass
        return {"raw": text, "parse_error": True}


async def _async_sleep(seconds: float):
    import asyncio
    await asyncio.sleep(seconds)


def _mock_llm_response(messages: list, task_type: str, prompt_hash: str) -> dict:
    """Fallback mock when LiteLLM is unavailable — for development."""
    mock_responses = {
        "brief_section": {
            "bullets": [
                {"text": "Key discussion point identified from transcript data.", "sourceRefs": [{"type": "TRANSCRIPT", "ref": "chunk_0", "label": "Call segment"}]},
                {"text": "Follow-up action item noted during the conversation.", "sourceRefs": [{"type": "TRANSCRIPT", "ref": "chunk_1", "label": "Call segment"}]},
            ]
        },
        "ask_anything": {
            "answer": "Based on the available context, the key points are summarized from the transcript and email data provided.",
            "citations": [{"type": "TRANSCRIPT", "ref": "chunk_0", "label": "Call segment", "snippet": "Relevant portion from context"}],
            "followUpQuestions": [
                "What specific objections were raised?",
                "How has the sentiment changed over time?",
                "What are the next steps discussed?"
            ]
        },
        "research_decompose": {
            "subQueries": [
                {"question": "What are the recurring themes?", "type": "pattern", "dependencies": []},
                {"question": "How has sentiment evolved?", "type": "retrieval", "dependencies": []},
                {"question": "What comparisons can be drawn?", "type": "comparison", "dependencies": []}
            ]
        },
        "research_synthesize": {
            "sections": [
                {"title": "Executive Summary", "summary": "Analysis based on available data.", "bullets": [
                    {"text": "Key finding from research.", "sourceRefs": [{"type": "TRANSCRIPT", "ref": "chunk_0", "label": "Source"}]}
                ]}
            ]
        },
        "pattern_detection": {
            "patterns": [
                {"label": "Pricing Concerns", "frequency": 5, "examples": [{"text": "Customer mentioned budget constraints", "sourceRef": "chunk_0"}], "trend": "increasing"}
            ]
        },
        "segment_comparison": {
            "comparison": {"dimensions": [
                {"name": "Win Rate", "segments": [{"label": "Segment A", "finding": "Higher performance", "evidence": [{"text": "Data point", "sourceRef": "chunk_0"}]}]}
            ]}
        },
        "followup_suggestions": {
            "suggestions": ["What are the next steps?", "Any competitor mentions?", "What is the deal timeline?"]
        },
    }

    return {
        "content": mock_responses.get(task_type, mock_responses["brief_section"]),
        "model_used": "mock",
        "tokens": {"prompt": 0, "completion": 0},
        "latency_ms": 50,
        "prompt_hash": prompt_hash,
        "quality_degraded": False,
    }
