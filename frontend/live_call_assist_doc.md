# Live Call Assist (AI Sales Co-Pilot) - Documentation

## 1. Overview
**Live Call Assist** is a high-performance, real-time sales coaching feature within the DealsIQX platform. It acts as an "AI Co-Pilot" for sales representatives, providing instant feedback, transcription, and strategic guidance during live customer calls (e.g., Google Meet, Microsoft Teams, Zoom).

The feature is designed to reduce "cognitive load" for reps by automatically identifying buying signals, flagging risks, and suggesting the "Next Best Action" in real-time.

---

## 2. Core Features
The Live Call Assist module covers the following areas:

### 🎙️ Real-Time Transcription & Analysis
*   **Continuous Transcription**: Converts speech to text in 5-second intervals.
*   **Rolling Context Window**: Analyzes the last 30–60 seconds of conversation to provide relevant coaching.
*   **Speaker Identification**: Automatically detects and names the Sales Rep and the Client based on conversation context.

### 📊 Conversation Intelligence
*   **Talk Ratio**: Monitors the percentage of time the rep vs. the client is speaking (ideal for "80/20" listening rules).
*   **Pace & Interruption Tracking**: Measures the speed of the conversation and detects when speakers are being interrupted.
*   **Sentiment & Intent Signals**: Flags buying signals (e.g., "pricing," "implementation") and risk signals (e.g., "budget concerns," "competitor mention").

### 💡 Live Coaching & Guidance
*   **Suggested Responses**: Provides 2–3 dynamic scripts or questions the rep can use immediately.
*   **Strategic Tips**: Contextual advice based on the current sales stage (e.g., "Ask about their decision-making process now").
*   **Competitor Intelligence**: If a competitor is mentioned, the AI provides a "Talk Track" highlighting our advantages.
*   **Next Best Action**: A high-level recommendation updated every 15 seconds.

### 🪟 Advanced UI Features
*   **Picture-in-Picture (PiP) Overlay**: A dedicated "Always-on-Top" window that can be moved over Google Meet or Zoom, so the rep never has to switch tabs.
*   **Live Metrics Dashboard**: Visual indicators for Talk Ratio and Pace.
*   **Session Archiving**: Automatically saves the full transcript and a synthesized final summary to the CRM (Supabase).

---

## 3. Technology Stack
The feature leverages a hybrid architecture for speed and reliability:

| Component | Technology Used |
| :--- | :--- |
| **Frontend Framework** | React.js (Hooks, Refs, Portals) |
| **Audio Capture** | Web MediaDevices API (`getDisplayMedia`, `getUserMedia`) |
| **Audio Processing** | `MediaRecorder` & `AudioContext` (for mixing Mic + System audio) |
| **Transcription (Local)** | **Faster-Whisper** (Running on a local Python server for < 1s latency) |
| **Transcription (Cloud)** | **Groq Whisper** (`whisper-large-v3`) as a high-speed fallback |
| **Inference Engine (LLM)** | **Groq** (Llama-3.1-8b-instant) for real-time insights |
| **Inference Fallback** | **OpenRouter** (GPT-4o-mini / DeepSeek R1) |
| **Persistence/DB** | **Supabase** (PostgreSQL) for session logs and analysis storage |
| **Overlay Technology** | **Document Picture-in-Picture API** (Chrome 116+) |

---

## 4. Technical Workflow (How it Works)

1.  **Activation**: The rep clicks "Start Live Assist" and shares their browser tab (with audio enabled).
2.  **Audio Ingestion**:
    *   The app captures the **System Audio** (the client's voice).
    *   If "Entire Screen" is shared, it mixes the **Microphone** (the rep's voice) with the system audio using the Web Audio API.
3.  **Streaming Transcription**:
    *   Audio is sliced into 5,000ms blobs.
    *   Blobs are sent to the **Local Whisper Server**. If the local server is down, it falls back to **Groq Cloud**.
4.  **AI Intelligence Loop**:
    *   Every **12–15 seconds**, the app gathers the latest transcript segments.
    *   It sends the transcript + CRM Deal Context + Conversation Stats to the LLM (Groq Llama 3.1).
    *   The LLM returns a structured JSON containing headlines, signals, and suggested responses.
5.  **UI Updates**: The React state updates, refreshing the main view and the PiP Overlay with new coaching insights.
6.  **Post-Call Processing**:
    *   Upon stopping, the app triggers a "Final Summary" generation.
    *   The complete transcript, chunk-by-chunk summaries, and the synthesized final report are saved to the `live_call_sessions` table in Supabase.

---

## 5. Summary of Data Coverage
*   **Participants**: Rep Name, Client Name, Company.
*   **Topics**: Pricing, Timeline, Decision Makers, Pain Points.
*   **Competitors**: Detection of 10+ industry competitors with specific counter-strategies.
*   **Metrics**: Total words, Words Per Minute (WPM), Talk Ratio, Sentiment Score.
