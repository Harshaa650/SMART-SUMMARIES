"""
SalesIQ FastAPI AI Layer — Main Entry Point
All AI logic lives here. NestJS calls this service.
"""

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
import uvicorn

from app.routes import briefs, query, research, templates, feedback

app = FastAPI(
    title="SalesIQ AI Engine — Smart Summaries GenAI",
    description="AI processing layer: briefs, ask-anything, deep research, templates, feedback",
    version="3.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Lock down to NestJS origin in production
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── Core AI Feature Routes (30 backend features) ─────────────────────────────
app.include_router(briefs.router, prefix="/ai/briefs", tags=["AI Smart Summaries"])
app.include_router(query.router, prefix="/ai/query", tags=["Ask Anything"])
app.include_router(research.router, prefix="/ai/research", tags=["Deep Research"])
app.include_router(templates.router, prefix="/ai/templates", tags=["Template Management"])
app.include_router(feedback.router, prefix="/ai/feedback", tags=["Feedback & Flags"])


@app.get("/health")
async def health():
    return {"status": "ok", "service": "SalesIQ AI Engine v2.0"}


if __name__ == "__main__":
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
