import { useState, useRef, useEffect } from "react";
import ChatMessage from "./ChatMessage";
import * as API from "../lib/api-client";
import styles from "./ChatPanel.module.css";

const SUGGESTIONS = [
  "Summarize latest meeting transcripts",
  "Which deal has the highest risk of churn?",
  "What objections came up in Acme Corp call?",
  "Analyze our pipeline distribution by stage",
  "Who are the key decision makers for deal 101?",
  "Recommend next steps to handle pricing objections"
];

export default function ChatPanel({ apiKey, openRouterKey }) {
  const initialMessages = [
    {
      id: "welcome",
      role: "assistant",
      content: "Hello 👋 I'm **DealsIQX Ask Anything**, your conversational AI intelligence panel.\n\nAsk me anything about meeting transcripts, customer objections, action items, or pipeline status. If your question requires deep web research, you can escalate it to the Deep Researcher.",
      category: "General"
    }
  ];

  const [messages, setMessages] = useState(initialMessages);
  const [sessions, setSessions] = useState([]);
  const [activeSessionId, setActiveSessionId] = useState("session-default");
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [escalating, setEscalating] = useState(false);
  const [contextType, setContextType] = useState("deal");
  const [category, setCategory] = useState("pipeline"); // pipeline, objections, details, financials

  const bottomRef = useRef(null);
  const inputRef = useRef(null);

  // Load past query sessions on mount
  useEffect(() => {
    loadSessions();
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const loadSessions = async () => {
    try {
      const data = await API.getQuerySessions("demo_user");
      if (data && data.length > 0) {
        setSessions(data);
      }
    } catch (e) {
      console.warn("Failed to fetch query sessions from backend, running local session.");
    }
  };

  async function send(text) {
    const userText = (text || input).trim();
    if (!userText || loading) return;

    setInput("");
    const userMsg = { 
      id: Date.now(), 
      role: "user", 
      content: userText, 
      category 
    };
    const loadingMsg = { 
      id: Date.now() + 1, 
      role: "assistant", 
      content: "", 
      isLoading: true 
    };

    setMessages(prev => [...prev, userMsg, loadingMsg]);
    setLoading(true);

    try {
      const history = messages
        .filter(m => !m.isLoading && m.id !== "welcome")
        .slice(-8)
        .map(m => ({ role: m.role, content: m.content }));

      const payload = {
        session_id: activeSessionId,
        messages: [...history, { role: "user", content: userText }],
        context_type: contextType,
        context_id: "default-id",
        model: "groq/meta-llama/llama-4-scout-17b-16e-instruct"
      };

      const response = await API.askAnything(payload, apiKey);

      setMessages(prev =>
        prev.map(m =>
          m.id === loadingMsg.id
            ? { 
                ...m, 
                content: response.answer || "No response content received.", 
                citations: response.citations || [], 
                category: response.category || category,
                suggested_questions: response.suggested_questions || [],
                isLoading: false 
              }
            : m
        )
      );

      if (response.suggested_questions?.length) {
        setFollowUps(response.suggested_questions);
      } else {
        setFollowUps([]);
      }
    } catch (err) {
      setMessages(prev =>
        prev.map(m =>
          m.id === loadingMsg.id
            ? { ...m, content: `Error: ${err.message}`, isLoading: false }
            : m
        )
      );
    } finally {
      setLoading(false);
    }
  }

  // Escalates user query to Deep Researcher
  const handleEscalateToResearch = async (queryText) => {
    if (!queryText) return;
    setEscalating(true);
    try {
      const payload = {
        query: queryText,
        depth: 3,
        user_id: "demo_user",
        model: "groq/meta-llama/llama-4-scout-17b-16e-instruct"
      };
      const job = await API.submitResearch(payload);
      alert(`Escalation successful! A Deep Researcher job has been launched in the background.\nJob ID: ${job.job_id || job.id}\nGo to the Deep Researcher tab to track status.`);
    } catch (e) {
      alert(`Escalation to Deep Research failed: ${e.message}`);
    } finally {
      setEscalating(false);
    }
  };

  const handleKey = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  };

  const handleNewChat = () => {
    setMessages(initialMessages);
    setActiveSessionId(`session-${Date.now()}`);
    setInput("");
    inputRef.current?.focus();
  };

  const [followUps, setFollowUps] = useState([]);

  return (
    <div className={styles.panel}>
      {/* Sidebar / Left Column within Chat panel for Session Lists */}
      <div className={styles.panelLeft}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <span style={{ fontSize: "0.78rem", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", color: "#ec4899" }}>Sessions</span>
          <button onClick={handleNewChat} className={styles.newChatBtnInner}>+ New</button>
        </div>
        <div className={styles.sessionList}>
          <div 
            onClick={() => setActiveSessionId("session-default")}
            className={`${styles.sessionItem} ${activeSessionId === "session-default" ? styles.sessionItemActive : ""}`}
          >
            💬 Default AI Assistant
          </div>
          {sessions.map(s => (
            <div 
              key={s.session_id} 
              onClick={() => {
                setActiveSessionId(s.session_id);
                // Load messages logic if desired
              }}
              className={`${styles.sessionItem} ${activeSessionId === s.session_id ? styles.sessionItemActive : ""}`}
            >
              💬 Session {s.session_id.substring(0, 10)}
            </div>
          ))}
        </div>
        
        <div className={styles.categoryWrap} style={{ marginTop: 20 }}>
          <label style={{ display: "block", fontSize: "0.72rem", color: "#94a3b8", fontWeight: 700, marginBottom: 6, textTransform: "uppercase" }}>Query Category Focus</label>
          <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
            {["pipeline", "objections", "financials", "details"].map(cat => (
              <button 
                key={cat}
                onClick={() => setCategory(cat)}
                style={{
                  padding: "6px 10px",
                  background: category === cat ? "rgba(139,92,246,0.15)" : "rgba(255,255,255,0.02)",
                  border: `1px solid ${category === cat ? "#8b5cf6" : "rgba(255,255,255,0.05)"}`,
                  borderRadius: 6,
                  color: category === cat ? "#c4b5fd" : "#cbd5e1",
                  fontSize: "0.78rem",
                  cursor: "pointer",
                  textAlign: "left",
                  textTransform: "capitalize"
                }}
              >
                {cat === "objections" ? "🛑 " : cat === "financials" ? "💰 " : cat === "pipeline" ? "📈 " : "🔍 "}
                {cat}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main Conversation Column */}
      <div className={styles.panelRight}>
        {/* Header */}
        <div className={styles.header}>
          <div className={styles.headerLeft}>
            <div className={styles.statusDot} />
            <span className={styles.headerTitle}>Ask Anything Session</span>
            <span className={styles.headerSub}>
              Scope: {category.toUpperCase()} · Mode: {contextType.toUpperCase()}
            </span>
          </div>
          <div className={styles.headerRight}>
            <select 
              value={contextType} 
              onChange={(e) => setContextType(e.target.value)}
              style={{ padding: "4px 8px", background: "#1e293b", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 6, color: "#fff", fontSize: "0.72rem" }}
            >
              <option value="deal">Opportunity Scope</option>
              <option value="call">Call Transcripts</option>
              <option value="account">Strategic Account</option>
            </select>
          </div>
        </div>

        {/* Message Thread */}
        <div className={styles.messages}>
          {messages.map((msg, index) => (
            <div key={msg.id || index} style={{ marginBottom: 16 }}>
              <ChatMessage msg={msg} />
              
              {/* Category Indicator Tag */}
              {msg.role === "user" && (
                <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 4 }}>
                  <span style={{ fontSize: "0.68rem", background: "rgba(139,92,246,0.12)", color: "#c4b5fd", padding: "2px 8px", borderRadius: 10, textTransform: "uppercase" }}>
                    Category: {msg.category || "General"}
                  </span>
                </div>
              )}

              {/* Escalation Button on Assistant Responses */}
              {msg.role === "assistant" && !msg.isLoading && index === messages.length - 1 && (
                <div style={{ display: "flex", gap: 10, marginTop: 8 }}>
                  <button
                    onClick={() => handleEscalateToResearch(messages[index - 1]?.content)}
                    disabled={escalating}
                    style={{
                      padding: "4px 10px",
                      background: "rgba(236,72,153,0.1)",
                      border: "1px solid rgba(236,72,153,0.3)",
                      borderRadius: 6,
                      color: "#f472b6",
                      fontSize: "0.72rem",
                      cursor: "pointer",
                      fontWeight: 600
                    }}
                  >
                    🚀 {escalating ? "Escalating..." : "Escalate to Deep Web Research"}
                  </button>
                </div>
              )}
            </div>
          ))}
          <div ref={bottomRef} />
        </div>

        {/* Suggested Follow-Ups */}
        {followUps.length > 0 && !loading && (
          <div className={styles.suggestions} style={{ padding: "0 24px" }}>
            {followUps.slice(0, 3).map((s, i) => (
              <button
                key={i}
                className={styles.suggestion}
                onClick={() => send(s)}
                style={{ fontSize: "0.78rem" }}
              >
                {s}
              </button>
            ))}
          </div>
        )}

        {/* Input Controls */}
        <div className={styles.inputArea}>
          <div className={styles.inputWrap}>
            <textarea
              ref={inputRef}
              className={styles.input}
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={handleKey}
              placeholder={`Ask about deal metadata, objections, or documents. Escalate to Deep Research if needed...`}
              rows={1}
              disabled={loading}
            />
            <button
              className={`${styles.sendBtn} ${(input.trim() && !loading) ? styles.sendActive : ""}`}
              onClick={() => send()}
              disabled={!input.trim() || loading}
            >
              {loading ? (
                <div className={styles.spinner} />
              ) : (
                <svg viewBox="0 0 20 20" fill="none" width="18" height="18">
                  <path d="M17 10L3 3l3 7-3 7 14-7z" fill="currentColor"/>
                </svg>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
