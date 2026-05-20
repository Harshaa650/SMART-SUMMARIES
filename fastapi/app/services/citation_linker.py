"""
Source Citation Linker (SDD Feature #5)
Attaches verifiable source references to every bullet point.
Enforces the hard invariant: no bullet without a citation.
"""
import uuid
from typing import Optional


def link_citations(llm_output: dict, retrieval_context: list, task_type: str = "brief") -> dict:
    """
    Process LLM output and link citations to source data.
    
    For each bullet:
    1. Check it has >= 1 sourceRef
    2. Resolve sourceRef to display label + navigable reference
    3. Reject bullets with zero citations
    
    Returns: {"bullets": [...], "citations": [...], "stripped_count": int}
    """
    # Build source lookup from retrieval context
    source_lookup = _build_source_lookup(retrieval_context)
    
    bullets = llm_output.get("bullets", [])
    linked_bullets = []
    all_citations = []
    stripped_count = 0
    
    for i, bullet in enumerate(bullets):
        text = bullet.get("text", "")
        source_refs = bullet.get("sourceRefs", [])
        
        if not source_refs:
            # No citation — strip this bullet per SDD invariant
            stripped_count += 1
            continue
        
        resolved_citations = []
        for ref in source_refs:
            citation = _resolve_citation(ref, source_lookup, i)
            if citation:
                resolved_citations.append(citation)
        
        if not resolved_citations:
            # All refs failed to resolve — strip bullet
            stripped_count += 1
            continue
        
        bullet_id = f"bullet_{i}_{uuid.uuid4().hex[:8]}"
        linked_bullets.append({
            "bulletId": bullet_id,
            "text": text,
            "citations": resolved_citations,
        })
        
        for cit in resolved_citations:
            cit["bullet_id"] = bullet_id
            all_citations.append(cit)
    
    return {
        "bullets": linked_bullets,
        "citations": all_citations,
        "stripped_count": stripped_count,
        "total_bullets_before": len(bullets),
        "total_bullets_after": len(linked_bullets),
    }


def link_answer_citations(llm_output: dict, retrieval_context: list) -> dict:
    """
    Process Ask Anything LLM output and link citations.
    Returns: {"answer": str, "citations": [...], "followUpQuestions": [...]}
    """
    source_lookup = _build_source_lookup(retrieval_context)
    
    answer = llm_output.get("answer", "")
    raw_citations = llm_output.get("citations", [])
    follow_ups = llm_output.get("followUpQuestions", [])
    
    resolved_citations = []
    for i, cit in enumerate(raw_citations):
        resolved = _resolve_citation(cit, source_lookup, i)
        if resolved:
            resolved_citations.append(resolved)
    
    return {
        "answer": answer,
        "citations": resolved_citations,
        "followUpQuestions": follow_ups[:5],  # Cap at 5 suggestions
        "citation_count": len(resolved_citations),
    }


def _build_source_lookup(retrieval_context: list) -> dict:
    """Build a lookup dict from retrieval context for fast citation resolution."""
    lookup = {}
    
    for item in retrieval_context:
        source_id = item.get("source_id", item.get("id", ""))
        if source_id:
            lookup[str(source_id)] = item
        
        # Also index by chunk index
        chunk_idx = item.get("chunk_index")
        if chunk_idx is not None:
            lookup[f"chunk_{chunk_idx}"] = item
    
    return lookup


def _resolve_citation(ref: dict, source_lookup: dict, index: int) -> Optional[dict]:
    """
    Resolve a single sourceRef to a full citation record.
    
    Citation resolution per SDD §5:
    - TRANSCRIPT: {callId, startSec} → "Transcript 4:12"
    - EMAIL: {emailId, sentAt} → "Email – May 28"
    - CRM: {objectType, field} → "CRM: Close Date"
    - WEB: {url, title} → "Web – Acme News"
    """
    ref_type = ref.get("type", "TRANSCRIPT")
    ref_id = ref.get("ref", ref.get("source_id", f"ref_{index}"))
    label = ref.get("label", "")
    snippet = ref.get("snippet", "")
    
    # Try to find in source lookup
    source_data = source_lookup.get(str(ref_id), {})
    
    # Resolve display label based on type
    if not label:
        label = _generate_display_label(ref_type, ref, source_data)
    
    # Build citation record
    citation = {
        "id": uuid.uuid4().hex[:12],
        "source_type": ref_type,
        "source_id": str(ref_id),
        "source_ref": ref,
        "display_label": label,
        "context_snippet": snippet or source_data.get("text", source_data.get("content", ""))[:200],
    }
    
    # Add navigable URL for web sources
    if ref_type == "WEB":
        citation["source_url"] = ref.get("url", source_data.get("url", ""))
    
    return citation


def _generate_display_label(source_type: str, ref: dict, source_data: dict) -> str:
    """Generate a human-readable display label for a citation."""
    if source_type == "TRANSCRIPT":
        start_sec = ref.get("startSec", source_data.get("metadata", {}).get("start_sec", 0))
        if start_sec:
            minutes = int(start_sec) // 60
            seconds = int(start_sec) % 60
            return f"Transcript {minutes}:{seconds:02d}"
        speaker = source_data.get("metadata", {}).get("speaker", "")
        if speaker:
            return f"Call – {speaker}"
        return "Call Transcript"
    
    elif source_type == "EMAIL":
        sent_at = ref.get("sentAt", ref.get("date", ""))
        subject = source_data.get("subject", "")
        if sent_at:
            # Extract month-day from date string
            try:
                from datetime import datetime
                dt = datetime.fromisoformat(sent_at.replace("Z", "+00:00"))
                return f"Email – {dt.strftime('%b %d')}"
            except (ValueError, TypeError):
                pass
        if subject:
            return f"Email – {subject[:30]}"
        return "Email"
    
    elif source_type == "CRM":
        obj_type = ref.get("objectType", "Record")
        field = ref.get("field", "")
        if field:
            return f"CRM: {field.replace('_', ' ').title()}"
        return f"CRM: {obj_type}"
    
    elif source_type == "WEB":
        title = ref.get("title", source_data.get("title", ""))
        if title:
            return f"Web – {title[:30]}"
        return "Web Source"
    
    return f"Source #{ref.get('ref', 'unknown')}"


def validate_citation_coverage(sections: list) -> dict:
    """
    Validate that all bullets across all sections have citations.
    Returns coverage metrics per SDD invariant.
    """
    total_bullets = 0
    cited_bullets = 0
    uncited_bullets = []
    
    for section in sections:
        for bullet in section.get("bullets", []):
            total_bullets += 1
            if bullet.get("citations"):
                cited_bullets += 1
            else:
                uncited_bullets.append(bullet.get("bulletId", "unknown"))
    
    coverage_rate = cited_bullets / total_bullets if total_bullets > 0 else 1.0
    
    return {
        "total_bullets": total_bullets,
        "cited_bullets": cited_bullets,
        "uncited_bullets": uncited_bullets,
        "coverage_rate": round(coverage_rate, 3),
        "passes_threshold": coverage_rate >= 0.95,  # 95% minimum
    }
