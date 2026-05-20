"""
Answer Source Grounding Service (SDD Feature #15)
Post-generation validation that ensures every answer/bullet is traceable to a source.
Strips or rejects ungrounded content.
"""
from typing import Optional


def validate_grounding(llm_output: dict, retrieval_context: list, task_type: str = "brief") -> dict:
    """
    Grounding validation per SDD §15:
    For each bullet/claim:
      1. Check: does bullet have >= 1 sourceRef?
      2. Check: does the sourceRef exist in the RetrievalContext?
      3. Check: text overlap between bullet and cited source > threshold?
      → PASS: include bullet
      → FAIL steps 1-2: strip bullet; log ungrounded_bullet event
      → FAIL step 3: flag as low-confidence; include with warning
    
    Returns: {"grounded": [...], "stripped": [...], "low_confidence": [...], "pass_rate": float}
    """
    source_ids = _extract_source_ids(retrieval_context)
    source_texts = _extract_source_texts(retrieval_context)
    
    if task_type == "ask_anything":
        return _validate_answer_grounding(llm_output, source_ids, source_texts)
    
    return _validate_bullets_grounding(llm_output, source_ids, source_texts)


def _validate_bullets_grounding(llm_output: dict, source_ids: set, source_texts: dict) -> dict:
    """Validate brief bullets for grounding."""
    bullets = llm_output.get("bullets", [])
    grounded = []
    stripped = []
    low_confidence = []
    
    for bullet in bullets:
        text = bullet.get("text", "")
        source_refs = bullet.get("sourceRefs", [])
        citations = bullet.get("citations", [])
        refs_to_check = source_refs or citations
        
        # Step 1: Has at least one sourceRef?
        if not refs_to_check:
            stripped.append({"bullet": bullet, "reason": "no_source_ref"})
            continue
        
        # Step 2: Does sourceRef exist in retrieval context?
        ref_valid = False
        for ref in refs_to_check:
            ref_id = str(ref.get("ref", ref.get("source_id", "")))
            if ref_id in source_ids or _fuzzy_match_source(ref_id, source_ids):
                ref_valid = True
                break
        
        if not ref_valid:
            stripped.append({"bullet": bullet, "reason": "source_not_in_context"})
            continue
        
        # Step 3: Text overlap check
        overlap_score = _compute_text_overlap(text, refs_to_check, source_texts)
        
        if overlap_score < 0.2:
            low_confidence.append({
                "bullet": bullet,
                "overlap_score": overlap_score,
                "warning": "low_text_overlap"
            })
            # Include but flag
            bullet["_grounding_warning"] = "low_confidence"
            grounded.append(bullet)
        else:
            grounded.append(bullet)
    
    total = len(bullets)
    pass_rate = len(grounded) / total if total > 0 else 1.0
    
    return {
        "grounded": grounded,
        "stripped": stripped,
        "low_confidence": low_confidence,
        "pass_rate": round(pass_rate, 3),
        "total_before": total,
        "total_after": len(grounded),
        "stripped_count": len(stripped),
    }


def _validate_answer_grounding(llm_output: dict, source_ids: set, source_texts: dict) -> dict:
    """Validate Ask Anything answer for grounding."""
    answer = llm_output.get("answer", "")
    citations = llm_output.get("citations", [])
    
    if not citations:
        return {
            "grounded": [],
            "stripped": [{"answer": answer, "reason": "no_citations"}],
            "low_confidence": [],
            "pass_rate": 0.0,
            "answer_grounded": False,
            "warning": "Answer has no supporting citations",
        }
    
    valid_citations = []
    invalid_citations = []
    
    for cit in citations:
        ref_id = str(cit.get("ref", cit.get("source_id", "")))
        if ref_id in source_ids or _fuzzy_match_source(ref_id, source_ids):
            valid_citations.append(cit)
        else:
            invalid_citations.append(cit)
    
    pass_rate = len(valid_citations) / len(citations) if citations else 0.0
    
    return {
        "grounded": valid_citations,
        "stripped": invalid_citations,
        "low_confidence": [],
        "pass_rate": round(pass_rate, 3),
        "answer_grounded": pass_rate > 0.5,
        "answer": answer,
        "valid_citation_count": len(valid_citations),
    }


def _extract_source_ids(retrieval_context: list) -> set:
    """Extract all source IDs from the retrieval context."""
    ids = set()
    for item in retrieval_context:
        sid = item.get("source_id", item.get("id", ""))
        if sid:
            ids.add(str(sid))
        # Also add chunk-based IDs
        chunk_idx = item.get("chunk_index")
        if chunk_idx is not None:
            ids.add(f"chunk_{chunk_idx}")
    return ids


def _extract_source_texts(retrieval_context: list) -> dict:
    """Extract source texts keyed by source ID for overlap checking."""
    texts = {}
    for item in retrieval_context:
        sid = str(item.get("source_id", item.get("id", "")))
        text = item.get("text", item.get("content", ""))
        if sid and text:
            texts[sid] = text.lower()
        chunk_idx = item.get("chunk_index")
        if chunk_idx is not None:
            texts[f"chunk_{chunk_idx}"] = text.lower()
    return texts


def _fuzzy_match_source(ref_id: str, source_ids: set) -> bool:
    """Check if ref_id partially matches any source ID (handles ID format variations)."""
    ref_lower = ref_id.lower()
    for sid in source_ids:
        if ref_lower in sid.lower() or sid.lower() in ref_lower:
            return True
    return False


def _compute_text_overlap(bullet_text: str, refs: list, source_texts: dict) -> float:
    """
    Compute text overlap between a bullet and its cited source.
    Uses word-level Jaccard similarity as a simple overlap metric.
    """
    bullet_words = set(bullet_text.lower().split())
    if not bullet_words:
        return 0.0
    
    max_overlap = 0.0
    for ref in refs:
        ref_id = str(ref.get("ref", ref.get("source_id", "")))
        source_text = source_texts.get(ref_id, "")
        
        if not source_text:
            # Try fuzzy match
            for sid, stext in source_texts.items():
                if ref_id.lower() in sid.lower() or sid.lower() in ref_id.lower():
                    source_text = stext
                    break
        
        if source_text:
            source_words = set(source_text.split())
            intersection = bullet_words & source_words
            union = bullet_words | source_words
            if union:
                overlap = len(intersection) / len(bullet_words)  # Recall-oriented
                max_overlap = max(max_overlap, overlap)
    
    return round(max_overlap, 3)


def check_section_grounding(section_bullets: list, threshold: float = 0.5) -> dict:
    """
    Check if a brief section passes grounding threshold.
    Per SDD: if > 50% of bullets fail grounding, mark section as GENERATION_FAILED.
    """
    total = len(section_bullets)
    if total == 0:
        return {"status": "EMPTY", "pass": False}
    
    grounded = sum(1 for b in section_bullets if not b.get("_grounding_warning"))
    rate = grounded / total
    
    if rate >= threshold:
        return {"status": "PASS", "pass": True, "rate": round(rate, 3)}
    else:
        return {"status": "GENERATION_FAILED", "pass": False, "rate": round(rate, 3)}
