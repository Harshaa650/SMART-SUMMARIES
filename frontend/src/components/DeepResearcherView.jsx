import { useState, useEffect, useRef } from "react";
import * as API from "../lib/api-client";
import styles from "./DeepResearcherView.module.css";

export default function DeepResearcherView({ apiKey }) {
  const [query, setQuery] = useState("");
  const [depth, setDepth] = useState(3);
  const [model, setModel] = useState("groq/meta-llama/llama-4-scout-17b-16e-instruct");
  
  // Advanced parameters
  const [scope, setScope] = useState("competitor"); // competitor, market, technical
  const [preferredDomain, setPreferredDomain] = useState("");
  const [history, setHistory] = useState([]);
  
  const [taskId, setTaskId] = useState(null);
  const [status, setStatus] = useState(null); // "queued", "planning", "searching", "synthesizing", "completed", "failed", "cancelled"
  const [progress, setProgress] = useState(0);
  const [steps, setSteps] = useState([]);
  const [sources, setSources] = useState([]);
  const [report, setReport] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const [activeTab, setActiveTab] = useState("report"); // "report", "sources", "steps"

  const pollIntervalRef = useRef(null);
  const stepsEndRef = useRef(null);

  // Auto-scroll steps/logs
  useEffect(() => {
    if (stepsEndRef.current) {
      stepsEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [steps]);

  // Load history on mount
  useEffect(() => {
    loadResearchHistory();
  }, []);

  // Poll for status when taskId is active
  useEffect(() => {
    if (taskId) {
      pollIntervalRef.current = setInterval(async () => {
        try {
          const res = await API.getResearchStatus(taskId);
          setStatus(res.status);
          setProgress(res.progress || 0);
          setSteps(res.steps || []);
          
          if (res.status === "completed" || res.status === "success") {
            clearInterval(pollIntervalRef.current);
            setIsLoading(false);
            const reportRes = await API.getResearchReport(taskId);
            setReport(reportRes.report_markdown || reportRes.report || "No report generated.");
            setSources(reportRes.sources || []);
            loadResearchHistory();
          } else if (res.status === "failed") {
            clearInterval(pollIntervalRef.current);
            setIsLoading(false);
            setError("Research agent encountered an error during search cycles.");
          } else if (res.status === "cancelled") {
            clearInterval(pollIntervalRef.current);
            setIsLoading(false);
            setError("Task was cancelled by the user.");
          }
        } catch (err) {
          console.error("Polling error:", err);
        }
      }, 2000);
    }

    return () => {
      if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
    };
  }, [taskId]);

  const loadResearchHistory = async () => {
    try {
      const list = await API.getResearchHistory("demo_user");
      if (list && list.length > 0) {
        setHistory(list);
      }
    } catch (e) {
      console.warn("Could not load research history from backend.");
    }
  };

  const handleStartResearch = async (e) => {
    e.preventDefault();
    if (!query.trim()) return;

    setIsLoading(true);
    setError(null);
    setTaskId(null);
    setStatus("queued");
    setProgress(5);
    setSteps(["Initializing Deep Research Agent..."]);
    setReport("");
    setSources([]);

    try {
      const res = await API.submitResearch({
        query: query,
        depth: depth,
        model: model,
        user_id: "demo_user",
        context_type: scope,
        metadata: {
          preferred_domain: preferredDomain
        }
      }, apiKey);

      setTaskId(res.job_id || res.id || res.task_id);
    } catch (err) {
      setIsLoading(false);
      setStatus(null);
      setError(err.message || "Failed to start research task.");
    }
  };

  const handleCancelResearch = async () => {
    if (!taskId) return;
    try {
      await API.cancelResearch(taskId);
      setStatus("cancelled");
      setIsLoading(false);
      if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
      setError("Research job successfully cancelled.");
    } catch (e) {
      alert(`Cancellation failed: ${e.message}`);
    }
  };

  const downloadReportMD = () => {
    if (!report) return;
    const blob = new Blob([report], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Deep_Research_Report_${new Date().toISOString().slice(0,10)}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const renderMarkdown = (text) => {
    if (!text) return null;
    return text.split("\n").map((line, idx) => {
      if (line.startsWith("# ")) {
        return <h1 key={idx} className={styles.mdH1}>{line.replace("# ", "")}</h1>;
      }
      if (line.startsWith("## ")) {
        return <h2 key={idx} className={styles.mdH2}>{line.replace("## ", "")}</h2>;
      }
      if (line.startsWith("### ")) {
        return <h3 key={idx} className={styles.mdH3}>{line.replace("### ", "")}</h3>;
      }
      if (line.startsWith("- ")) {
        return <li key={idx} className={styles.mdLi}>{line.replace("- ", "")}</li>;
      }
      if (line.trim() === "") {
        return <br key={idx} />;
      }
      const parts = line.split(/\*\*(.*?)\*\*/g);
      if (parts.length > 1) {
        return (
          <p key={idx} className={styles.mdP}>
            {parts.map((part, i) => (i % 2 === 1 ? <strong key={i}>{part}</strong> : part))}
          </p>
        );
      }
      return <p key={idx} className={styles.mdP}>{line}</p>;
    });
  };

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <h1 className={styles.title}>🔬 Agentic Deep Researcher</h1>
        <p className={styles.subtitle}>
          Run long-running multi-cycle web searches and synthesis using agentic AI.
        </p>
      </div>

      <div className={styles.grid}>
        {/* Left Control Panel */}
        <div className={styles.panelLeft}>
          <form onSubmit={handleStartResearch} className={styles.form}>
            <div className={styles.formGroup}>
              <label className={styles.label}>Research Query</label>
              <textarea
                className={styles.textarea}
                placeholder="E.g. Compare pricing models and feature sets for top 3 visual search APIs..."
                value={query}
                onChange={e => setQuery(e.target.value)}
                disabled={isLoading}
                rows={3}
                required
              />
            </div>

            <div className={styles.formGroup}>
              <label className={styles.label}>Research Scope Domain</label>
              <select
                className={styles.select}
                value={scope}
                onChange={e => setScope(e.target.value)}
                disabled={isLoading}
              >
                <option value="competitor">Competitor Intel & Pricing</option>
                <option value="market">General Market Trends</option>
                <option value="technical">Technical Framework Analysis</option>
              </select>
            </div>

            <div className={styles.row}>
              <div className={styles.formGroup} style={{ flex: 1 }}>
                <label className={styles.label}>Depth Cycles</label>
                <select
                  className={styles.select}
                  value={depth}
                  onChange={e => setDepth(Number(e.target.value))}
                  disabled={isLoading}
                >
                  <option value={1}>1 Cycle (Fast)</option>
                  <option value={2}>2 Cycles</option>
                  <option value={3}>3 Cycles (Standard)</option>
                  <option value={4}>4 Cycles (Deep)</option>
                </select>
              </div>

              <div className={styles.formGroup} style={{ flex: 2 }}>
                <label className={styles.label}>Domain Filter (optional)</label>
                <input
                  type="text"
                  className={styles.input}
                  placeholder="e.g. github.com"
                  value={preferredDomain}
                  onChange={e => setPreferredDomain(e.target.value)}
                  disabled={isLoading}
                  style={{ width: "100%", padding: 9, background: "#1e293b", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 8, color: "#fff", fontSize: "0.875rem", boxSizing: "border-box" }}
                />
              </div>
            </div>

            <div style={{ display: "flex", gap: 10, marginTop: 12 }}>
              <button
                type="submit"
                className={styles.submitBtn}
                disabled={isLoading || !query.trim()}
                style={{ flex: 1 }}
              >
                {isLoading ? "Running Research..." : "Launch Research"}
              </button>

              {isLoading && (
                <button
                  type="button"
                  onClick={handleCancelResearch}
                  className={styles.cancelBtn}
                  style={{ background: "#ef4444", color: "#fff", border: "none", borderRadius: 8, padding: "8px 16px", fontWeight: 700, cursor: "pointer" }}
                >
                  Cancel
                </button>
              )}
            </div>
          </form>

          {error && <div className={styles.errorBanner}>{error}</div>}

          {/* Running console */}
          {status && (
            <div className={styles.consoleBox}>
              <div className={styles.consoleHeader}>
                <span className={styles.consoleTitle}>Agent Console Logs</span>
                <span className={styles.consoleStatus} data-status={status}>
                  {status.toUpperCase()}
                </span>
              </div>
              <div className={styles.progressBarBg}>
                <div className={styles.progressBarFill} style={{ width: `${progress}%` }} />
              </div>
              <div className={styles.stepsLog}>
                {steps.map((step, index) => (
                  <div key={index} className={styles.stepItem}>
                    <span className={styles.stepBullet}>›</span>
                    <span className={styles.stepText}>{step}</span>
                  </div>
                ))}
                {isLoading && (
                  <div className={styles.stepLoading}>
                    <span className={styles.consoleSpinner} /> Agent searching web...
                  </div>
                )}
                <div ref={stepsEndRef} />
              </div>
            </div>
          )}

          {/* Task History Panel */}
          {history.length > 0 && (
            <div style={{ marginTop: 20 }}>
              <p style={{ fontSize: "0.78rem", fontWeight: 700, textTransform: "uppercase", color: "#ec4899", margin: "0 0 10px 0" }}>Research History</p>
              <div style={{ display: "flex", flexDirection: "column", gap: 6, maxHeight: 180, overflowY: "auto" }}>
                {history.map(item => (
                  <div 
                    key={item.job_id || item.id} 
                    onClick={async () => {
                      setTaskId(item.job_id || item.id);
                      setStatus(item.status);
                      const reportRes = await API.getResearchReport(item.job_id || item.id);
                      setReport(reportRes.report_markdown || reportRes.report || "Empty report.");
                      setSources(reportRes.sources || []);
                    }}
                    style={{
                      padding: 8,
                      background: "rgba(255,255,255,0.02)",
                      border: "1px solid rgba(255,255,255,0.05)",
                      borderRadius: 6,
                      fontSize: "0.75rem",
                      cursor: "pointer"
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", color: "#cbd5e1" }}>
                      <span style={{ fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: "70%" }}>{item.query}</span>
                      <span style={{ color: item.status === "completed" ? "#22c55e" : "#fbbf24" }}>{item.status}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right Output Panel */}
        <div className={styles.panelRight}>
          {report ? (
            <div className={styles.reportContainer}>
              <div className={styles.tabHeader} style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div style={{ display: "flex", gap: 10 }}>
                  <button
                    className={`${styles.tabBtn} ${activeTab === "report" ? styles.tabActive : ""}`}
                    onClick={() => setActiveTab("report")}
                  >
                    📄 Report Markdown
                  </button>
                  <button
                    className={`${styles.tabBtn} ${activeTab === "sources" ? styles.tabActive : ""}`}
                    onClick={() => setActiveTab("sources")}
                  >
                    🔗 Web Sources ({sources.length})
                  </button>
                </div>
                <button
                  onClick={downloadReportMD}
                  style={{
                    padding: "4px 10px",
                    background: "rgba(139,92,246,0.15)",
                    border: "1px solid rgba(139,92,246,0.3)",
                    borderRadius: 6,
                    color: "#c4b5fd",
                    fontSize: "0.75rem",
                    cursor: "pointer"
                  }}
                >
                  Download .md
                </button>
              </div>

              <div className={styles.tabContent}>
                {activeTab === "report" && (
                  <div className={styles.markdownReport}>
                    {renderMarkdown(report)}
                  </div>
                )}
                {activeTab === "sources" && (
                  <div className={styles.sourcesList}>
                    {sources.map((src, index) => (
                      <a key={index} href={src.url} target="_blank" rel="noopener noreferrer" className={styles.sourceCard}>
                        <div className={styles.sourceIcon}>🔗</div>
                        <div className={styles.sourceDetails}>
                          <div className={styles.sourceTitle}>{src.title || src.url}</div>
                          <div className={styles.sourceUrl}>{src.url}</div>
                        </div>
                      </a>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className={styles.placeholderBox}>
              <div className={styles.placeholderIcon}>🔬</div>
              <h3 className={styles.placeholderTitle}>Deep Research Results</h3>
              <p className={styles.placeholderText}>
                Submit a topic on the left to launch the agent. The final synthesized report and verified sources will appear here.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
