"""
Evidence-Backed Report Builder (SDD Feature #24)
Assembles multi-section Deep Research reports from sub-query outputs.
Per PRD §6.3.5: Executive Summary → Findings → Evidence → Risks → Recommendations
"""
import uuid
import time
from typing import Optional
from app.services.citation_linker import link_citations, validate_citation_coverage
from app.services.grounding_validator import validate_grounding
from app.services.llm_orchestrator import (
    call_llm, build_system_prompt, build_context_block
)


async def build_report(
    sub_results: list,
    query: str,
    scope: str = "",
    retrieval_context: list = None,
    api_key: str = None,
) -> dict:
    """
    Assemble a multi-section research report from sub-query results.
    
    Per SDD §24:
    1. Receive sub-query results from Orchestrator
    2. Map results to report template sections
    3. Run Citation Linker on all claims
    4. Run Grounding Validator on all sections
    5. Assemble final report JSON
    
    Per PRD §6.3.5 report structure:
    - Executive Summary
    - Key Findings
    - Supporting Evidence
    - Risks & Opportunities
    - Recommendations
    """
    report_id = uuid.uuid4().hex
    retrieval_context = retrieval_context or []
    
    # Synthesize sub-results into report sections via LLM
    system_prompt = build_system_prompt("research_synthesize")
    
    # Format sub-results for synthesis
    sub_results_text = ""
    for i, sr in enumerate(sub_results):
        sub_results_text += (
            f"\n=== SUB-RESULT {i+1}: {sr.get('question', 'Sub-query')} ===\n"
            f"Status: {sr.get('status', 'completed')}\n"
        )
        # Include findings
        findings = sr.get("findings", sr.get("content", {}))
        if isinstance(findings, dict):
            for key, val in findings.items():
                sub_results_text += f"  {key}: {val}\n"
        elif isinstance(findings, str):
            sub_results_text += f"  {findings}\n"
        
        # Include patterns if available
        patterns = sr.get("patterns", [])
        if patterns:
            sub_results_text += "  Patterns detected:\n"
            for p in patterns[:5]:
                sub_results_text += f"    - {p.get('label', '')}: frequency={p.get('frequency', 0)}\n"
    
    user_prompt = (
        f"Synthesize the following sub-query results into a structured research report.\n\n"
        f"ORIGINAL RESEARCH QUESTION: {query}\n"
        f"SCOPE: {scope}\n\n"
        f"SUB-QUERY RESULTS:\n{sub_results_text}\n\n"
        f"REPORT REQUIREMENTS:\n"
        f"1. Create an Executive Summary section\n"
        f"2. Create a Key Findings section with evidence-backed bullets\n"
        f"3. Create a Risks & Opportunities section\n"
        f"4. Create a Recommendations section\n"
        f"5. Every bullet must have sourceRefs pointing to the original data\n"
        f"6. If evidence is thin, say so clearly. Do not fabricate certainty.\n"
        f"7. Acknowledge contradictions in evidence rather than flattening them.\n"
    )
    
    # Add context if available
    if retrieval_context:
        context_block = build_context_block(retrieval_context)
        user_prompt += f"\nAVAILABLE SOURCE CONTEXT:\n{context_block}"
    
    messages = [
        {"role": "system", "content": system_prompt},
        {"role": "user", "content": user_prompt},
    ]
    
    result = await call_llm(messages, task_type="research_synthesize", api_key=api_key)
    
    if result.get("error") or not result.get("content"):
        return _build_error_report(report_id, query, scope, result.get("error", "Synthesis failed"))
    
    content = result["content"]
    raw_sections = content.get("sections", [])
    
    # Process each section through citation linker + grounding validator
    processed_sections = []
    total_stripped = 0
    
    for section in raw_sections:
        section_id = f"section_{uuid.uuid4().hex[:8]}"
        title = section.get("title", "Untitled Section")
        summary = section.get("summary", "")
        bullets = section.get("bullets", [])
        
        # Run citation linker
        linked = link_citations({"bullets": bullets}, retrieval_context)
        total_stripped += linked.get("stripped_count", 0)
        
        # Run grounding validator
        grounding = validate_grounding({"bullets": linked["bullets"]}, retrieval_context)
        
        processed_sections.append({
            "sectionId": section_id,
            "title": title,
            "summary": summary,
            "bullets": [
                {
                    "bulletId": b.get("bulletId", f"b_{uuid.uuid4().hex[:6]}"),
                    "text": b.get("text", ""),
                    "citations": b.get("citations", []),
                }
                for b in grounding.get("grounded", linked["bullets"])
            ],
            "dataSourcesUsed": _detect_sources(linked.get("citations", [])),
            "groundingRate": grounding.get("pass_rate", 1.0),
        })
    
    # Ensure required sections exist per PRD §6.3.5
    processed_sections = _ensure_required_sections(processed_sections)
    
    # Validate overall citation coverage
    coverage = validate_citation_coverage(processed_sections)
    
    report = {
        "reportId": report_id,
        "title": f"Research Report: {query[:100]}",
        "query": query,
        "scope": scope,
        "generatedAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "status": "COMPLETED",
        "sections": processed_sections,
        "metadata": {
            "subQueriesExecuted": len(sub_results),
            "modelUsed": result.get("model_used", "unknown"),
            "tokensUsed": result.get("tokens", {}),
            "latencyMs": result.get("latency_ms", 0),
            "bulletsStripped": total_stripped,
            "citationCoverage": coverage,
        },
    }
    
    return report


def _ensure_required_sections(sections: list) -> list:
    """Ensure the report has the required PRD §6.3.5 sections."""
    required_titles = [
        "Executive Summary",
        "Key Findings",
        "Risks & Opportunities",
        "Recommendations",
    ]
    
    existing_titles = {s["title"].lower() for s in sections}
    
    for title in required_titles:
        if title.lower() not in existing_titles:
            sections.append({
                "sectionId": f"section_{uuid.uuid4().hex[:8]}",
                "title": title,
                "summary": "Insufficient data to generate this section.",
                "bullets": [],
                "dataSourcesUsed": [],
                "groundingRate": 0,
            })
    
    # Sort by required order
    order = {t.lower(): i for i, t in enumerate(required_titles)}
    sections.sort(key=lambda s: order.get(s["title"].lower(), 99))
    
    return sections


def _detect_sources(citations: list) -> list:
    """Detect which data source types were used in a section."""
    types = set()
    for cit in citations:
        source_type = cit.get("source_type", "")
        if source_type:
            types.add(source_type)
    return sorted(types)


def _build_error_report(report_id: str, query: str, scope: str, error: str) -> dict:
    """Build a failed report structure."""
    return {
        "reportId": report_id,
        "title": f"Research Report: {query[:100]}",
        "query": query,
        "scope": scope,
        "generatedAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "status": "FAILED",
        "sections": [{
            "sectionId": "error",
            "title": "Error",
            "summary": f"Report generation failed: {error}",
            "bullets": [],
            "dataSourcesUsed": [],
            "groundingRate": 0,
        }],
        "metadata": {"error": error},
    }
