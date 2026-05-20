# DealsIQX Technical Architecture & Folder Explanation

This document provides a detailed breakdown of the DealsIQX project structure, explaining the role of each component and how they interact to provide AI-powered document intelligence.

---

## 🏗 High-Level Architecture

DealsIQX follows a **Three-Tier Architecture**:

1.  **Frontend (React + Vite)**: The user interface where you upload documents, view insights, and chat with your data.
2.  **Orchestration Layer (NestJS Backend)**: A TypeScript gateway that manages data persistence (Supabase), routing, and coordinates between the UI and the AI services.
3.  **AI Engine (FastAPI-AI)**: A high-performance Python microservice dedicated to Heavy LLM processing, document chunking, RAG (Retrieval-Augmented Generation), and prompt engineering.

---

## 📂 Folder-by-Folder Breakdown

### 1. `fastapi-ai/` (The AI Engine)
This is the "brain" of the application. It uses Python's rich AI ecosystem to handle complex document processing.

#### `app/services/` (Core Logic)
-   **`summarizer.py`**: Handles the logic for "Executive" and "Analyst" modes. It manages long-document chunking and ensures the AI output matches the strict JSON schema required by the UI.
-   **`rag_engine.py`**: The "Retrieval-Augmented Generation" core. It breaks documents into searchable snippets and finds the most relevant context to answer user questions in the Chat tab.
-   **`chunker.py`**: Utilities for splitting large PDF or Text files into smaller pieces so they fit within the LLM's memory limits (context window).
-   **`comparator.py`**: Specialized logic for comparing two or more documents to find differences in pricing, dates, or terms.
-   **`text_extractor.py`**: Handles the raw extraction of text from various file formats like PDF, Markdown, and TXT.

#### `app/prompts/` (AI Personality)
-   **`executive.txt`**: Contains the strict instructions that force the AI to be concise (3-5 bullets) and focus on "Business Impact" for C-level users.
-   **`analyst.txt`**: Contains instructions for the "Analyst" mode, demanding deep-dives, stakeholder analysis, and 30+ lines of detail.
-   **`qa.txt`**: The system prompt for the Chat interface, ensuring the AI only answers based on the provided document context.

#### `app/models/` (Data Contracts)
-   **`schemas.py`**: Uses Pydantic to define exactly what the AI output must look like (e.g., "Risks must have an impact level and a mitigation strategy"). This prevents the UI from crashing due to unexpected AI responses.

---

### 2. `nestjs-backend/` (The Gateway)
This is the robust middleware that handles the "business logic" of the application.

-   **`src/main.ts`**: The entry point that starts the Node.js server and configures security (CORS) and global pipes.
-   **`src/modules/document/`**: Manages document-related API endpoints. It receives files from the frontend and prepares them for the AI service.
-   **`src/modules/chat/`**: Orchestrates the RAG chat flow, tracking conversation history so the AI remembers previous questions.
-   **`src/modules/upload/`**: Handles the logic for receiving multi-part file uploads and temporary storage during processing.
-   **`src/integrations/`**: Contains logic for connecting to external services like Supabase for database storage or Groq for LLM access.

---

### 3. `src/` (The Frontend)
The React-based user interface designed for a premium, high-tech experience.

-   **`components/AnalyzeDocsView.jsx`**: The primary "Analyze Docs" dashboard. It manages the complex state of document uploads, analysis tabs (Summary/Actions/Risks), and the interactive chat.
-   **`components/AnalyzeDocsView.module.css`**: The design system for the analysis dashboard, handling the sticky navigation tabs, glassmorphism effects, and responsive layout.
-   **`lib/api-client.js`**: A centralized utility that handles all network requests. It includes smart "fallback" logic—if the NestJS backend is down, it can route AI requests directly to Groq from the browser.
-   **`lib/supabase.js`**: Initializes the connection to the Supabase database to save and load your analysis history.

---

## 🔄 How the Data Flows

1.  **Upload**: You drop a file into `AnalyzeDocsView.jsx`.
2.  **Extraction**: The frontend extracts text from the file (PDF/TXT).
3.  **Request**: The frontend calls `nestjs-backend` with the text and the chosen mode (Executive/Analyst).
4.  **Processing**: NestJS forwards this to `fastapi-ai`.
5.  **AI Insight**: `fastapi-ai` loads the prompt from `app/prompts/`, calls the LLM (Groq/Llama), validates the JSON response using `schemas.py`, and sends it back.
6.  **Display**: The frontend receives the structured data and populates the Summary, Actions, Risks, and Entities tabs.
7.  **Persist**: The result is saved to Supabase so you can see it in your "History" tab later.

