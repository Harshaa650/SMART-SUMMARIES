"""
Web Data Integration Service (SDD Feature #25)
Optional web search for enrichment — admin-controlled.
Per PRD §2.2: Out of scope for v1, but interface is ready.
"""
from typing import Optional


async def fetch_web_data(
    query: str,
    max_results: int = 5,
    enabled: bool = False,
    api_key: str = None,
) -> dict:
    """
    Fetch web data for enrichment (stub for v1).
    
    Per PRD §2.2: Custom third-party data sources are out of scope for v1.
    This service provides the interface that will be implemented post-MVP.
    
    When enabled in post-MVP:
    1. Search web for relevant company/industry data
    2. Parse and chunk web content
    3. Add web chunks with source_type = 'WEB' to retrieval context
    4. Handle stale/404 web sources gracefully (TC-DR-20)
    """
    if not enabled:
        return {
            "enabled": False,
            "chunks": [],
            "metadata": {
                "note": "Web data integration is disabled for v1. Enable post-MVP.",
            },
        }
    
    # Post-MVP implementation placeholder
    return {
        "enabled": True,
        "chunks": [],
        "metadata": {
            "note": "Web data fetching will be implemented in a future release.",
            "query": query,
            "max_results": max_results,
        },
    }


def is_web_enabled_for_template(template_sections: list) -> bool:
    """Check if any template section includes WEB as a data source."""
    for section in template_sections:
        data_sources = section.get("data_sources", [])
        if "WEB" in data_sources:
            return True
    return False
