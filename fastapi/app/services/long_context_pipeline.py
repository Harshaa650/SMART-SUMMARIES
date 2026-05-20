"""
Long-Context Data Pipeline (SDD Feature #26)
Map-reduce pattern for processing data exceeding a single LLM context window.
"""
import math
from typing import Optional
from app.services.llm_orchestrator import (
    call_llm, build_system_prompt, build_context_block, estimate_tokens
)


MAX_CHUNK_TOKENS = 15000  # Tokens per batch
MAX_CONTEXT_WINDOW = 80000  # Max overall context


async def process_long_context(
    chunks: list,
    instruction: str,
    task_type: str = "brief_section",
    api_key: str = None,
) -> dict:
    """
    Map-reduce pipeline for large data sets (SDD §26):
    
    1. Partition chunks into batches that fit within context window
    2. MAP: Generate intermediate summaries per batch
    3. REDUCE: Synthesize intermediate summaries into final output
    
    For accounts with 100+ calls, this prevents token overflow and ensures
    no records are silently dropped (TC-DR-21).
    """
    total_tokens = sum(estimate_tokens(c.get("text", c.get("content", ""))) for c in chunks)
    
    # If data fits in a single context window, skip map-reduce
    if total_tokens <= MAX_CONTEXT_WINDOW * 0.7:  # 70% threshold for safety
        return {
            "used_map_reduce": False,
            "chunks_processed": len(chunks),
            "batches": 1,
            "result": chunks,  # Pass through as-is
        }
    
    # Partition into batches
    batches = _partition_chunks(chunks, MAX_CHUNK_TOKENS)
    
    # MAP phase: generate intermediate summaries
    intermediate_summaries = []
    for i, batch in enumerate(batches):
        summary = await _generate_batch_summary(batch, instruction, i, len(batches), api_key)
        intermediate_summaries.append(summary)
    
    # REDUCE phase: synthesize intermediate summaries
    final_result = await _synthesize_summaries(intermediate_summaries, instruction, task_type, api_key)
    
    return {
        "used_map_reduce": True,
        "chunks_processed": len(chunks),
        "batches": len(batches),
        "total_tokens_estimated": total_tokens,
        "intermediate_summaries": intermediate_summaries,
        "result": final_result,
    }


def _partition_chunks(chunks: list, max_tokens_per_batch: int) -> list:
    """Partition chunks into batches that fit within token budget."""
    batches = []
    current_batch = []
    current_tokens = 0
    
    for chunk in chunks:
        text = chunk.get("text", chunk.get("content", ""))
        chunk_tokens = estimate_tokens(text)
        
        if current_tokens + chunk_tokens > max_tokens_per_batch and current_batch:
            batches.append(current_batch)
            current_batch = []
            current_tokens = 0
        
        current_batch.append(chunk)
        current_tokens += chunk_tokens
    
    if current_batch:
        batches.append(current_batch)
    
    return batches


async def _generate_batch_summary(
    batch: list,
    instruction: str,
    batch_index: int,
    total_batches: int,
    api_key: str = None,
) -> dict:
    """Generate an intermediate summary for a single batch."""
    context = build_context_block(batch)
    
    system_prompt = (
        "You are a data summarization assistant. "
        "Produce a concise intermediate summary of the provided data batch. "
        "Preserve all key facts, themes, and source references. "
        "Return valid JSON with: {\"summary\": \"...\", \"keyPoints\": [\"...\"], \"sourceRefs\": [\"...\"]}"
    )
    
    user_prompt = (
        f"This is batch {batch_index + 1} of {total_batches}.\n"
        f"INSTRUCTION: {instruction}\n\n"
        f"Summarize the following data while preserving source references:\n\n"
        f"{context}"
    )
    
    messages = [
        {"role": "system", "content": system_prompt},
        {"role": "user", "content": user_prompt},
    ]
    
    result = await call_llm(messages, task_type="brief_section", api_key=api_key, temperature=0.1)
    
    content = result.get("content", {})
    
    return {
        "batch_index": batch_index,
        "chunk_count": len(batch),
        "summary": content.get("summary", "Batch processing failed"),
        "key_points": content.get("keyPoints", []),
        "source_refs": content.get("sourceRefs", []),
        "status": "completed" if not result.get("error") else "failed",
        "error": result.get("error"),
    }


async def _synthesize_summaries(
    summaries: list,
    instruction: str,
    task_type: str = "brief_section",
    api_key: str = None,
) -> dict:
    """Synthesize intermediate summaries into final output."""
    system_prompt = build_system_prompt(task_type)
    
    summaries_text = ""
    for s in summaries:
        summaries_text += (
            f"\n=== BATCH {s['batch_index'] + 1} ({s['chunk_count']} chunks) ===\n"
            f"Summary: {s['summary']}\n"
        )
        for kp in s.get("key_points", []):
            summaries_text += f"  • {kp}\n"
    
    user_prompt = (
        f"The following data was too large for a single pass and was processed in batches.\n"
        f"Synthesize these batch summaries into a final, coherent result.\n\n"
        f"INSTRUCTION: {instruction}\n\n"
        f"INTERMEDIATE SUMMARIES:\n{summaries_text}\n\n"
        f"Generate the final synthesis. Every bullet must reference source material from the batches."
    )
    
    messages = [
        {"role": "system", "content": system_prompt},
        {"role": "user", "content": user_prompt},
    ]
    
    result = await call_llm(messages, task_type=task_type, api_key=api_key)
    
    return result.get("content", {})
