-- ============================================================================
-- Smart Summaries GenAI — Supabase Schema
-- All 30 core backend features database tables
-- Based on SDD §10 Database Design
-- ============================================================================

-- ── Brief Templates ─────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS brief_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID,
  name VARCHAR(100) NOT NULL,
  type VARCHAR(20) NOT NULL DEFAULT 'CUSTOM',
  context_types TEXT[] NOT NULL DEFAULT '{}',
  is_enabled BOOLEAN DEFAULT TRUE,
  default_period_days INTEGER NOT NULL DEFAULT 30,
  default_scope VARCHAR(50) NOT NULL DEFAULT 'THIS_CALL',
  current_version INTEGER NOT NULL DEFAULT 1,
  created_by UUID,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  is_deleted BOOLEAN DEFAULT FALSE
);

CREATE INDEX IF NOT EXISTS idx_brief_templates_org ON brief_templates(org_id, is_enabled) WHERE is_deleted = FALSE;

-- ── Template Sections ───────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS template_sections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  template_id UUID NOT NULL REFERENCES brief_templates(id) ON DELETE CASCADE,
  name VARCHAR(100) NOT NULL,
  ai_question TEXT NOT NULL,
  instructions TEXT,
  data_sources TEXT[] NOT NULL DEFAULT '{}',
  sort_order INTEGER NOT NULL DEFAULT 0,
  default_behavior VARCHAR(20) NOT NULL DEFAULT 'OPTIONAL',
  is_removable BOOLEAN DEFAULT TRUE,
  is_deleted BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_template_sections_tmpl ON template_sections(template_id) WHERE is_deleted = FALSE;

-- ── Brief Template Versions (immutable snapshots) ───────────────────────────

CREATE TABLE IF NOT EXISTS brief_template_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  template_id UUID NOT NULL REFERENCES brief_templates(id) ON DELETE CASCADE,
  version INTEGER NOT NULL,
  snapshot JSONB NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(template_id, version)
);

-- ── Section Permissions (simplified — no persona scoping) ───────────────────

CREATE TABLE IF NOT EXISTS section_permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  section_id UUID NOT NULL REFERENCES template_sections(id) ON DELETE CASCADE,
  template_id UUID NOT NULL,
  org_id UUID,
  role VARCHAR(50) NOT NULL DEFAULT 'ALL',
  visibility VARCHAR(20) NOT NULL DEFAULT 'VISIBLE',
  behavior VARCHAR(20) NOT NULL DEFAULT 'OPTIONAL',
  allowed_data_sources TEXT[] DEFAULT '{}',
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_section_perms_section ON section_permissions(section_id, role);

-- ── Briefs ──────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS briefs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID,
  generated_by_user_id UUID,
  template_id UUID REFERENCES brief_templates(id),
  template_version INTEGER NOT NULL DEFAULT 1,
  context_type VARCHAR(20) NOT NULL,
  context_id UUID,
  scope VARCHAR(50) NOT NULL,
  period_days INTEGER NOT NULL DEFAULT 30,
  status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
  content JSONB,
  share_token VARCHAR(255),
  share_expires_at TIMESTAMPTZ,
  version INTEGER NOT NULL DEFAULT 1,
  parent_brief_id UUID REFERENCES briefs(id),
  is_deleted BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_briefs_context ON briefs(org_id, context_type, context_id, created_at DESC) WHERE is_deleted = FALSE;
CREATE INDEX IF NOT EXISTS idx_briefs_share ON briefs(share_token) WHERE share_token IS NOT NULL;

-- ── Citations ───────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS citations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID,
  brief_id UUID REFERENCES briefs(id) ON DELETE CASCADE,
  report_id UUID,
  bullet_id VARCHAR(100) NOT NULL,
  source_type VARCHAR(20) NOT NULL,
  source_id VARCHAR(255),
  source_ref JSONB NOT NULL DEFAULT '{}',
  display_label VARCHAR(255) NOT NULL,
  source_url TEXT,
  context_snippet TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_citations_brief ON citations(brief_id, bullet_id);
CREATE INDEX IF NOT EXISTS idx_citations_report ON citations(report_id, bullet_id);