---

## 🛠 Pro-Tips for Developers

-   **Adding a new Mode**: To add a third mode (e.g., "Legal Mode"), you need to create a new `.txt` file in `fastapi-ai/app/prompts/` and add the mode name to the enum in `fastapi-ai/app/models/schemas.py`.
-   **Fixing AI Logic**: If the AI is giving bad advice, the first place to look is the prompt files in `fastapi-ai/app/prompts/`.
-   **UI Layout**: All visual changes for the Analysis page should be made in `AnalyzeDocsView.module.css`.

---

## 🚀 Feature Pipelines

Each feature in DealsIQX follows a specialized AI pipeline to maximize impact and accuracy.

### 🎬 1. Analyze Call (Post-Call Intelligence)
Designed to help sales managers coach reps and reps to close deals faster after a meeting.
*   **The Pipeline**: 
    1.  **Ingestion**: Audio file (.mp3, .wav) is uploaded.
    2.  **Transcription**: Groq's **Whisper-large-v3** performs high-speed STT with speaker diarization (separating Rep from Client).
    3.  **Coaching Extraction**: The transcript is passed to the AI with a massive "Deal Intelligence" prompt.
    4.  **Structured Output**: Generates BANT compliance (Budget, Authority, Need, Timeline), deal probability scores, and talk-ratio metrics.
*   **Sub-Features**:
    *   **Competitor Battle Cards**: If a competitor is mentioned, the AI auto-generates a specific counter-strategy.
    *   **Follow-up Email**: Generates a ready-to-send, personalized follow-up email referencing specific call moments.
    *   **Next Best Action**: Provides the rep with step-by-step instructions and scripts for the next stage of the deal.

### 📄 2. Analyze Docs (Document Intelligence)
Processes contracts, proposals, and RFPs to find hidden risks and key data points.
*   **The Pipeline**:
    1.  **PDF Text Extraction**: For PDF files, the system uses **PDF.js** directly in the browser. It dynamically loads the PDF library, reads the file as an `arrayBuffer`, and iterates through every page to scrape all text items into a single searchable string.
    2.  **Persona Tailoring**: The AI uses the "Target Audience" to adjust its tone (e.g., CFO vs. Tech Lead).
    3.  **Refinement**: If the user provides a "Focus Area," the AI performs a second pass to look for specific details (e.g., "Legal Risks").
    4.  **Schema Validation**: The AI output is validated against Pydantic models to ensure Actions, Risks, and Entities are correctly structured.
*   **Sub-Features**:
    *   **Version Diffing**: Compares two versions of a contract to highlight exactly what changed in pricing or terms.
    *   **Multi-Doc Compare**: Synthesizes common themes and differences across up to 5 documents at once.
    *   **RAG Chat**: A localized Q&A bot that only answers questions using the specific document as its source of truth.

### 🎙 3. Live Assist (Real-Time Co-Pilot)
Provides a real-time heads-up display during live Google Meet or Zoom calls.
*   **The Pipeline**:
    1.  **Audio Slicing**: Captures browser tab audio in 5-second "slices."
    2.  **Rolling Transcription**: Continuous background transcription builds a "Rolling Context" window.
    3.  **Real-Time Analysis**: Every 15 seconds, the AI analyzes the last 30 seconds of conversation to generate guidance.
    4.  **Insight Merging**: New AI insights are "merged" with previous ones so the UI doesn't flicker or lose valuable tips.
*   **Sub-Features**:
    *   **Suggested Responses**: Instant scripts to handle tough customer objections as they happen.
    *   **Talk Ratio Monitoring**: Real-time bars showing if the rep is talking too much (the "70/30" rule).
    *   **Intent & Risk Signals**: Visual gauges that track if the customer sounds interested or hesitant in real-time.

---

## ⚡ Infrastructure: Groq LPUs
DealsIQX is powered by **Groq**, a high-performance AI infrastructure that uses LPUs (Language Processing Units) to deliver near-instantaneous inference.

*   **Llama-4 (Text Analysis)**: We use Groq's experimental `llama-4-scout-17b-16e-instruct` model for all document and call analysis. This next-gen architecture provides superior reasoning and sub-second response times for complex structured JSON extraction.
*   **Whisper-v3 (Audio Transcription)**: All voice and call features use Groq’s implementation of **Whisper-large-v3**, which can transcribe a 30-minute sales call in just a few seconds with high diarization accuracy.
*   **Local Security**: API keys are stored only in your browser's `localStorage` and are sent directly to Groq's endpoints, ensuring that your sensitive deal data never touches intermediary servers.
