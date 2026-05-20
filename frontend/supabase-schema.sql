-- ═══════════════════════════════════════════════════════════════
-- SalesIQ v2.0 — Document Pipeline Schema
-- Run this in your Supabase SQL Editor AFTER the existing schema.
-- Tables: documents, document_chunks, document_analyses,
--         chat_messages, cost_tracking
-- ═══════════════════════════════════════════════════════════════

-- ── Enable extensions ─────────────────────────────────────────
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ── Documents ─────────────────────────────────────────────────
-- Tracks uploaded documents and their processing status.
CREATE TABLE IF NOT EXISTS documents (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  doc_name        TEXT NOT NULL,
  file_size       BIGINT DEFAULT 0,
  file_type       TEXT DEFAULT 'unknown',
  storage_path    TEXT,                     -- Supabase Storage path
  status          TEXT DEFAULT 'UPLOADED',  -- UPLOADED | PROCESSING | READY | FAILED
  mode            TEXT DEFAULT 'executive', -- executive | analyst
  audience        TEXT DEFAULT '',
  model           TEXT DEFAULT 'groq/meta-llama/llama-4-scout-17b-16e-instruct',
  user_id         TEXT DEFAULT 'demo',
  error_message   TEXT,
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  updated_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_documents_user_id ON documents(user_id);
CREATE INDEX IF NOT EXISTS idx_documents_status ON documents(status);
CREATE INDEX IF NOT EXISTS idx_documents_created_at ON documents(created_at DESC);

-- ── Document Chunks ────────────────────────────────────────────
-- Stores text chunks for RAG retrieval.
CREATE TABLE IF NOT EXISTS document_chunks (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  document_id   UUID REFERENCES documents(id) ON DELETE CASCADE,
  chunk_index   INTEGER NOT NULL,
  content       TEXT NOT NULL,
  char_count    INTEGER DEFAULT 0,
  word_count    INTEGER DEFAULT 0,
  created_at    TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_chunks_document_id ON document_chunks(document_id);
CREATE INDEX IF NOT EXISTS idx_chunks_chunk_index ON document_chunks(document_id, chunk_index);

-- ── Document Analyses ──────────────────────────────────────────
-- Stores AI analysis results (executive AND analyst modes, stored separately).
CREATE TABLE IF NOT EXISTS document_analyses (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  doc_id        UUID REFERENCES documents(id) ON DELETE CASCADE,
  doc_name      TEXT NOT NULL,
  mode          TEXT NOT NULL,             -- executive | analyst
  analysis      JSONB NOT NULL,            -- Full DocumentAnalysis schema
  user_id       TEXT DEFAULT 'demo',
  created_at    TIMESTAMPTZ DEFAULT NOW(),

  -- Convenience columns extracted from analysis JSONB for fast queries
  sentiment     TEXT GENERATED ALWAYS AS (analysis->>'sentiment') STORED,
  confidence    INTEGER GENERATED ALWAYS AS ((analysis->>'confidence_score')::INTEGER) STORED,
  action_count  INTEGER GENERATED ALWAYS AS (jsonb_array_length(analysis->'action_items')) STORED,
  risk_count    INTEGER GENERATED ALWAYS AS (jsonb_array_length(analysis->'risks')) STORED
);

CREATE INDEX IF NOT EXISTS idx_analyses_doc_id ON document_analyses(doc_id);
CREATE INDEX IF NOT EXISTS idx_analyses_user_id ON document_analyses(user_id);
CREATE INDEX IF NOT EXISTS idx_analyses_mode ON document_analyses(mode);
CREATE INDEX IF NOT EXISTS idx_analyses_created_at ON document_analyses(created_at DESC);

-- ── Chat Messages ──────────────────────────────────────────────
-- Stores RAG chat history per document.
CREATE TABLE IF NOT EXISTS chat_messages (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  document_id   UUID REFERENCES documents(id) ON DELETE CASCADE,
  role          TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
  content       TEXT NOT NULL,
  user_id       TEXT DEFAULT 'demo',
  created_at    TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_chat_document_id ON chat_messages(document_id);
CREATE INDEX IF NOT EXISTS idx_chat_user_id ON chat_messages(user_id);
CREATE INDEX IF NOT EXISTS idx_chat_created_at ON chat_messages(created_at DESC);

-- ── Cost Tracking ──────────────────────────────────────────────
-- Tracks token usage and estimated cost per AI operation.
CREATE TABLE IF NOT EXISTS cost_tracking (
  id                    UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  operation             TEXT NOT NULL,     -- summarize | rag_chat | compare | version_diff
  doc_name              TEXT,
  mode                  TEXT,
  model                 TEXT,
  prompt_tokens         INTEGER DEFAULT 0,
  completion_tokens     INTEGER DEFAULT 0,
  total_tokens          INTEGER DEFAULT 0,
  estimated_cost_usd    NUMERIC(10, 6) DEFAULT 0,
  user_id               TEXT DEFAULT 'demo',
  created_at            TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cost_user_id ON cost_tracking(user_id);
CREATE INDEX IF NOT EXISTS idx_cost_operation ON cost_tracking(operation);
CREATE INDEX IF NOT EXISTS idx_cost_created_at ON cost_tracking(created_at DESC);

-- ── Legacy doc_analyses table ──────────────────────────────────
-- Keep for backward compatibility with existing AnalyzeDocsView.
CREATE TABLE IF NOT EXISTS doc_analyses (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id     TEXT DEFAULT 'demo',
  doc_name    TEXT NOT NULL,
  mode        TEXT DEFAULT 'executive',
  analysis    JSONB NOT NULL,
  created_at  TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_doc_analyses_user_id ON doc_analyses(user_id);
CREATE INDEX IF NOT EXISTS idx_doc_analyses_created_at ON doc_analyses(created_at DESC);

-- ── Storage Bucket Policy ──────────────────────────────────────
-- Run these in Supabase Dashboard > Storage > Policies
-- OR via SQL:

-- Create the documents bucket (if it doesn't exist)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'documents',
  'documents',
  false,                                          -- Private bucket
  26214400,                                       -- 25MB limit
  ARRAY['application/pdf', 'text/plain', 'text/markdown']
)
ON CONFLICT (id) DO NOTHING;

-- ── Row Level Security ─────────────────────────────────────────
ALTER TABLE documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE document_analyses ENABLE ROW LEVEL SECURITY;
ALTER TABLE document_chunks ENABLE ROW LEVEL SECURITY;
ALTER TABLE chat_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE cost_tracking ENABLE ROW LEVEL SECURITY;
ALTER TABLE doc_analyses ENABLE ROW LEVEL SECURITY;

-- Allow all operations for demo mode (user_id = 'demo')
-- In production, replace with: auth.uid()::text = user_id

CREATE POLICY "demo_access_documents" ON documents
  FOR ALL USING (user_id = 'demo' OR user_id = auth.uid()::text);

CREATE POLICY "demo_access_analyses" ON document_analyses
  FOR ALL USING (user_id = 'demo' OR user_id = auth.uid()::text);

CREATE POLICY "demo_access_chunks" ON document_chunks
  FOR ALL USING (true);  -- Chunks don't have user_id, access via document

CREATE POLICY "demo_access_chat" ON chat_messages
  FOR ALL USING (user_id = 'demo' OR user_id = auth.uid()::text);

CREATE POLICY "demo_access_cost" ON cost_tracking
  FOR ALL USING (user_id = 'demo' OR user_id = auth.uid()::text);

CREATE POLICY "demo_access_doc_analyses" ON doc_analyses
  FOR ALL USING (user_id = 'demo' OR user_id = auth.uid()::text);

-- ── Helper Views ───────────────────────────────────────────────

-- Cost summary by day
CREATE OR REPLACE VIEW cost_summary_daily AS
SELECT
  DATE(created_at) AS date,
  operation,
  COUNT(*) AS call_count,
  SUM(total_tokens) AS total_tokens,
  SUM(estimated_cost_usd) AS total_cost_usd,
  AVG(estimated_cost_usd) AS avg_cost_per_call
FROM cost_tracking
GROUP BY DATE(created_at), operation
ORDER BY date DESC;

-- Document analysis summary
CREATE OR REPLACE VIEW document_analysis_summary AS
SELECT
  d.id AS document_id,
  d.doc_name,
  d.status,
  d.created_at AS uploaded_at,
  exec_a.analysis AS executive_analysis,
  anal_a.analysis AS analyst_analysis,
  COUNT(DISTINCT dc.id) AS chunk_count,
  COUNT(DISTINCT cm.id) AS chat_message_count
FROM documents d
LEFT JOIN document_analyses exec_a ON exec_a.doc_id = d.id AND exec_a.mode = 'executive'
LEFT JOIN document_analyses anal_a ON anal_a.doc_id = d.id AND anal_a.mode = 'analyst'
LEFT JOIN document_chunks dc ON dc.document_id = d.id
LEFT JOIN chat_messages cm ON cm.document_id = d.id
GROUP BY d.id, d.doc_name, d.status, d.created_at, exec_a.analysis, anal_a.analysis;