-- ── Feedback ────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS feedback (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID,
  user_id UUID,
  brief_id UUID REFERENCES briefs(id) ON DELETE SET NULL,
  report_id UUID,
  bullet_id VARCHAR(100),
  feedback_type VARCHAR(30) NOT NULL,
  template_id UUID,
  section_id UUID,
  note TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_feedback_org ON feedback(org_id, template_id, created_at DESC);

-- ── Research Jobs ───────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS research_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID,
  user_id UUID,
  query TEXT NOT NULL,
  context_type VARCHAR(20),
  context_id UUID,
  scope VARCHAR(50),
  period_days INTEGER DEFAULT 30,
  status VARCHAR(20) NOT NULL DEFAULT 'QUEUED',
  progress_pct INTEGER DEFAULT 0,
  steps JSONB DEFAULT '[]',
  error_message TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_research_jobs_org ON research_jobs(org_id, user_id, created_at DESC);

-- ── Research Reports ────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS research_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID,
  job_id UUID REFERENCES research_jobs(id) ON DELETE CASCADE,
  generated_by_user_id UUID,
  query TEXT NOT NULL,
  scope VARCHAR(50),
  period_days INTEGER,
  status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
  sections JSONB,
  version INTEGER DEFAULT 1,
  is_current BOOLEAN DEFAULT TRUE,
  share_token VARCHAR(255),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_research_reports_job ON research_reports(job_id);

-- ── Query Sessions ──────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS query_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID,
  user_id UUID,
  context_type VARCHAR(20),
  context_id UUID,
  messages JSONB DEFAULT '[]',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  last_active_at TIMESTAMPTZ DEFAULT NOW(),
  expires_at TIMESTAMPTZ DEFAULT (NOW() + INTERVAL '30 minutes')
);

CREATE INDEX IF NOT EXISTS idx_query_sessions_user ON query_sessions(org_id, user_id, context_type, context_id);

-- ── Query Analytics ─────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS query_analytics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID,
  user_id UUID,
  query_type VARCHAR(30) NOT NULL,
  context_type VARCHAR(20),
  context_id UUID,
  query_text TEXT,
  prompt_hash VARCHAR(64),
  model_used VARCHAR(100),
  tokens_prompt INTEGER DEFAULT 0,
  tokens_completion INTEGER DEFAULT 0,
  latency_ms INTEGER DEFAULT 0,
  retrieved_chunk_count INTEGER DEFAULT 0,
  grounding_pass_rate NUMERIC(4,3) DEFAULT 1.000,
  cache_hit BOOLEAN DEFAULT FALSE,
  status VARCHAR(20) DEFAULT 'SUCCESS',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_query_analytics_org ON query_analytics(org_id, query_type, created_at DESC);

-- ── Permission Policies ─────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS permission_policies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID,
  feature VARCHAR(50) NOT NULL,
  is_enabled BOOLEAN DEFAULT TRUE,
  config JSONB DEFAULT '{}',
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ── Embedding Chunks ────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS embedding_chunks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID,
  source_type VARCHAR(20) NOT NULL,
  source_id UUID,
  chunk_index INTEGER NOT NULL DEFAULT 0,
  chunk_text TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}',
  embedding_status VARCHAR(20) DEFAULT 'PENDING',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  is_deleted BOOLEAN DEFAULT FALSE
);

CREATE INDEX IF NOT EXISTS idx_embedding_chunks_scope ON embedding_chunks(org_id, source_type, source_id);

-- ── Rate Limit Tracking ─────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS rate_limits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID,
  org_id UUID,
  limit_type VARCHAR(50) NOT NULL,
  window_key VARCHAR(50) NOT NULL,
  count INTEGER DEFAULT 0,
  max_allowed INTEGER DEFAULT 50,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  expires_at TIMESTAMPTZ DEFAULT (NOW() + INTERVAL '1 day')
);

CREATE INDEX IF NOT EXISTS idx_rate_limits_user ON rate_limits(user_id, limit_type, window_key);

-- ── Response Cache ──────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS response_cache (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID,
  context_type VARCHAR(20),
  context_id UUID,
  query_hash VARCHAR(64) NOT NULL,
  response JSONB NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  expires_at TIMESTAMPTZ DEFAULT (NOW() + INTERVAL '15 minutes')
);

CREATE INDEX IF NOT EXISTS idx_response_cache_lookup ON response_cache(org_id, context_type, context_id, query_hash);


-- ============================================================================
-- SEED DATA: 6 Default Templates (PRD §15.1)
-- ============================================================================

-- Template 1: Call Highlights
INSERT INTO brief_templates (id, name, type, context_types, default_period_days, default_scope)
VALUES ('11111111-0001-0001-0001-000000000001', 'Call Highlights', 'DEFAULT', '{CALL}', 30, 'THIS_CALL');

