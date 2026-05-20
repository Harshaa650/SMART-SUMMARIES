# SalesIQ v2.0 — Full Document Intelligence Pipeline

> **Upgrade from:** Vite + React (Groq direct)  
> **Upgraded to:** Vite + React → NestJS → FastAPI (full backend pipeline)  
> **Original UI:** 100% preserved — no visual changes

---

## Architecture

```
Browser (Vite+React)
    │
    │  Next.js → NestJS (when migrating)
    ▼
NestJS :3001   ← Orchestration, Supabase, auth
    │
    ▼
FastAPI :8000  ← ALL AI logic (summarize, RAG, compare, extract)
    │
    ▼
Groq API       ← LLM calls via LiteLLM
    │
    ▼
Supabase       ← Storage, PostgreSQL, Realtime
```

**Fallback chain:** If NestJS is down → direct FastAPI. If FastAPI is down → direct Groq in browser.  
This means the app **always works**, even with no backend running.

---

## Quick Start

### 1. Prerequisites

```bash
node >= 18
python >= 3.11
npm
pip
```

### 2. Set up environment variables

```bash
# FastAPI
cp salesiq-upgrade/fastapi-ai/.env.example salesiq-upgrade/fastapi-ai/.env
# Edit: add GROQ_API_KEY, SUPABASE_URL, SUPABASE_SERVICE_KEY

# NestJS
cp salesiq-upgrade/nestjs-backend/.env.example salesiq-upgrade/nestjs-backend/.env
# Edit: add SUPABASE_URL, SUPABASE_SERVICE_KEY

# Frontend (optional — defaults to localhost)
cp salesiq-upgrade/frontend-enhancements/.env.example salesiq-enhanced/.env
```

### 3. Install and run

```bash
# Option A: All at once
chmod +x salesiq-upgrade/start-all.sh
./salesiq-upgrade/start-all.sh

# Option B: Individually
# Terminal 1 — FastAPI
cd salesiq-upgrade/fastapi-ai
python -m venv venv && source venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --reload --port 8000

# Terminal 2 — NestJS
cd salesiq-upgrade/nestjs-backend
npm install && npm run start:dev

# Terminal 3 — Frontend
cd salesiq-enhanced
npm install && npm run dev
```

### 4. Set up Supabase

Run `salesiq-upgrade/supabase-schema.sql` in your Supabase SQL Editor.  
This creates: `documents`, `document_chunks`, `document_analyses`, `chat_messages`, `cost_tracking`.

---

## What Was Changed

### Files ADDED (new services)

```
salesiq-upgrade/
├── fastapi-ai/                         ← NEW: Full AI layer
│   ├── main.py                         ← FastAPI app entry point
│   ├── requirements.txt
│   ├── .env.example
│   └── app/
│       ├── models/schemas.py           ← Pydantic schemas (DocumentAnalysis, RAGResponse, etc.)
│       ├── prompts/
│       │   ├── executive.txt           ← Executive mode prompt (3-5 bullets)
│       │   ├── analyst.txt             ← Analyst mode prompt (30+ lines)
│       │   └── qa.txt                  ← RAG chat prompt
│       ├── services/
│       │   ├── summarizer.py           ← Core summarization + LiteLLM + map-reduce
│       │   ├── chunker.py              ← RecursiveCharacterTextSplitter implementation
│       │   ├── rag_engine.py           ← RAG retrieval + chat
│       │   ├── text_extractor.py       ← PyMuPDF + pypdf extraction
│       │   ├── comparator.py           ← Multi-doc comparison + version diff
│       │   └── action_extractor.py     ← Insight extraction
│       └── routes/
│           ├── summarize.py            ← POST /ai/summarize/text, /upload
│           ├── rag.py                  ← POST /ai/rag/ask, /chunk
│           ├── compare.py              ← POST /ai/compare/documents
│           ├── version.py              ← POST /ai/version/diff
│           └── extract.py             ← POST /ai/extract/insights
│
├── nestjs-backend/                     ← NEW: Orchestration layer
│   ├── src/
│   │   ├── main.ts
│   │   ├── app.module.ts
│   │   ├── integrations/
│   │   │   ├── supabase.client.ts      ← All Supabase operations
│   │   │   └── fastapi.client.ts       ← Typed FastAPI HTTP client
│   │   └── modules/
│   │       ├── document/document.module.ts   ← Document CRUD + pipeline trigger
│   │       ├── upload/upload.module.ts       ← Signed URL + direct upload
│   │       ├── chat/chat.module.ts           ← RAG chat orchestration
│   │       ├── compare/compare.module.ts     ← Comparison + version diff
│   │       └── version/version.module.ts
│   └── package.json
│
├── frontend-enhancements/
│   └── src/
│       ├── lib/api-client.js           ← Routed API client (NestJS → FastAPI fallback)
│       └── components/
│           ├── AnalyzeDocsView.jsx     ← REPLACED (see below)
│           └── AnalyzeDocsView.addendum.css
│
├── supabase-schema.sql                 ← Full schema for document pipeline
└── start-all.sh                       ← One-command startup
```

