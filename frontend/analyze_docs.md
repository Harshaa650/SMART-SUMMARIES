Ran command: `python -m pip install -r requirements.txt
`
Ran command: `uvicorn main:app --reload --port 8000`
Ran command: `cd nestjs-backend`
Ran command: `npm install
`
Ran command: `npm i`
Listed directory DealsIQX_v2.1
Searched for "analyze"
Searched for "document"
Listed directory fastapi-ai
Listed directory app
Listed directory routes
Listed directory document
Listed directory modules
Viewed document.module.ts:1-284
Viewed fastapi.client.ts:1-179
Viewed summarize.py:1-99
Viewed summarizer.py:1-282
Listed directory prompts
Viewed executive.txt:1-26
Viewed analyst.txt:1-26

The "Analyze Docs" feature in DealsIQX follows a sophisticated technical pipeline involving **NestJS** for orchestration, **FastAPI** for AI processing, and **LiteLLM/Groq** for high-performance inference.

Here is the technical breakdown of how a document is analyzed:

### 1. Orchestration Layer (NestJS)
When you trigger an analysis, the `DocumentModule` in the NestJS backend manages the lifecycle:
- **Record Creation**: It immediately creates a record in **Supabase** with a status of `UPLOADED` or `PROCESSING`.
- **Handoff**: It forwards the data (either the file bytes or extracted text) to the FastAPI AI service.
- **Persistence**: Once the AI returns the analysis, NestJS saves the structured JSON result and tracks **cost metrics** (tokens used, estimated USD cost).

### 2. AI Processing Pipeline (FastAPI)
The core logic resides in the `fastapi-ai` service, specifically within the `summarize_document` function.

#### **A. Text Extraction**
If a file is uploaded, the system uses `PyMuPDF` or `pypdf` (via `extract_text_from_bytes`) to convert the document into raw text while preserving as much structure as possible.

#### **B. Map-Reduce for Long Documents**
If the document is large (exceeding 6,000 characters), the system employs a **Map-Reduce strategy**:
1.  **Map**: The document is split into chunks. Each chunk is summarized individually to capture all key facts, dates, and decisions.
2.  **Reduce**: These chunk summaries are combined into a single "condensed" context for the final analysis, ensuring no critical information is lost due to model context limits.

#### **C. Mode-Specific Prompting**
The system uses distinct "system prompts" based on your selected mode:
- **Executive Mode**: Uses `executive.txt`. It forces the model to be extremely concise (3-5 bullet points), focusing only on high-level business impact and "VP-level" next steps.
- **Analyst Mode**: Uses `analyst.txt`. It instructs the model to generate a deep-dive report (8-10 paragraphs), extracting sentiment signals, competitive landscape details, and detailed risk mitigation strategies.

### 3. Inference and Parsing
- **Inference**: The system calls **Llama 3.3 70B** (via **Groq** and **LiteLLM**) for near-instant, high-quality reasoning.
- **Structured Output**: The AI is strictly instructed to return **Pure JSON** matching a specific Pydantic schema (`DocumentAnalysis`).
- **Validation**: The `parse_analysis_json` function cleans the LLM output (stripping markdown fences) and validates it against the schema to ensure the frontend can render it without errors.

### 4. Technical Stack Summary
| Component | Technology |
| :--- | :--- |
| **Backend API** | NestJS (TypeScript) |
| **AI Engine** | FastAPI (Python) |
| **LLM Inference** | LiteLLM + Groq (Llama 3.3 / 3.1) |
| **Database** | Supabase (PostgreSQL) |
| **Parsing** | Pydantic (Python) |
| **Extraction** | PyMuPDF / pypdf |