/**
 * Research Service — Deep Researcher Orchestration
 * Covers Features #21–#30: Multi-Step Reasoning, Pattern Detection,
 * Segment Comparison, Web Data Integration, Report Persistence, Data Joiner.
 */

import { Injectable, Logger } from '@nestjs/common';
import { FastApiClientService } from '../../integrations/fastapi.client';
import { SupabaseClientService } from '../../integrations/supabase.client';

@Injectable()
export class ResearchService {
  private readonly logger = new Logger(ResearchService.name);

  constructor(
    private readonly fastapi: FastApiClientService,
    private readonly supabase: SupabaseClientService,
  ) {}

  // ── Feature #27: Submit Research Job ───────────────────────────────────────

  async submitResearch(payload: {
    query: string;
    contextType?: string;
    contextId?: string;
    scope?: string;
    periodDays?: number;
    chunks?: any[];
    crmData?: Record<string, any>;
    emailData?: any[];
    segments?: any[];
    orgId?: string;
    userId?: string;
    model?: string;
    apiKey?: string;
  }) {
    this.logger.log(`Submitting deep research query: ${payload.query}`);

    // Feature #29: Cross-Object Data Joiner
    // Join chunks, emails, and CRM data if not explicitly provided
    const aggregatedPayload = await this.aggregateContextData(payload);

    // Delegate execution to FastAPI
    const result = await this.fastapi.submitResearch({
      query: aggregatedPayload.query,
      context_type: aggregatedPayload.contextType,
      context_id: aggregatedPayload.contextId,
      scope: aggregatedPayload.scope,
      period_days: aggregatedPayload.periodDays,
      chunks: aggregatedPayload.chunks,
      crm_data: aggregatedPayload.crmData,
      email_data: aggregatedPayload.emailData,
      segments: aggregatedPayload.segments,
      org_id: aggregatedPayload.orgId,
      user_id: aggregatedPayload.userId,
      model: aggregatedPayload.model,
    }, payload.apiKey);

    // Feature #27: Persist Job to Supabase
    try {
      const client = this.supabase.getClient();
      if (client) {
        await client.from('research_jobs').insert({
          id: result.job_id,
          org_id: payload.orgId,
          user_id: payload.userId,
          query: payload.query,
          context_type: payload.contextType,
          context_id: payload.contextId,
          scope: payload.scope,
          period_days: payload.periodDays || 30,
          status: 'QUEUED',
        });
      }
    } catch (err) {
      this.logger.warn('Research job persistence failed (non-blocking):', err);
    }

    return result;
  }

  // ── Feature #27: Get Status ────────────────────────────────────────────────

  async getStatus(jobId: string) {
    const status = await this.fastapi.getResearchStatus(jobId);

    // Update job status in Supabase if status changed
    try {
      const client = this.supabase.getClient();
      if (client) {
        await client
          .from('research_jobs')
          .update({
            status: status.status,
            progress_pct: status.progress_pct,
            steps: status.steps,
            updated_at: new Date().toISOString(),
          })
          .eq('id', jobId);
      }
    } catch {}

    return status;
  }

  // ── Feature #28: Get Report ────────────────────────────────────────────────

  async getReport(jobId: string) {
    const report = await this.fastapi.getResearchReport(jobId);

    // Feature #28: Persist report to Supabase
    try {
      const client = this.supabase.getClient();
      if (client && report.status === 'COMPLETED') {
        const { data: existing } = await client
          .from('research_reports')
          .select('id')
          .eq('job_id', jobId)
          .maybeSingle();

        if (!existing) {
          await client.from('research_reports').insert({
            id: report.report_id || undefined,
            job_id: jobId,
            query: report.query,
            sections: report.sections,
            status: 'COMPLETED',
          });
        }
      }
    } catch {}

    return report;
  }

  // ── Cancel Research Job ───────────────────────────────────────────────────

  async cancelResearch(jobId: string) {
    const cancelResult = await this.fastapi.cancelResearch(jobId);

    try {
      const client = this.supabase.getClient();
      if (client) {
        await client
          .from('research_jobs')
          .update({ status: 'CANCELLED', updated_at: new Date().toISOString() })
          .eq('id', jobId);
      }
    } catch {}

    return cancelResult;
  }

  // ── History ───────────────────────────────────────────────────────────────

  async getHistory(userId?: string, limit?: number) {
    return this.fastapi.getResearchHistory(userId, limit);
  }

  // ── Feature #29: Cross-Object Data Joiner ──────────────────────────────────

  private async aggregateContextData(payload: any) {
    const result = { ...payload };

    // If chunks/crmData/emailData are empty and contextType is provided,
    // we would load from Supabase database tables here.
    // For MVP, we default to the payload values passed from frontend.
    if (!result.chunks) result.chunks = [];
    if (!result.crmData) result.crmData = {};
    if (!result.emailData) result.emailData = [];

    return result;
  }
}