### Files MODIFIED (frontend)

| File | Change |
|------|--------|
| `src/components/AnalyzeDocsView.jsx` | Full replacement — same UI, massively upgraded internals |
| `src/lib/api-client.js` | New file — routes to NestJS/FastAPI with Groq fallback |
| `src/components/AnalyzeDocsView.module.css` | Append contents of `AnalyzeDocsView.addendum.css` to bottom |
| `.env` (root) | Add `VITE_NESTJS_URL` and `VITE_FASTAPI_URL` vars |

### Files UNTOUCHED

Every other file in the project — all views, CSS, hooks, data, App.jsx, Sidebar, etc.

---

## Feature Deep-Dive

### Executive vs Analyst Mode

| | Executive ⚡ | Analyst 🔬 |
|---|---|---|
| **For** | VP Sales, C-suite managers | Account Executives, Sales Analysts |
| **Summary length** | 3-5 bullet points | 8-10 paragraphs (30+ lines) |
| **Action items** | Top 5 max | 8-12 detailed |
| **Risks** | HIGH/MEDIUM only | All levels, deep mitigation |
| **Detailed sections** | None | 5-8 sections (stakeholders, competitive, etc.) |
| **Sentiment signals** | Not shown | 5-8 extracted signals |
| **Themes** | Not shown | 5-8 themes |
| **Chat answers** | 2-4 sentences | Full detailed with context |

**Both modes use the SAME pipeline** — different prompts, stored separately in Supabase.

### Document Pipeline Flow

```
1. User uploads file → Browser extracts text (PDF.js)
2. AnalyzeDocsView → api-client.js → NestJS POST /documents/analyze/text
3. NestJS → FastAPI POST /ai/summarize/text
4. FastAPI:
   a. Chunk document (RecursiveCharacterTextSplitter, 1500 chars, 200 overlap)
   b. Map-reduce if > 6000 chars (summarize each chunk, then synthesize)
   c. Load mode-specific prompt (executive.txt or analyst.txt)
   d. Call Groq via LiteLLM
   e. Parse + validate with Pydantic (DocumentAnalysis schema)
   f. Calculate cost metrics
5. NestJS → saves to Supabase (document_analyses)
6. NestJS → tracks cost (cost_tracking)
7. Returns DocumentAnalysis to frontend
```

### RAG Chat Flow

```
1. User types question in chat tab
2. api-client → NestJS POST /chat/ask
3. NestJS → FastAPI POST /ai/rag/ask
4. FastAPI:
   a. Chunk document text (1200 char chunks, 150 overlap)
   b. Score each chunk against question (keyword relevance)
   c. Select top 5 most relevant chunks
   d. Build prompt with context + conversation history
   e. Call Groq (600 tokens for executive, 1500 for analyst)
   f. Parse answer + 3 follow-up questions
5. Returns { answer, follow_up_questions, source_chunks, cost_metrics }
```

### Multi-Document Comparison

- Upload 2-5 documents in "Multi-Doc Compare" tab
- Each document condensed via map-reduce if needed
- Single LLM call compares all docs
- Returns: differences, common themes, unified action items, consolidated risks, recommendation

