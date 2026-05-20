-- ═══════════════════════════════════════════════════════════════
-- SalesIQ v2.1 — Live Call Analysis Schema
-- Run this in your Supabase SQL Editor AFTER the existing schema.
-- Tables: live_call_sessions, live_call_summaries
-- ═══════════════════════════════════════════════════════════════

-- ── Live Call Sessions ─────────────────────────────────────────
-- Tracks each live call analysis session.
CREATE TABLE IF NOT EXISTS live_call_sessions (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  session_name    TEXT DEFAULT 'Live Call',
  sales_rep_name  TEXT DEFAULT 'Sales Rep',
  client_name     TEXT DEFAULT 'Client',
  deal_id         TEXT,
  deal_company    TEXT,
  status          TEXT DEFAULT 'active',  -- active | completed
  started_at      TIMESTAMPTZ DEFAULT NOW(),
  ended_at        TIMESTAMPTZ,
  final_summary   TEXT,
  total_segments  INTEGER DEFAULT 0,
  user_id         TEXT DEFAULT 'demo',
  created_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_live_sessions_user_id ON live_call_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_live_sessions_status ON live_call_sessions(status);
CREATE INDEX IF NOT EXISTS idx_live_sessions_created_at ON live_call_sessions(created_at DESC);

-- ── Live Call Summaries (chunk summaries every 15-30s) ────────
-- Stores rolling summaries so the model never forgets earlier conversation.
CREATE TABLE IF NOT EXISTS live_call_summaries (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  session_id      UUID REFERENCES live_call_sessions(id) ON DELETE CASCADE,
  chunk_index     INTEGER NOT NULL,                      -- Sequential chunk number
  time_start      TEXT NOT NULL,                          -- Timestamp label (e.g. "0:00")
  time_end        TEXT NOT NULL,                          -- Timestamp label (e.g. "0:15")
  summary_text    TEXT NOT NULL,                          -- Short summary of this chunk
  key_topics      TEXT[] DEFAULT '{}',                    -- Topics discussed in this chunk
  sentiment       TEXT DEFAULT 'neutral',                 -- positive | neutral | negative
  competitors_mentioned TEXT[] DEFAULT '{}',              -- Competitors mentioned
  raw_transcript  TEXT,                                   -- The raw transcript for this chunk
  user_id         TEXT DEFAULT 'demo',
  created_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_live_summaries_session_id ON live_call_summaries(session_id);
CREATE INDEX IF NOT EXISTS idx_live_summaries_chunk_index ON live_call_summaries(session_id, chunk_index);
CREATE INDEX IF NOT EXISTS idx_live_summaries_created_at ON live_call_summaries(created_at DESC);

-- ── Row Level Security ─────────────────────────────────────────
ALTER TABLE live_call_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE live_call_summaries ENABLE ROW LEVEL SECURITY;

CREATE POLICY "demo_access_live_sessions" ON live_call_sessions
  FOR ALL USING (user_id = 'demo' OR user_id = auth.uid()::text);

CREATE POLICY "demo_access_live_summaries" ON live_call_summaries
  FOR ALL USING (user_id = 'demo' OR user_id = auth.uid()::text);
