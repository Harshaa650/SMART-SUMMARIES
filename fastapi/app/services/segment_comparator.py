"""
Segment Comparison Service (SDD Feature #23)
Compares data across segments (deals, accounts, reps, time periods).
"""
from typing import Optional
from app.services.llm_orchestrator import (
    call_llm, build_system_prompt, build_context_block
)


async def compare_segments(
    segments: list,
    comparison_dimensions: list = None,
    api_key: str = None,
) -> dict:
    """
    Compare two or more segments.
    
    Per SDD §23:
    - Accept two or more comparison segments
    - For each segment: run retrieval pipeline to assemble data
    - Run LLM-powered comparative analysis
    - Generate structured comparison with evidence-backed differentiators
    
    segments: [{
        "label": "Won Deals",
        "chunks": [...],
        "filter": {"dealStatus": "won", ...}
    }, ...]
    """
    if len(segments) < 2:
        return {
            "comparison": None,
            "error": "At least 2 segments are required for comparison",
        }
    
    if not comparison_dimensions:
        comparison_dimensions = [
            "key themes",
            "objections raised",
            "sentiment patterns",
            "engagement level",
            "next steps quality",
        ]
    
    # Build per-segment context blocks
    segment_contexts = []
    for seg in segments:
        chunks = seg.get("chunks", [])
        context = build_context_block(chunks)
        data_note = ""
        if len(chunks) == 0:
            data_note = " (NO DATA AVAILABLE)"
        segment_contexts.append({
            "label": seg.get("label", "Unnamed"),
            "context": context,
            "chunk_count": len(chunks),
            "note": data_note,
        })
    
    system_prompt = build_system_prompt("segment_comparison")
    
    # Build comparison prompt
    segments_text = ""
    for i, sc in enumerate(segment_contexts):
        segments_text += (
            f"\n=== SEGMENT {i+1}: {sc['label']}{sc['note']} ===\n"
            f"({sc['chunk_count']} data points)\n"
            f"{sc['context']}\n"
        )
    
    dimensions_text = ", ".join(comparison_dimensions)
    
    user_prompt = (
        f"Compare the following {len(segments)} segments across these dimensions: "
        f"{dimensions_text}\n\n"
        f"INSTRUCTIONS:\n"
        f"1. For each dimension, analyze both segments and identify differences\n"
        f"2. Every finding must reference specific evidence from the data\n"
        f"3. If data is insufficient for a dimension, say so clearly\n"
        f"4. Note any data volume imbalances that may affect confidence\n"
        f"5. Provide an overall comparison summary\n\n"
        f"{segments_text}"
    )
    
    messages = [
        {"role": "system", "content": system_prompt},
        {"role": "user", "content": user_prompt},
    ]
    
    result = await call_llm(messages, task_type="segment_comparison", api_key=api_key)
    
    if result.get("error") or not result.get("content"):
        return {
            "comparison": None,
            "error": result.get("error", "LLM call failed"),
            "metadata": {"model_used": result.get("model_used")},
        }
    
    content = result["content"]
    
    return {
        "comparison": content.get("comparison", {}),
        "metadata": {
            "segment_count": len(segments),
            "dimensions": comparison_dimensions,
            "model_used": result.get("model_used", "unknown"),
            "latency_ms": result.get("latency_ms", 0),
            "data_balance": {
                sc["label"]: sc["chunk_count"] for sc in segment_contexts
            },
        },
    }