### Version Diffing

- Upload original + new version in "Version Diff" tab  
- Structured diff: added, removed, changed items
- Change significance: major / minor / cosmetic
- Recommendation for sales team

### Cost Tracking

Every AI call tracks:
- Model used
- Prompt tokens + completion tokens
- Estimated cost in USD
- Stored in `cost_tracking` table
- Displayed as badge on each analysis result

---

## API Reference

### FastAPI Endpoints (port 8000)

| Method | Path | Description |
|--------|------|-------------|
| POST | `/ai/summarize/text` | Summarize document text |
| POST | `/ai/summarize/upload` | Upload file + summarize |
| POST | `/ai/rag/ask` | RAG chat question |
| POST | `/ai/rag/chunk` | Chunk text for storage |
| POST | `/ai/compare/documents` | Compare 2-5 documents |
| POST | `/ai/version/diff` | Detect version changes |
| POST | `/ai/extract/insights` | Extract action items + risks |
| GET | `/health` | Health check |
| GET | `/docs` | Swagger UI |

### NestJS Endpoints (port 3001/api/v1)

| Method | Path | Description |
|--------|------|-------------|
| POST | `/documents` | Create document record |
| POST | `/documents/analyze/text` | Analyze document text |
| POST | `/documents/analyze/both-modes` | Analyze as both executive + analyst |
| GET | `/documents/:id` | Get document |
| GET | `/documents?user_id=X` | List user documents |
| POST | `/upload/signed-url` | Generate Supabase signed upload URL |
| POST | `/upload/confirm` | Confirm upload (status = UPLOADED) |
| POST | `/upload/file` | Direct file upload + analyze |
| POST | `/chat/ask` | RAG chat |
| POST | `/compare/documents` | Compare documents |
| POST | `/version/diff` | Version diff |

---

## Structured Output Schema

```typescript
// DocumentAnalysis — returned by all summarization calls
{
  executive_summary: string,        // EXEC: 3-5 bullets | ANALYST: 8-10 paragraphs
  key_decisions: string[],
  action_items: [{
    task: string,
    suggested_owner: string,
    suggested_deadline: string,
    priority: "HIGH" | "MEDIUM" | "LOW"
  }],
  risks: [{
    risk: string,
    impact: "HIGH" | "MEDIUM" | "LOW",
    mitigation: string
  }],
  key_entities: {
    people: string[],
    dates: string[],
    amounts: string[],
    organizations: string[]
  },
  sentiment: "Positive" | "Negative" | "Neutral" | "Mixed",
  document_type: string,
  confidence_score: number,          // 0-100
  key_insights: string[],            // EXEC: 5 | ANALYST: 8-12
  detailed_sections: [{              // ANALYST only, 5-8 sections
    title: string,
    content: string
  }],
  themes: string[],                  // ANALYST only
  sentiment_signals: [{              // ANALYST only
    signal: string,
    context: string,
    polarity: "positive" | "negative" | "neutral"
  }],
  follow_up_questions: string[],     // 3 context-aware questions
  cost_metrics: {
    model: string,
    prompt_tokens: number,
    completion_tokens: number,
    total_tokens: number,
    estimated_cost_usd: number
  }
}
```

---

## Troubleshooting

**Q: App works but no NestJS/FastAPI?**  
A: That's expected — the app falls back to direct Groq calls in the browser. All features work, just without Supabase persistence.

**Q: PyMuPDF not installed?**  
A: `pip install PyMuPDF` or check `requirements.txt`. pypdf is the fallback.

**Q: LiteLLM not installed?**  
A: `pip install litellm`. The summarizer falls back to direct Groq HTTP if unavailable.

**Q: Analyst mode summary too short?**  
A: Increase `max_tokens` in `summarizer.py` → `call_llm()`. Default is 4000 for analyst.

**Q: Executive mode too long?**  
A: The executive prompt enforces 3-5 bullets. If the model ignores it, reduce `max_tokens` to 1000 in `call_llm()` for executive mode.

**Q: Supabase tables already exist?**  
A: The SQL uses `CREATE TABLE IF NOT EXISTS` — safe to run multiple times.
