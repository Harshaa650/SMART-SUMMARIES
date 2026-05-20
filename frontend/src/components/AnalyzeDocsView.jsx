/**
 * AnalyzeDocsView.jsx — Smart Summaries UI Component
 * Implements single-document upload, context routing (4 types), template customization,
 * CRM sync, shareable links, Markdown download, RAG chat, and grounding validation feedback.
 */

import { useState, useRef, useCallback, useEffect } from "react";
import { getSupabaseClient } from "../lib/supabase";
import styles from "./AnalyzeDocsView.module.css";
import * as API from "../lib/api-client";

// ── Constants ─────────────────────────────────────────────────
const DEFAULT_MODEL = "groq/llama-3.3-70b-versatile";

// Fallback default templates matching the 4 contexts
const DEFAULT_TEMPLATES = [
  {
    id: "default-call",
    name: "Standard Call Brief",
    context_type: "call",
    sections: [
      { name: "Key Themes", focus: "What were the main themes and topics discussed?" },
      { name: "Objections Raised", focus: "What objections or concerns did the customer raise?" },
      { name: "Next Steps", focus: "What action items and next steps were agreed upon?" },
      { name: "Sentiment", focus: "What was the overall sentiment and tone?" },
      { name: "Follow-ups", focus: "What follow-up commitments were made?" }
    ],
    metadata: { is_default: true }
  },
  {
    id: "default-deal",
    name: "Standard Deal Brief",
    context_type: "deal",
    sections: [
      { name: "Deal Health", focus: "What is the current health and status of this deal?" },
      { name: "Recent Activity", focus: "What key activities occurred in the recent period?" },
      { name: "Risks & Blockers", focus: "What risks or blockers exist?" },
      { name: "Champions & Stakeholders", focus: "Who are key stakeholders and is there an identified champion?" },
      { name: "Recommended Actions", focus: "What actions should be taken to advance this deal?" }
    ],
    metadata: { is_default: true }
  },
  {
    id: "default-account",
    name: "Standard Strategic Account Profile",
    context_type: "account",
    sections: [
      { name: "Relationship Summary", focus: "What is the overall state of the relationship with this account?" },
      { name: "Open Deals", focus: "What deals are currently active?" },
      { name: "Cross-Deal Themes", focus: "What recurring themes emerge across interactions?" },
      { name: "Risk Assessment", focus: "What account-level risks should be monitored?" },
      { name: "Opportunities", focus: "What expansion or upsell opportunities exist?" }
    ],
    metadata: { is_default: true }
  },
  {
    id: "default-contact",
    name: "Standard Contact Brief",
    context_type: "contact",
    sections: [
      { name: "Interaction History", focus: "What has this contact discussed and what do they care about?" },
      { name: "Key Concerns", focus: "What objections or concerns has this contact raised?" },
      { name: "Relationship Notes", focus: "What is the relationship dynamic with this contact?" },
      { name: "Recommended Approach", focus: "How should the rep approach this contact in the next conversation?" }
    ],
    metadata: { is_default: true }
  }
];

// ── Text Extraction ───────────────────────────────────────────
async function extractTextFromFile(file) {
  if (file.type === "text/plain" || file.name.endsWith(".txt") || file.name.endsWith(".md")) {
    return await file.text();
  }
  if (file.type === "application/pdf") {
    if (!window.pdfjsLib) {
      await new Promise((resolve) => {
        const script = document.createElement("script");
        script.src = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";
        script.onload = resolve;
        document.head.appendChild(script);
      });
    }
    if (window.pdfjsLib) {
      window.pdfjsLib.GlobalWorkerOptions.workerSrc =
        "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
      try {
        const ab = await file.arrayBuffer();
        const pdf = await window.pdfjsLib.getDocument({ data: ab }).promise;
        let text = "";
        for (let i = 1; i <= pdf.numPages; i++) {
          const page = await pdf.getPage(i);
          const content = await page.getTextContent();
          text += content.items.map((item) => item.str).join(" ") + "\n";
        }
        return text;
      } catch (e) {
        console.warn("PDF.js failed:", e);
      }
    }
    return `[PDF Document: ${file.name} — ${(file.size / 1024).toFixed(1)}KB]\nNote: Text extraction failed. Consider using the backend pipeline.`;
  }
  return `[Document: ${file.name} — Type: ${file.type}]`;
}

// ── Status Component ──────────────────────────────────────────
function BackendStatus({ status }) {
  if (!status) return null;
  const { nestjs, fastapi } = status;
  return (
    <div className={styles.backendStatus}>
      <span style={{ color: nestjs ? "#22c55e" : "#ef4444" }}>
        {nestjs ? "●" : "○"} Gateway API
      </span>
      <span style={{ color: fastapi ? "#22c55e" : "#ef4444", marginLeft: 12 }}>
        {fastapi ? "●" : "○"} AI Core
      </span>
    </div>
  );
}

