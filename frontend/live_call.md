# ⚡ DealsIQX Live Call Assist: Technical Documentation

The **Live Call Assist** is a real-time sales co-pilot designed to provide "just-in-time" coaching, competitive intelligence, and risk detection during live customer calls. It uses a **Two-Layer Architecture** to balance responsiveness with deep analytical reasoning.

---

## 🏗️ Architecture: The Two-Layer System

### Layer 1: Local Event Engine (The "Nervous System")
*   **Latency:** ~50ms (Zero API Cost)
*   **Tick Rate:** Every **4 seconds**.
*   **Purpose:** Monitors the rolling transcript for immediate keyword signals (e.g., "pricing", "competitor"). It handles UI updates that require instant feedback, such as overtalking alerts or silence detection.

### Layer 2: LLM Reasoning Engine (The "Brain")
*   **Latency:** 1–3 seconds (Groq / OpenAI / OpenRouter)
*   **Trigger:** Event-driven (e.g., a speaker finishes a sentence, or a competitor is mentioned).
*   **Purpose:** Deep context analysis. It generates battle cards, strategic scripts, and synthesizes conversation momentum.

---

## ⏱️ Field Cadences (Generation Logic)

Each field in the Live Assist view is updated based on specific triggers and cooldowns to prevent "UI flickering" and ensure recommendations remain relevant.

| Feature Field | Update Cadence / Cooldown | Trigger Condition |
| :--- | :--- | :--- |
| **Transcription** | **Every 5 seconds** | Audio slices are sent to Whisper/Groq for instant text conversion. |
| **Local Signals** | **Every 4 seconds** | Local regex scan for competitors, pricing, and objections. |
| **Suggested Responses** | **20s Cooldown** | Triggered by "Turn Transitions" (when the client stops speaking). |
| **Strategic Coaching Tips** | **30s Cooldown** | Generated when specific sales barriers (objections) are detected. |
| **Momentum Score** | **25s Cooldown** | Updates as sentiment and intent signals fluctuate. |
| **Competitor Intel** | **45s Cooldown** | Fires instantly upon detection of a competitor keyword. |
| **Call Stage Tracking** | **60s Cooldown** | Evaluates keywords + elapsed time to guess the current stage. |
| **Baseline Refresh** | **Every 20 seconds** | If no event occurs, the system does a "catch-up" analysis. |

---

## 🧠 The Local Model (LocalEventEngine)

The Local Model is a lightweight, regex-based semantic engine (`src/services/localEventEngine.js`) that runs entirely in the browser. It eliminates the need for constant, expensive LLM calls.

### Core Logic:
1.  **Semantic Buckets:** Uses 7 weighted categories (Competitor, Pricing, Objection, Buying, Decision Maker, Urgency, Commitment) to score the transcript.
2.  **Turn Transition Detection:** Uses a weighted formula (Punctuation + Silence + Speech Rate) to guess when the customer has finished their thought—this is the "Magic Moment" when the LLM generates a suggested response.
3.  **Proactive Alerting:** Automatically fires "Warning" alerts if:
    *   **Overtalking:** Rep talk ratio exceeds **68%**.
    *   **Pricing Hesitation:** Pricing is mentioned twice without a positive buying signal.
    *   **Unresolved Objection:** An objection was raised 2+ minutes ago and hasn't been addressed.

---

## 🚀 All Features in Live Call Assist

### 1. Real-Time Transcription
High-fidelity streaming transcription with speaker identification. It supports local Whisper servers for maximum privacy or cloud fallbacks for speed.

### 2. Strategic Coaching Tips
Instead of generic advice, it provides **Exact Scripts**.
*   *Example:* If a budget objection is detected, it suggests: "Say: 'I understand budget is tight; many of our clients start with a Pilot to prove ROI first...'"

### 3. Dynamic Competitor Battle Cards
The moment a competitor (e.g., "Salesforce") is mentioned, the UI slides in a tailored battle card showing **Our Advantage** vs. **Their Weakness** with a specific talk track.

### 4. Deal Momentum Tracking
A real-time "Pulse" of the deal. It analyzes the ratio of positive (Buying) vs. negative (Risk) signals to give a 0-100 score of how well the call is going.

### 5. Automated Conversation Memory
The system remembers the "Unresolved Objections" from earlier in the call. If you forget to circle back to a concern, a **Critical Alert** will remind you before the call ends.

### 6. Picture-in-Picture (PiP) Overlay
A floating "Always-on-Top" window that sits over your Zoom, Teams, or Google Meet call. You never have to switch tabs to see your coaching tips.

### 7. Post-Call Intelligence Export
Once the call ends, the system synthesizes all chunks into a final **Synthesized AI Summary** and allows export to PDF or Markdown for CRM logging.