INSERT INTO template_sections (template_id, name, ai_question, instructions, data_sources, sort_order, default_behavior) VALUES
('11111111-0001-0001-0001-000000000001', 'Key Themes', 'What were the main themes and topics discussed in this call?', 'Identify the 3-5 most important themes. Each theme should be a concise statement with supporting evidence.', '{CALLS}', 1, 'MANDATORY'),
('11111111-0001-0001-0001-000000000001', 'Objections Raised', 'What objections or concerns did the customer raise during this call?', 'List each objection with the context in which it was raised. Include how the rep responded if available.', '{CALLS}', 2, 'MANDATORY'),
('11111111-0001-0001-0001-000000000001', 'Next Steps', 'What action items and next steps were agreed upon?', 'List concrete commitments with owners and timelines where mentioned.', '{CALLS}', 3, 'MANDATORY'),
('11111111-0001-0001-0001-000000000001', 'Sentiment Analysis', 'What was the overall sentiment and tone of this call?', 'Assess customer sentiment (positive/neutral/negative) with specific indicators from the conversation.', '{CALLS}', 4, 'OPTIONAL'),
('11111111-0001-0001-0001-000000000001', 'Follow-up Commitments', 'What follow-up commitments were made by either party?', 'List any promises, deadlines, or deliverables that require tracking.', '{CALLS}', 5, 'OPTIONAL');

-- Template 2: Discovery Call Summary
INSERT INTO brief_templates (id, name, type, context_types, default_period_days, default_scope)
VALUES ('11111111-0001-0001-0001-000000000002', 'Discovery Call Summary', 'DEFAULT', '{CALL}', 30, 'THIS_CALL');

INSERT INTO template_sections (template_id, name, ai_question, instructions, data_sources, sort_order, default_behavior) VALUES
('11111111-0001-0001-0001-000000000002', 'Customer Needs', 'What business needs and pain points did the customer express?', 'Focus on explicit statements of need, pain, or desired outcomes.', '{CALLS}', 1, 'MANDATORY'),
('11111111-0001-0001-0001-000000000002', 'Decision Process', 'What was revealed about the customer decision-making process?', 'Include stakeholders, timeline, budget authority, and approval steps mentioned.', '{CALLS}', 2, 'MANDATORY'),
('11111111-0001-0001-0001-000000000002', 'Budget Signals', 'Were there any budget or pricing signals discussed?', 'Note any mentions of budget range, pricing sensitivity, or procurement constraints.', '{CALLS}', 3, 'MANDATORY'),
('11111111-0001-0001-0001-000000000002', 'Competition', 'Were any competitors or alternatives mentioned?', 'List competitors discussed and the context of the mention.', '{CALLS}', 4, 'OPTIONAL'),
('11111111-0001-0001-0001-000000000002', 'Timeline', 'What timeline or urgency signals were expressed?', 'Note any deadlines, events, or urgency drivers mentioned.', '{CALLS}', 5, 'OPTIONAL');

-- Template 3: Deal Status
INSERT INTO brief_templates (id, name, type, context_types, default_period_days, default_scope)
VALUES ('11111111-0001-0001-0001-000000000003', 'Deal Status', 'DEFAULT', '{DEAL}', 30, 'THIS_DEAL');

INSERT INTO template_sections (template_id, name, ai_question, instructions, data_sources, sort_order, default_behavior) VALUES
('11111111-0001-0001-0001-000000000003', 'Deal Health Overview', 'What is the current health and status of this deal?', 'Summarize the overall deal trajectory based on recent interactions, CRM data, and communication patterns.', '{CALLS,EMAILS,CRM}', 1, 'MANDATORY'),
('11111111-0001-0001-0001-000000000003', 'Recent Activity', 'What key activities have occurred in the recent period?', 'List the most significant calls, emails, and CRM updates in chronological order.', '{CALLS,EMAILS,CRM}', 2, 'MANDATORY'),
('11111111-0001-0001-0001-000000000003', 'Risks & Blockers', 'What risks or blockers exist for this deal?', 'Identify any concerns, stalled progress, competitor threats, or stakeholder issues.', '{CALLS,EMAILS}', 3, 'MANDATORY'),
('11111111-0001-0001-0001-000000000003', 'Champion & Stakeholders', 'Who are the key stakeholders and is there an identified champion?', 'Map the decision-making landscape based on interactions and mentions.', '{CALLS,EMAILS,CRM}', 4, 'OPTIONAL'),
('11111111-0001-0001-0001-000000000003', 'Recommended Actions', 'What actions should the rep take to advance this deal?', 'Provide specific, evidence-based recommendations.', '{CALLS,EMAILS,CRM}', 5, 'OPTIONAL');

-- Template 4: Account Health
INSERT INTO brief_templates (id, name, type, context_types, default_period_days, default_scope)
VALUES ('11111111-0001-0001-0001-000000000004', 'Account Health', 'DEFAULT', '{ACCOUNT}', 90, 'ENTIRE_ACCOUNT');