// ── Main Component ────────────────────────────────────────────
export default function AnalyzeDocsView({ apiKey }) {
  const [files, setFiles] = useState([]);
  const [extractedTexts, setExtractedTexts] = useState({});
  const [progress, setProgress] = useState("");
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [activeDoc, setActiveDoc] = useState(null);
  
  const [contextType, setContextType] = useState("call"); // call, deal, account, contact
  const [contextId, setContextId] = useState("default-context-101");
  const [mode, setMode] = useState("executive");
  const [audience, setAudience] = useState("");
  
  const [templates, setTemplates] = useState(DEFAULT_TEMPLATES);
  const [selectedTemplateId, setSelectedTemplateId] = useState("default-call");
  const [isTemplateModalOpen, setIsTemplateModalOpen] = useState(false);
  const [newTemplate, setNewTemplate] = useState({ name: "", context_type: "call", sections: [{ name: "", focus: "" }] });
  
  const [analyses, setAnalyses] = useState({});
  const [activeAnalysisTab, setActiveAnalysisTab] = useState("summary");
  const [expandedSections, setExpandedSections] = useState({});
  
  const [clickedCitation, setClickedCitation] = useState(null);
  const [selectedCitationSourceText, setSelectedCitationSourceText] = useState("");
  
  const [feedbackSubmitted, setFeedbackSubmitted] = useState(false);
  const [feedbackForm, setFeedbackForm] = useState({ rating: null, flags: [], notes: "" });
  
  const [chatMessages, setChatMessages] = useState([]);
  const [chatInput, setChatInput] = useState("");
  const [isChatLoading, setIsChatLoading] = useState(false);
  const [followUps, setFollowUps] = useState([]);

  const [backendStatus, setBackendStatus] = useState(null);
  const fileInputRef = useRef(null);
  const chatBottomRef = useRef(null);
  const supabase = getSupabaseClient();

  useEffect(() => {
    API.checkBackendHealth().then((status) => {
      setBackendStatus(status);
    });
    loadDbTemplates();
  }, []);

  useEffect(() => {
    const matching = templates.find((t) => t.context_type === contextType);
    if (matching) {
      setSelectedTemplateId(matching.id);
    }
  }, [contextType, templates]);

  const loadDbTemplates = async () => {
    try {
      const data = await API.listTemplates();
      if (data && data.length > 0) {
        setTemplates([...data, ...DEFAULT_TEMPLATES]);
      } else {
        setTemplates(DEFAULT_TEMPLATES);
      }
    } catch (e) {
      console.warn("Failed to load templates from database, utilizing static default templates.");
      setTemplates(DEFAULT_TEMPLATES);
    }
  };

  const handleFilesDrop = useCallback(async (newFiles) => {
    const incoming = Array.from(newFiles);
    if (incoming.length === 0) return;

    const file = incoming[0];
    setFiles([file]);

    const texts = { ...extractedTexts };
    if (!texts[file.name]) {
      setProgress(`Extracting text from ${file.name}…`);
      texts[file.name] = await extractTextFromFile(file);
    }
    setExtractedTexts(texts);
    setProgress("");
  }, [extractedTexts]);

  const removeFile = (fileName) => {
    setFiles([]);
    setExtractedTexts(prev => {
      const next = { ...prev };
      delete next[fileName];
      return next;
    });
    setAnalyses(prev => {
      const next = { ...prev };
      delete next[fileName];
      return next;
    });
    if (activeDoc === fileName) setActiveDoc(null);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    handleFilesDrop(e.dataTransfer.files);
  };

  const handleAddSection = () => {
    setNewTemplate(prev => ({
      ...prev,
      sections: [...prev.sections, { name: "", focus: "" }]
    }));
  };

  const handleRemoveSection = (index) => {
    setNewTemplate(prev => ({
      ...prev,
      sections: prev.sections.filter((_, i) => i !== index)
    }));
  };

  const handleCreateTemplateSubmit = async () => {
    if (!newTemplate.name.trim()) return alert("Please specify template name.");
    const sectionsFiltered = newTemplate.sections.filter(s => s.name.trim());
    if (sectionsFiltered.length === 0) return alert("Please add at least one section.");
    
    try {
      const payload = {
        name: newTemplate.name,
        context_type: newTemplate.context_type,
        sections: sectionsFiltered,
        metadata: { created_by: "user" }
      };
      
      setProgress("Saving template…");
      const saved = await API.createTemplate(payload);
      setTemplates(prev => [saved, ...prev]);
      setSelectedTemplateId(saved.id);
      setIsTemplateModalOpen(false);
      setNewTemplate({ name: "", context_type: "call", sections: [{ name: "", focus: "" }] });
      alert("Template created successfully!");
    } catch (e) {
      alert(`Failed to save template: ${e.message}`);
    } finally {
      setProgress("");
    }
  };

  async function generateBriefSummary(file, parentBriefId = null) {
    setIsAnalyzing(true);
    setProgress("Preparing source data…");
    setFeedbackSubmitted(false);
    setFeedbackForm({ rating: null, flags: [], notes: "" });

    try {
      const text = extractedTexts[file.name] || await extractTextFromFile(file);
      const activeTemplate = templates.find(t => t.id === selectedTemplateId) || DEFAULT_TEMPLATES.find(t => t.context_type === contextType) || DEFAULT_TEMPLATES[0];

      setProgress("Running AI brief pipeline…");

      const templateSections = activeTemplate.sections.map(s => ({
        name: s.name,
        ai_question: s.focus || `Summarize points about ${s.name}`,
        data_sources: ["CALLS", "EMAILS", "CRM"]
      }));
      
      const payload = {
        // Snake case keys for FastAPI backend routing
        context_type: contextType.toUpperCase(),
        context_id: contextId || file.name,
        template_id: activeTemplate.id && !activeTemplate.id.startsWith("default") ? activeTemplate.id : null,
        scope: "THIS_CALL",
        period_days: 30,
        chunks: [{ text: text, source_id: file.name, metadata: { speaker: "Participant", timestamp: "0:00" } }],
        crm_data: {},
        email_data: [],
        template_sections: templateSections,
        org_id: "demo_org",
        user_id: "demo_user",
        parent_brief_id: parentBriefId || "",
        model: DEFAULT_MODEL,

        // Camel case keys for NestJS gateway validation compatibility
        contextType: contextType.toUpperCase(),
        contextId: contextId || file.name,
        templateId: activeTemplate.id && !activeTemplate.id.startsWith("default") ? activeTemplate.id : null,
        scope: "THIS_CALL",
        periodDays: 30,
        crmData: {},
        emailData: [],
        orgId: "demo_org",
        userId: "demo_user",
        parentBriefId: parentBriefId || ""
      };

      const result = await API.generateBrief(payload, apiKey);

      const newAnalyses = { ...analyses, [file.name]: result };
      setAnalyses(newAnalyses);
      setActiveDoc(file.name);
      setActiveAnalysisTab("summary");
      
      if (result.metadata?.follow_up_questions?.length) {
        setFollowUps(result.metadata.follow_up_questions);
      } else {
        setFollowUps([
          `What are the immediate next steps in this ${contextType}?`,
          "Identify champions and decision makers mentioned",
          "What objections were raised?"
        ]);
      }
      
      if (supabase) {
        try {
          await supabase.from("doc_analyses").upsert({
            doc_name: file.name,
            mode,
            analysis: result,
            user_id: "demo_user",
            created_at: new Date().toISOString(),
          });
        } catch (e) {
          console.warn("Supabase persist failed:", e.message);
        }
      }

    } catch (err) {
      alert(`Generation failed: ${err.message}`);
    } finally {
      setIsAnalyzing(false);
      setProgress("");
    }
  }

  async function sendChatMessage(question = null) {
    const q = question || chatInput;
    if (!q.trim()) return;

    const userMsg = { role: "user", content: q, id: Date.now() };
    setChatMessages((prev) => [...prev, userMsg]);
    setChatInput("");
    setIsChatLoading(true);

    try {
      let docText = "";
      if (activeDoc) {
        docText = extractedTexts[activeDoc] || "";
      } else {
        docText = Object.values(extractedTexts).join("\n\n---\n\n");
      }

      const historyForPrompt = chatMessages.slice(-6).map((m) => ({ role: m.role, content: m.content }));

      const response = await API.askAnything({
        session_id: activeDoc || "session-rag",
        messages: [...historyForPrompt, { role: "user", content: q }],
        context_type: contextType.toUpperCase(),
        context_id: contextId,
        source_texts: [docText],
        model: DEFAULT_MODEL
      }, apiKey);

      const assistantMsg = { role: "assistant", content: response.answer, id: Date.now() + 1 };
      setChatMessages((prev) => [...prev, assistantMsg]);
      if (response.suggested_questions?.length) setFollowUps(response.suggested_questions);
      setTimeout(() => chatBottomRef.current?.scrollIntoView({ behavior: "smooth" }), 100);
    } catch (err) {
      setChatMessages((prev) => [...prev, { role: "assistant", content: `Error: ${err.message}`, id: Date.now() + 2 }]);
    } finally {
      setIsChatLoading(false);
    }
  }

  const handleFeedbackSubmit = async () => {
    const currentBrief = activeDoc && analyses[activeDoc] ? analyses[activeDoc] : null;
    if (!currentBrief) return;

    try {
      const type = feedbackForm.rating === 5 ? "positive" : "flagged";
      const noteStr = feedbackForm.notes + (feedbackForm.flags.length ? ` [Flags: ${feedbackForm.flags.join(", ")}]` : "");
      
      const payload = {
        brief_id: currentBrief.brief_id || "demo-brief-id",
        feedback_type: type,
        note: noteStr,
        user_id: "demo_user",

        briefId: currentBrief.brief_id || "demo-brief-id",
        feedbackType: type,
        note: noteStr,
        userId: "demo_user"
      };

      await API.submitFeedback(payload);
      setFeedbackSubmitted(true);
      alert("Thank you for your feedback! Grounding metrics updated.");
    } catch (e) {
      alert(`Failed to submit feedback: ${e.message}`);
    }
  };

  const toggleFlag = (flag) => {
    setFeedbackForm(prev => {
      const alreadyHas = prev.flags.includes(flag);
      const nextFlags = alreadyHas ? prev.flags.filter(f => f !== flag) : [...prev.flags, flag];
      return { ...prev, flags: nextFlags };
    });
  };

  const exportBriefToMarkdown = () => {
    const currentBrief = activeDoc && analyses[activeDoc] ? analyses[activeDoc] : null;
    if (!currentBrief) return;
    
    let md = `# Brief: ${activeDoc}\n`;
    md += `**Context Type:** ${contextType.toUpperCase()}\n`;
    if (currentBrief.metadata?.model_used) {
      md += `**Model:** ${currentBrief.metadata.model_used}\n`;
    }
    md += `**Generated At:** ${currentBrief.generated_at || new Date().toISOString()}\n\n`;
    
    if (Array.isArray(currentBrief.sections)) {
      currentBrief.sections.forEach(sec => {
        md += `## ${sec.title} (Grounding: ${Math.round((sec.grounding_rate || 0) * 100)}%)\n`;
        if (sec.summary) md += `${sec.summary}\n`;
        if (sec.bullets) {
          sec.bullets.forEach(b => {
            md += `- ${b.text}\n`;
          });
        }
        md += `\n`;
      });
    }
    
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `${activeDoc.split('.')[0]}_brief.md`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const renderCitationsInText = (text, citationsList = []) => {
    if (!text) return "";
    if (!citationsList || citationsList.length === 0) return text;

    const parts = text.split(/(\[\d+\])/g);
    return parts.map((part, i) => {
      const match = part.match(/^\[(\d+)\]$/);
      if (match) {
        const citationIdx = parseInt(match[1]);
        const citation = citationsList.find(c => c.index === citationIdx || c.citation_id === citationIdx);
        if (citation) {
          return (
            <span
              key={i}
              className={styles.citationBadgeClickable}
              onClick={() => {
                setClickedCitation(citationIdx);
                setSelectedCitationSourceText(citation.source_text || citation.text || "Source segment details not available.");
              }}
              title="Click to view grounding source text"
            >
              [{citationIdx}]
            </span>
          );
        }
      }
      return part;
    });
  };

  const toggleSection = (key) => {
    setExpandedSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const currentAnalysis = activeDoc ? analyses[activeDoc] : null;
  const hasAnalysis = !!currentAnalysis;

  const getGroundingScoreBadge = () => {
    if (!currentAnalysis || !currentAnalysis.sections || currentAnalysis.sections.length === 0) return null;
    const rates = currentAnalysis.sections.map(s => s.grounding_rate || 0);
    const avg = rates.reduce((a, b) => a + b, 0) / rates.length;
    const pct = Math.round(avg * 100);
    
    let color = "#ef4444"; // red
    if (pct >= 85) color = "#22c55e"; // green
    else if (pct >= 60) color = "#f59e0b"; // yellow
    
    return (
      <span className={styles.tokenBadge} style={{ border: `1px solid ${color}44`, background: `${color}15`, color }}>
        Grounded Confidence: {pct}%
      </span>
    );
  };

  return (
    <div className={styles.container}>
      {/* LEFT RAIL: Document Upload & Workflow Settings */}
      <div className={styles.leftPanel}>
        <div className={styles.leftHeader}>
          <h2 className={styles.title}><span>📄</span> AI Smart Summaries</h2>
          <p className={styles.subtitle}>Grounded Document Intelligence</p>
          <BackendStatus status={backendStatus} />
        </div>

        {/* File Upload Area */}
        <div
          className={styles.uploadZone}
          onDragOver={(e) => e.preventDefault()}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
        >
          <input
            ref={fileInputRef}
            type="file"
            multiple={false}
            accept=".pdf,.txt,.md"
            style={{ display: "none" }}
            onChange={(e) => handleFilesDrop(e.target.files)}
          />
          <div className={styles.uploadIcon}>📁</div>
          <p className={styles.uploadText}>
            Drop document to summarize
          </p>
          <p className={styles.uploadHint}>PDF, TXT, MD • Auto-Grounding Enabled</p>
        </div>

        {/* Workflow Configuration */}
        <div className={styles.configCard} style={{ background: "rgba(255,255,255,0.02)", border: "1px solid rgba(255,255,255,0.05)", borderRadius: 12, padding: 14 }}>
          <p className={styles.configSectionTitle} style={{ fontSize: "0.78rem", fontWeight: 700, color: "#ec4899", margin: "0 0 12px 0", textTransform: "uppercase", letterSpacing: "0.06em" }}>Configuration</p>
          
          {/* Context Selector */}
          <div style={{ marginBottom: 12 }}>
            <label style={{ display: "block", fontSize: "0.72rem", color: "#94a3b8", fontWeight: 700, marginBottom: 5, textTransform: "uppercase" }}>Context Type</label>
            <select 
              value={contextType} 
              onChange={(e) => setContextType(e.target.value)}
              style={{ width: "100%", padding: 8, background: "#1e293b", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 6, color: "#fff", fontSize: "0.8rem" }}
            >
              <option value="call">Call Recording / Transcript</option>
              <option value="deal">Opportunity / Deal Profile</option>
              <option value="account">Strategic Account Profile</option>
              <option value="contact">Key Contact Information</option>
            </select>
          </div>

          {/* Template Selector */}
          <div style={{ marginBottom: 12 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 5 }}>
              <label style={{ fontSize: "0.72rem", color: "#94a3b8", fontWeight: 700, textTransform: "uppercase" }}>Selected Template</label>
              <span 
                onClick={() => setIsTemplateModalOpen(true)} 
                style={{ fontSize: "0.72rem", color: "#ec4899", cursor: "pointer", fontWeight: 600 }}
              >
                + Add Template
              </span>
            </div>
            <select 
              value={selectedTemplateId} 
              onChange={(e) => setSelectedTemplateId(e.target.value)}
              style={{ width: "100%", padding: 8, background: "#1e293b", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 6, color: "#fff", fontSize: "0.8rem" }}
            >
              {templates.filter(t => t.context_type === contextType).map(t => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
          </div>

          {/* Summary Mode */}
          <div style={{ marginBottom: 12 }}>
            <label style={{ display: "block", fontSize: "0.72rem", color: "#94a3b8", fontWeight: 700, marginBottom: 5, textTransform: "uppercase" }}>Summary Focus Mode</label>
            <select 
              value={mode} 
              onChange={(e) => setMode(e.target.value)}
              style={{ width: "100%", padding: 8, background: "#1e293b", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 6, color: "#fff", fontSize: "0.8rem" }}
            >
              <option value="executive">⚡ Executive (Crisp bullet insights for management)</option>
              <option value="analyst">🔬 Analyst (Deep operational dive with stakeholder context)</option>
              <option value="technical">🛠️ Technical Assessment (Focus on product integration & constraints)</option>
              <option value="strategic">🎯 Strategic Plan (Growth direction & expansion opportunities)</option>
            </select>
          </div>

          {/* Audience */}
          <div style={{ marginBottom: 4 }}>
            <label style={{ display: "block", fontSize: "0.72rem", color: "#94a3b8", fontWeight: 700, marginBottom: 5, textTransform: "uppercase" }}>Target Audience Focus</label>
            <input 
              type="text"
              placeholder="e.g. CRO, VP Engineering, Lead Rep"
              value={audience}
              onChange={(e) => setAudience(e.target.value)}
              style={{ width: "100%", padding: 8, background: "#1e293b", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 6, color: "#fff", fontSize: "0.8rem", boxSizing: "border-box" }}
            />
          </div>
        </div>

        {/* File List */}
        {files.length > 0 && (
          <div className={styles.fileList}>
            {files.map((f, i) => (
              <div key={i} className={`${styles.fileItem} ${activeDoc === f.name ? styles.fileItemActive : ""}`}>
                <div className={styles.fileInfo} onClick={() => analyses[f.name] && setActiveDoc(f.name)}>
                  <span className={styles.fileIcon}>{f.type === "application/pdf" ? "📕" : "📝"}</span>
                  <div>
                    <p className={styles.fileName}>{f.name}</p>
                    <p className={styles.fileSize}>{(f.size / 1024).toFixed(1)} KB</p>
                  </div>
                </div>
                <div className={styles.fileActions}>
                  {analyses[f.name] && <span className={styles.fileReady}>✓</span>}
                  <button className={styles.analyzeBtn} onClick={() => generateBriefSummary(f)} disabled={isAnalyzing}>
                    Generate Brief
                  </button>
                  <button className={styles.removeFileBtn} onClick={(e) => { e.stopPropagation(); removeFile(f.name); }} title="Remove file">
                    ✕
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Progress Bar */}
        {isAnalyzing && (
          <div className={styles.progressBar}>
            <div className={styles.progressDot} />
            <span>{progress || "Processing documents…"}</span>
          </div>
        )}
      </div>

      {/* RIGHT DISPLAY PANEL: Outputs & Visualizations */}
      <div className={styles.rightPanel}>
        {!hasAnalysis && !isAnalyzing && (
          <div className={styles.emptyState}>
            <div className={styles.emptyIcon}>📄</div>
            <p className={styles.emptyTitle}>AI Smart Summaries</p>
            <p className={styles.emptyText}>
              Select a context type, load your documents, configure your template focus, and generate a grounded, hallucination-free summary brief with citation references.
            </p>
            <div className={styles.featureGrid}>
              {[
                ["⚡", "Executive Mode"],
                ["🔬", "Analyst Deep-Dive"],
                ["🛠️", "Technical Focus"],
                ["🎯", "Strategic Outlook"],
                ["🔗", "Interactive Citations"],
                ["🛡️", "Grounding Feedback Widgets"]
              ].map(([icon, label]) => (
                <div key={label} className={styles.featureChip}>
                  <span>{icon}</span> {label}
                </div>
              ))}
            </div>
          </div>
        )}

        {isAnalyzing && (
          <div className={styles.loadingState}>
            <div className={styles.loadingSpinner} />
            <p>{progress || "Processing document…"}</p>
          </div>
        )}

        {hasAnalysis && !isAnalyzing && (
          <>
            {/* Tabs for analysis components */}
            <div className={styles.analysisTabs}>
              {[
                { id: "summary", label: "📋 Summary Brief" },
                { id: "chat", label: "💬 Context Q&A" },
              ].map((t) => (
                <button
                  key={t.id}
                  className={`${styles.analysisTab} ${activeAnalysisTab === t.id ? styles.analysisTabActive : ""}`}
                  onClick={() => setActiveAnalysisTab(t.id)}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* TAB CONTENT: Summary Brief */}
            {activeAnalysisTab === "summary" && (
              <div className={styles.tabContent}>
                {currentAnalysis && (
                  <>
                    <div className={styles.docHeader} style={{ borderBottom: "1px solid rgba(255,255,255,0.06)", paddingBottom: 16, marginBottom: 20 }}>
                      <div className={styles.docTitleRow} style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <div>
                          <h3 className={styles.docTitle} style={{ margin: 0, fontSize: "1.2rem", fontWeight: 700 }}>{activeDoc}</h3>
                          <div className={styles.docMeta} style={{ display: "flex", gap: 10, marginTop: 6, flexWrap: "wrap" }}>
                            <span className={styles.docTypeBadge}>Context: {contextType.toUpperCase()}</span>
                            {getGroundingScoreBadge()}
                            {currentAnalysis.metadata?.model_used && (
                              <span style={{ fontSize: "0.7rem", color: "#94a3b8", background: "rgba(255,255,255,0.05)", padding: "2px 6px", borderRadius: 4 }}>
                                Model: {currentAnalysis.metadata.model_used.split("/").pop()}
                              </span>
                            )}
                          </div>
                        </div>
                        
                        <div style={{ display: "flex", gap: 8 }}>
                          <button
                            onClick={async () => {
                              try {
                                setProgress("Pushing to CRM…");
                                await API.pushToCRM(currentAnalysis.brief_id, "hubspot");
                                alert("Success! Brief synced to HubSpot CRM timeline as a sales activity.");
                              } catch (e) {
                                alert(`CRM Push failed: ${e.message}`);
                              } finally {
                                setProgress("");
                              }
                            }}
                            style={{ padding: "6px 12px", background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 6, color: "#cbd5e1", fontSize: "0.75rem", cursor: "pointer", display: "flex", alignItems: "center", gap: 6 }}
                          >
                            <span>📤</span> Push to CRM
                          </button>
                          
                          <button
                            onClick={async () => {
                              try {
                                setProgress("Generating shareable link…");
                                await API.shareBrief(currentAnalysis.brief_id, 72);
                                const shareUrl = `${window.location.origin}/share/brief/${currentAnalysis.brief_id}`;
                                navigator.clipboard.writeText(shareUrl);
                                alert(`Shared! Link copied to clipboard:\n${shareUrl}\n(Expires in 72 hours)`);
                              } catch (e) {
                                alert(`Sharing failed: ${e.message}`);
                              } finally {
                                setProgress("");
                              }
                            }}
                            style={{ padding: "6px 12px", background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 6, color: "#cbd5e1", fontSize: "0.75rem", cursor: "pointer", display: "flex", alignItems: "center", gap: 6 }}
                          >
                            <span>🔗</span> Share Brief
                          </button>

                          <button
                            onClick={exportBriefToMarkdown}
                            style={{ padding: "6px 12px", background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 6, color: "#cbd5e1", fontSize: "0.75rem", cursor: "pointer", display: "flex", alignItems: "center", gap: 6 }}
                          >
                            <span>📥</span> Export MD
                          </button>

                          <button
                            onClick={() => generateBriefSummary(files.find(f => f.name === activeDoc), currentAnalysis.brief_id)}
                            style={{ padding: "6px 12px", background: "rgba(236,72,153,0.15)", border: "1px solid rgba(236,72,153,0.3)", borderRadius: 6, color: "#ec4899", fontSize: "0.75rem", cursor: "pointer", display: "flex", alignItems: "center", gap: 6 }}
                            disabled={isAnalyzing}
                          >
                            <span>🔄</span> Regenerate
                          </button>
                        </div>
                      </div>
                    </div>

                    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
                      
                      {/* Render Sections mapped dynamically from Template */}
                      {Array.isArray(currentAnalysis.sections) ? (
                        currentAnalysis.sections.map((section) => (
                          <div key={section.section_id || section.title} className={styles.detailCard} style={{ border: "1px solid rgba(255,255,255,0.08)", background: "rgba(255,255,255,0.01)", borderRadius: 12 }}>
                            <button className={styles.detailToggle} onClick={() => toggleSection(section.section_id || section.title)}>
                              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                                <span style={{ color: "#ec4899", fontWeight: 700 }}>{section.title}</span>
                                <span style={{ fontSize: "0.7rem", color: "#94a3b8", background: "rgba(255,255,255,0.05)", padding: "2px 6px", borderRadius: 4 }}>
                                  Grounding: {Math.round((section.grounding_rate || 0) * 100)}%
                                </span>
                              </div>
                              <span>{expandedSections[section.section_id || section.title] ? "▶" : "▼"}</span>
                            </button>
                            {(!expandedSections[section.section_id || section.title]) && (
                              <div className={styles.detailContent}>
                                {section.summary && <p className={styles.summaryText}>{section.summary}</p>}
                                <ul style={{ margin: 0, paddingLeft: 20, color: "#cbd5e1", lineHeight: 1.6 }}>
                                  {section.bullets && section.bullets.map((bullet, idx) => (
                                    <li key={idx} style={{ marginBottom: 8 }}>
                                      {renderCitationsInText(bullet.text, bullet.citations)}
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            )}
                          </div>
                        ))
                      ) : (
                        currentAnalysis.sections && Object.entries(currentAnalysis.sections).map(([sectName, sectContent]) => (
                          <div key={sectName} className={styles.detailCard} style={{ border: "1px solid rgba(255,255,255,0.08)", background: "rgba(255,255,255,0.01)", borderRadius: 12 }}>
                            <button className={styles.detailToggle} onClick={() => toggleSection(sectName)}>
                              <span style={{ color: "#ec4899", fontWeight: 700 }}>{sectName}</span>
                              <span>{expandedSections[sectName] ? "▼" : "▶"}</span>
                            </button>
                            {(!expandedSections[sectName]) && (
                              <div className={styles.detailContent}>
                                <p className={styles.summaryText}>
                                  {renderCitationsInText(sectContent, currentAnalysis.citations)}
                                </p>
                              </div>
                            )}
                          </div>
                        ))
                      )}

                      {/* Grounded Citations Sidebar Display (if citation clicked) */}
                      {clickedCitation && (
                        <div style={{ padding: 14, background: "rgba(245,158,11,0.05)", border: "1px solid rgba(245,158,11,0.25)", borderRadius: 10, position: "relative" }}>
                          <span 
                            onClick={() => setClickedCitation(null)} 
                            style={{ position: "absolute", right: 10, top: 10, cursor: "pointer", color: "#94a3b8", fontSize: "0.8rem" }}
                          >
                            ✕ Close
                          </span>
                          <p style={{ color: "#fbbf24", fontSize: "0.75rem", fontWeight: 700, margin: "0 0 6px 0", textTransform: "uppercase" }}>
                            🔗 Grounded Source Segment for Citation [{clickedCitation}]
                          </p>
                          <p style={{ color: "#e2e8f0", fontSize: "0.85rem", fontStyle: "italic", margin: 0, lineHeight: 1.6 }}>
                            "{selectedCitationSourceText}"
                          </p>
                        </div>
                      )}

                      {/* Feedback Panel */}
                      <div style={{ background: "rgba(255,255,255,0.02)", border: "1px solid rgba(255,255,255,0.05)", borderRadius: 12, padding: 16 }}>
                        <h4 style={{ margin: "0 0 8px 0", fontSize: "0.85rem", color: "#e2e8f0" }}>🛡️ Is this summary accurate? Help us validate grounding.</h4>
                        
                        {!feedbackSubmitted ? (
                          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                            <div style={{ display: "flex", gap: 10 }}>
                              <button 
                                onClick={() => setFeedbackForm(prev => ({ ...prev, rating: 5 }))}
                                style={{ padding: "6px 12px", background: feedbackForm.rating === 5 ? "#22c55e" : "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 6, color: "#fff", cursor: "pointer" }}
                              >
                                👍 Accurate
                              </button>
                              <button 
                                onClick={() => setFeedbackForm(prev => ({ ...prev, rating: 1 }))}
                                style={{ padding: "6px 12px", background: feedbackForm.rating === 1 ? "#ef4444" : "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 6, color: "#fff", cursor: "pointer" }}
                              >
                                👎 Inaccurate / Hallucination
                              </button>
                            </div>

                            {feedbackForm.rating === 1 && (
                              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                                {["hallucination", "missing_facts", "bad_citation"].map(flag => (
                                  <button
                                    key={flag}
                                    onClick={() => toggleFlag(flag)}
                                    style={{ padding: "4px 10px", background: feedbackForm.flags.includes(flag) ? "rgba(239,68,68,0.2)" : "transparent", border: `1px solid ${feedbackForm.flags.includes(flag) ? "#ef4444" : "rgba(255,255,255,0.1)"}`, borderRadius: 20, fontSize: "0.75rem", color: "#fff", cursor: "pointer" }}
                                  >
                                    {flag.replace("_", " ").toUpperCase()}
                                  </button>
                                ))}
                              </div>
                            )}

                            <textarea
                              placeholder="Add optional notes (e.g. details on missing parts or incorrect citation match)..."
                              value={feedbackForm.notes}
                              onChange={(e) => setFeedbackForm(prev => ({ ...prev, notes: e.target.value }))}
                              style={{ width: "100%", padding: 8, background: "#1e293b", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 6, color: "#fff", fontSize: "0.8rem", minHeight: 60, resize: "vertical" }}
                            />

                            <button 
                              onClick={handleFeedbackSubmit}
                              disabled={feedbackForm.rating === null}
                              style={{ width: "fit-content", padding: "6px 16px", background: "#ec4899", border: "none", borderRadius: 6, color: "#fff", cursor: "pointer", fontWeight: 600 }}
                            >
                              Submit Grounding Review
                            </button>
                          </div>
                        ) : (
                          <p style={{ color: "#22c55e", fontSize: "0.85rem", margin: 0 }}>✓ Grounding feedback submitted! This will help optimize context retrieval parameters.</p>
                        )}
                      </div>

                    </div>
                  </>
                )}
              </div>
            )}

            {/* TAB CONTENT: Context Q&A */}
            {activeAnalysisTab === "chat" && (
              <div className={styles.chatContainer}>
                <div className={styles.chatHeader} style={{ padding: "16px 24px" }}>
                  <h4>💬 Conversational Q&A (Ask Anything)</h4>
                  <p>Ask questions grounded directly in the active document context.</p>
                </div>
                <div className={styles.chatMessages}>
                  {chatMessages.length === 0 && (
                    <div className={styles.chatWelcome}>
                      <p>Ask anything about the deal documents or call records. Every answer is grounded with citation indicators.</p>
                      {followUps.length > 0 && (
                        <div style={{ marginTop: 12 }}>
                          <p style={{ color: "#64748b", fontSize: "0.8rem", marginBottom: 8 }}>Suggested questions:</p>
                          {followUps.map((q, i) => (
                            <button key={i} className={styles.followUpBtn} onClick={() => sendChatMessage(q)}>{q}</button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                  {chatMessages.map((msg) => (
                    <div key={msg.id} className={`${styles.chatMsg} ${msg.role === "user" ? styles.chatMsgUser : styles.chatMsgAssistant}`}>
                      <div className={styles.chatMsgContent}>{msg.content}</div>
                    </div>
                  ))}
                  {isChatLoading && (
                    <div className={`${styles.chatMsg} ${styles.chatMsgAssistant}`}>
                      <div className={styles.chatTyping}><span /><span /><span /></div>
                    </div>
                  )}
                  <div ref={chatBottomRef} />
                </div>
                <div className={styles.chatInputRow} style={{ padding: "0 24px 16px 24px" }}>
                  <input
                    type="text"
                    className={styles.chatInput}
                    placeholder="Ask about this document..."
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && sendChatMessage()}
                    disabled={isChatLoading}
                  />
                  <button
                    className={styles.chatSendBtn}
                    onClick={() => sendChatMessage()}
                    disabled={isChatLoading || !chatInput.trim()}
                  >
                    ↑
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* MODAL: Template Manager */}
      {isTemplateModalOpen && (
        <div style={{ position: "fixed", top: 0, left: 0, width: "100vw", height: "100vh", background: "rgba(0,0,0,0.8)", display: "flex", justifyContent: "center", alignItems: "center", zIndex: 1000 }}>
          <div style={{ background: "#0f172a", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 16, padding: 24, width: "90%", maxWidth: 500, boxSizing: "border-box" }}>
            <h3 style={{ margin: "0 0 16px 0", color: "#fff" }}>Create Custom Brief Template</h3>
            
            <div style={{ marginBottom: 12 }}>
              <label style={{ display: "block", fontSize: "0.75rem", color: "#94a3b8", marginBottom: 5, fontWeight: 700 }}>Template Name</label>
              <input 
                type="text" 
                placeholder="e.g. Sales Director Handoff"
                value={newTemplate.name}
                onChange={(e) => setNewTemplate(prev => ({ ...prev, name: e.target.value }))}
                style={{ width: "100%", padding: 8, background: "#1e293b", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 6, color: "#fff" }}
              />
            </div>

            <div style={{ marginBottom: 12 }}>
              <label style={{ display: "block", fontSize: "0.75rem", color: "#94a3b8", marginBottom: 5, fontWeight: 700 }}>Context Scope</label>
              <select 
                value={newTemplate.context_type}
                onChange={(e) => setNewTemplate(prev => ({ ...prev, context_type: e.target.value }))}
                style={{ width: "100%", padding: 8, background: "#1e293b", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 6, color: "#fff" }}
              >
                <option value="call">Call Recording / Transcript</option>
                <option value="deal">Opportunity / Deal Profile</option>
                <option value="account">Strategic Account Profile</option>
                <option value="contact">Key Contact Information</option>
              </select>
            </div>

            <div style={{ marginBottom: 16, maxHeight: 200, overflowY: "auto", paddingRight: 5 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                <label style={{ fontSize: "0.75rem", color: "#94a3b8", fontWeight: 700 }}>Sections / Items to Extract</label>
                <button 
                  onClick={handleAddSection}
                  style={{ background: "transparent", border: "none", color: "#ec4899", fontSize: "0.75rem", cursor: "pointer", fontWeight: 600 }}
                >
                  + Add Section
                </button>
              </div>

              {newTemplate.sections.map((sect, i) => (
                <div key={i} style={{ display: "flex", gap: 10, marginBottom: 8, alignItems: "center" }}>
                  <input 
                    type="text" 
                    placeholder="Section Title"
                    value={sect.name}
                    onChange={(e) => setNewTemplate(prev => {
                      const copy = [...prev.sections];
                      copy[i].name = e.target.value;
                      return { ...prev, sections: copy };
                    })}
                    style={{ flex: 1, padding: 6, background: "#1e293b", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 6, color: "#fff", fontSize: "0.8rem" }}
                  />
                  <input 
                    type="text" 
                    placeholder="Focus instruction"
                    value={sect.focus}
                    onChange={(e) => setNewTemplate(prev => {
                      const copy = [...prev.sections];
                      copy[i].focus = e.target.value;
                      return { ...prev, sections: copy };
                    })}
                    style={{ flex: 2, padding: 6, background: "#1e293b", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 6, color: "#fff", fontSize: "0.8rem" }}
                  />
                  {newTemplate.sections.length > 1 && (
                    <button 
                      onClick={() => handleRemoveSection(i)}
                      style={{ background: "transparent", border: "none", color: "#ef4444", cursor: "pointer" }}
                    >
                      ✕
                    </button>
                  )}
                </div>
              ))}
            </div>

            <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
              <button 
                onClick={() => setIsTemplateModalOpen(false)}
                style={{ padding: "6px 14px", background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 6, color: "#fff", cursor: "pointer" }}
              >
                Cancel
              </button>
              <button 
                onClick={handleCreateTemplateSubmit}
                style={{ padding: "6px 14px", background: "#ec4899", border: "none", borderRadius: 6, color: "#fff", cursor: "pointer", fontWeight: 600 }}
              >
                Create
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
