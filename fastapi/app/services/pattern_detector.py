"""
Pattern Detection Engine (SDD Feature #22)
Identifies recurring themes, objections, risks, and buyer behaviors
across multiple calls and emails.
"""
from typing import Optional
from app.services.llm_orchestrator import (
    call_llm, build_system_prompt, build_context_block
)


async def detect_patterns(
    chunks: list,
    scope_description: str = "",
    api_key: str = None,
    max_patterns: int = 10,
) -> dict:
    """
    Identify recurring patterns across data chunks.
    
    Per SDD §22:
    1. Load and process all transcript/email chunks in scope
    2. Use LLM to identify recurring themes via clustering-like analysis
    3. Label and rank patterns by frequency × recency
    4. Return labeled patterns with representative examples and citations
    """
    if not chunks:
        return {
            "patterns": [],
            "metadata": {"chunk_count": 0, "note": "No data available for pattern detection"},
        }
    
    # Group chunks by source for better analysis
    grouped = _group_chunks_by_source(chunks)
    
    # Build context from all chunks
    context = build_context_block(chunks)
    
    system_prompt = build_system_prompt("pattern_detection")
    
    user_prompt = (
        f"Analyze the following interaction data and identify recurring patterns, themes, "
        f"objections, risks, and buyer behaviors.\n\n"
        f"SCOPE: {scope_description}\n"
        f"DATA SOURCES: {len(grouped)} sources, {len(chunks)} total chunks\n\n"
        f"INSTRUCTIONS:\n"
        f"1. Identify the {max_patterns} most significant recurring patterns\n"
        f"2. For each pattern, provide:\n"
        f"   - A descriptive label\n"
        f"   - Frequency count (how many sources mention it)\n"
        f"   - 2-3 representative examples with source references\n"
        f"   - Trend direction (increasing/stable/decreasing based on timestamps)\n"
        f"3. Do NOT invent patterns. If no strong pattern exists, say so.\n"
        f"4. Focus on: objections, sentiment shifts, competitive mentions, risk signals, "
        f"buying signals, messaging themes\n\n"
        f"CONTEXT:\n{context}"
    )
    
    messages = [
        {"role": "system", "content": system_prompt},
        {"role": "user", "content": user_prompt},
    ]
    
    result = await call_llm(messages, task_type="pattern_detection", api_key=api_key)
    
    if result.get("error") or not result.get("content"):
        return {
            "patterns": [],
            "metadata": {
                "chunk_count": len(chunks),
                "error": result.get("error", "LLM call failed"),
            },
        }
    
    content = result["content"]
    patterns = content.get("patterns", [])
    
    # Rank patterns by frequency × recency
    ranked = _rank_patterns(patterns)
    
    return {
        "patterns": ranked[:max_patterns],
        "metadata": {
            "chunk_count": len(chunks),
            "source_count": len(grouped),
            "patterns_found": len(ranked),
            "model_used": result.get("model_used", "unknown"),
            "latency_ms": result.get("latency_ms", 0),
        },
    }


def _group_chunks_by_source(chunks: list) -> dict:
    """Group chunks by their source ID."""
    groups = {}
    for chunk in chunks:
        source_id = chunk.get("source_id", chunk.get("id", "unknown"))
        if source_id not in groups:
            groups[source_id] = []
        groups[source_id].append(chunk)
    return groups


def _rank_patterns(patterns: list) -> list:
    """Rank patterns by frequency and trend (increasing > stable > decreasing)."""
    trend_weight = {"increasing": 1.5, "stable": 1.0, "decreasing": 0.7}
    
    for pattern in patterns:
        freq = pattern.get("frequency", 1)
        trend = pattern.get("trend", "stable")
        pattern["_score"] = freq * trend_weight.get(trend, 1.0)
    
    return sorted(patterns, key=lambda p: p.get("_score", 0), reverse=True)
