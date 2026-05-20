# DealsIQX - Libraries & Dependencies

This document provides an exhaustive list of all libraries used in the DealsIQX project, categorized by their location and purpose.

---

## 💻 Frontend (React + Vite)
Located in the root `/` folder. These libraries power the user interface and browser-side logic.

| Library | Purpose | Key Usage in Project |
| :--- | :--- | :--- |
| **react** | Core UI Framework | Powers all components, state management (`useState`, `useRef`), and hooks. |
| **vite** | Build Tool | Provides the lightning-fast development server and optimized production builds. |
| **@supabase/supabase-js** | Database & Auth | Direct integration with Supabase for real-time data syncing and analysis history. |
| **groq-sdk** | Browser AI | Allows the frontend to call Groq's Whisper model directly for tab-audio transcription. |
| **chart.js** | Data Visualization | Used for the "Revenue" and "Pipeline" analytics dashboards. |
| **react-chartjs-2** | React Chart Wrappers | Integrates Chart.js seamlessly into React components. |
| **lucide-react** | Iconography | Provides the consistent, modern icon set used throughout the sidebar and buttons. |
| **react-markdown** | Content Rendering | Renders the complex multi-paragraph "Analyst Mode" reports from raw LLM text to formatted HTML. |
| **pdf.js** | Browser PDF Parsing | Loaded via CDN in `AnalyzeDocsView.jsx` to scrape text from PDFs without a backend. |

---

## ⚡ Orchestration Layer (NestJS)
Located in `/nestjs-backend`. This layer handles business logic, file uploads, and gateway routing.

| Library | Purpose | Key Usage in Project |
| :--- | :--- | :--- |
| **@nestjs/core** | Backend Framework | Provides the modular, scalable architecture for the gateway API. |
| **axios** | HTTP Client | Used by NestJS to "proxy" requests from the frontend to the Python AI service. |
| **multer** | File Uploads | Handles incoming multipart/form-data when users upload documents for analysis. |
| **class-validator** | Data Integrity | Ensures that all data sent to the backend follows strict rules (e.g., valid IDs, non-empty strings). |
| **rxjs** | Reactive Programming | Manages asynchronous data streams, particularly for complex document processing flows. |
| **uuid** | ID Generation | Generates cryptographically strong unique identifiers for new deals and documents. |

---

## 🧠 AI Engine (FastAPI)
Located in `/fastapi-ai`. This layer contains the heavy machine learning and document intelligence logic.

| Library | Purpose | Key Usage in Project |
| :--- | :--- | :--- |
| **fastapi** | High-performance API | A modern, fast Python framework for building the AI microservice endpoints. |
| **litellm** | LLM Gateway | Provides a unified interface to call Groq, OpenAI, and Anthropic. We use it primarily for **Llama-4** access. |
| **pydantic** | Schema Enforcement | **Critical**: Forces the LLM to output valid JSON that exactly matches our UI requirements (Actions, Risks, etc.). |
| **PyMuPDF (fitz)** | Deep PDF Parsing | Used for advanced text extraction where browser-side parsing might fail or be incomplete. |
| **pypdf** | PDF Metadata | Extra layer for handling complex PDF structures and metadata extraction. |
| **httpx** | Async HTTP | Used for making non-blocking calls to AI providers, ensuring high throughput for multiple users. |
| **uvicorn** | ASGI Server | The high-performance web server that hosts the FastAPI application. |
| **python-dotenv** | Config Management | Securely loads environment variables like `GROQ_API_KEY` from the `.env` file. |

---

## 🛠 Summary of Technology Stack
*   **Language**: TypeScript (Front/Back) & Python (AI).
*   **AI Models**: Llama-4-Scout (Text), Whisper-v3 (Audio).
*   **Infrastructure**: Groq LPUs (Compute), Supabase (Database).
*   **UI System**: CSS Modules + Vanilla CSS for premium performance.
