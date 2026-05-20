# Additional AI Features — Detailed Implementation Test Cases

This document defines specific unit, integration, and manual verification test cases for the v3.0 premium upgrades across the three core features: **AI Smart Summaries**, **Ask Anything**, and **Deep Researcher**.

---

## Component 1: AI Smart Summaries (Brief Generation & Custom Templates)

### 1. Template Resolution & Context Selection

| Test Case ID | Feature Scope | Description / Steps | Expected Behavior |
|--------------|---------------|---------------------|-------------------|
| **TC-SS-EXT-01** | Context Selector | Change Context Type selector from `Opportunity / Deal Profile` to `Call Recording / Transcript`. | The list of available templates immediately filters to show only those matching `context_type: "call"`. |
| **TC-SS-EXT-02** | Template Listing | Load the Smart Summaries page with an active backend. | The template selector query `/api/v1/templates` completes and merges both custom templates from database and standard static default templates. |
| **TC-SS-EXT-03** | Custom Template Creation | Click `+ Add Template`, define name as "Executive Churn Review", set context scope to `Strategic Account Profile`, add 2 sections (e.g. "Direct Competitors", "Expansion Plan"), and click Create. | The template payload is submitted to the Gateway API (`/api/v1/templates`). It saves successfully, closes the dialog, and sets the template selector to the newly created template. |

### 2. Grounding Feedback & Citations

| Test Case ID | Feature Scope | Description / Steps | Expected Behavior |
|--------------|---------------|---------------------|-------------------|
| **TC-SS-EXT-04** | Interactive Citations | Generate a summary brief and locate an inline citation number (e.g. `[1]`). Click on the superscript citation badge. | A bottom modal/drawer opens showing the precise segment from the source document (grounded reference text) matching index `1`. |
| **TC-SS-EXT-05** | Grounding Feedback | Scroll to the feedback widget, click `Inaccurate / Hallucination`. Select flags `hallucination` and `bad_citation`, enter notes "The pricing mention was hallucinated", and click `Submit Grounding Review`. | The client issues a `POST /api/v1/feedback` to the backend. The UI updates to show a checkmark confirmation, and the feedback details are saved to database. |
| **TC-SS-EXT-06** | Grounding Score | View the generated document header. | The document header displays the `Grounded Confidence Score` badge dynamically retrieved from the pipeline analysis. |

---

## Component 2: Ask Anything (RAG Chat Panel)

### 3. Session Persistence & Category Routing

| Test Case ID | Feature Scope | Description / Steps | Expected Behavior |
|--------------|---------------|---------------------|-------------------|
| **TC-AA-EXT-01** | Session Rail Navigation | Click `+ New` button in the Sessions panel. Type a query and submit it. | A new session is initialized in the local state or database, and the message thread clears to start a fresh thread. |
| **TC-AA-EXT-02** | Category Focus Filtering | Select category `Objections` in the left panel and send "What were the main objections?". | The API query passes the `category: "objections"` constraint, and the LLM prioritizes extraction of objection items from meeting transcripts. |
| **TC-AA-EXT-03** | Deep Research Escalation | Ask a complex query like "What is the market pricing strategy of competitor Acme Corp?". On the assistant response card, click `Escalate to Deep Web Research`. | The query text is automatically copied, a background Deep Research agent job is launched via `POST /api/v1/research/submit`, and the UI displays a confirmation with the Job ID. |

---

## Component 3: Deep Researcher (Agentic Search Engine)

### 4. Background Execution & Control

| Test Case ID | Feature Scope | Description / Steps | Expected Behavior |
|--------------|---------------|---------------------|-------------------|
| **TC-DR-EXT-01** | Search Domain Filter | Enter a research query, type `preferred_domain: "github.com"`, and launch research. | The research task is submitted. The crawler and search engine restrict or prioritize results coming from the preferred domain. |
| **TC-DR-EXT-02** | Research Cancellation | Start a new Deep Research job with 4 depth cycles. While status is `planning` or `searching`, click the `Cancel` button. | The client issues a cancellation request to the backend. Polling stops immediately, and the status changes to `cancelled` with a graceful banner. |
| **TC-DR-EXT-03** | Report Export (.md) | Select a completed research task from History. View the report and click `Download .md`. | A browser download is triggered containing the fully structured markdown report, complete with citations and source URL listings. |