INSERT INTO template_sections (template_id, name, ai_question, instructions, data_sources, sort_order, default_behavior) VALUES
('11111111-0001-0001-0001-000000000004', 'Relationship Summary', 'What is the overall state of the relationship with this account?', 'Synthesize engagement patterns, sentiment trends, and relationship depth across all deals.', '{CALLS,EMAILS,CRM}', 1, 'MANDATORY'),
('11111111-0001-0001-0001-000000000004', 'Open Deals Overview', 'What deals are currently active for this account?', 'List all active opportunities with stage, value, and recent activity.', '{CRM}', 2, 'MANDATORY'),
('11111111-0001-0001-0001-000000000004', 'Cross-Deal Themes', 'What recurring themes emerge across all interactions with this account?', 'Identify patterns in objections, needs, or interests that span multiple deals.', '{CALLS,EMAILS}', 3, 'MANDATORY'),
('11111111-0001-0001-0001-000000000004', 'Risk Assessment', 'What account-level risks should be monitored?', 'Assess churn risk, competitive threats, relationship gaps, and engagement decline.', '{CALLS,EMAILS,CRM}', 4, 'MANDATORY'),
('11111111-0001-0001-0001-000000000004', 'Opportunities', 'What expansion or upsell opportunities exist?', 'Identify signals of growth potential based on conversations and account data.', '{CALLS,EMAILS,CRM}', 5, 'OPTIONAL');

-- Template 5: Meeting Prep
INSERT INTO brief_templates (id, name, type, context_types, default_period_days, default_scope)
VALUES ('11111111-0001-0001-0001-000000000005', 'Meeting Prep', 'DEFAULT', '{DEAL,ACCOUNT}', 14, 'THIS_DEAL');

INSERT INTO template_sections (template_id, name, ai_question, instructions, data_sources, sort_order, default_behavior) VALUES
('11111111-0001-0001-0001-000000000005', 'Context Recap', 'What context should the rep know before this meeting?', 'Provide the essential background from recent calls, emails, and CRM updates.', '{CALLS,EMAILS,CRM}', 1, 'MANDATORY'),
('11111111-0001-0001-0001-000000000005', 'Recent Changes', 'What has changed since the last interaction?', 'Highlight CRM stage changes, new emails, or recent call outcomes.', '{CALLS,EMAILS,CRM}', 2, 'MANDATORY'),
('11111111-0001-0001-0001-000000000005', 'Open Items', 'What open items or unanswered questions exist?', 'List any pending action items, follow-ups, or unresolved concerns.', '{CALLS,EMAILS}', 3, 'MANDATORY'),
('11111111-0001-0001-0001-000000000005', 'Talking Points', 'What should the rep discuss in the upcoming meeting?', 'Suggest talking points based on deal stage, recent activity, and known customer priorities.', '{CALLS,EMAILS,CRM}', 4, 'MANDATORY');

-- Template 6: Account Handoff
INSERT INTO brief_templates (id, name, type, context_types, default_period_days, default_scope)
VALUES ('11111111-0001-0001-0001-000000000006', 'Account Handoff', 'DEFAULT', '{ACCOUNT}', 90, 'ENTIRE_ACCOUNT');

INSERT INTO template_sections (template_id, name, ai_question, instructions, data_sources, sort_order, default_behavior) VALUES
('11111111-0001-0001-0001-000000000006', 'Account History', 'What is the complete history of engagement with this account?', 'Provide a chronological overview of major interactions, deals, and milestones.', '{CALLS,EMAILS,CRM}', 1, 'MANDATORY'),
('11111111-0001-0001-0001-000000000006', 'Key Contacts', 'Who are the key contacts and what are their roles and preferences?', 'Map important stakeholders with their communication style and priorities.', '{CALLS,EMAILS,CRM}', 2, 'MANDATORY'),
('11111111-0001-0001-0001-000000000006', 'Active & Past Deals', 'What is the current deal status and what deals have closed?', 'Summarize all opportunities, their outcomes, and current pipeline state.', '{CRM}', 3, 'MANDATORY'),
('11111111-0001-0001-0001-000000000006', 'Known Risks', 'What risks or sensitive topics should the new owner be aware of?', 'Flag any relationship issues, unresolved complaints, or competitive threats.', '{CALLS,EMAILS}', 4, 'MANDATORY'),
('11111111-0001-0001-0001-000000000006', 'Handoff Recommendations', 'What should the new account owner prioritize?', 'Provide actionable recommendations for the first 30 days of account ownership.', '{CALLS,EMAILS,CRM}', 5, 'MANDATORY');
