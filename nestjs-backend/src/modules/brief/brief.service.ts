/**
 * Brief Service — Business logic for AI Smart Summaries
 * Orchestrates Features #1–#10 via FastAPI delegation + Supabase persistence.
 */

import { Injectable, Logger } from '@nestjs/common';
import { FastApiClientService } from '../../integrations/fastapi.client';
import { SupabaseClientService } from '../../integrations/supabase.client';
import { v4 as uuidv4 } from 'uuid';

@Injectable()
export class BriefService {
  private readonly logger = new Logger(BriefService.name);

  constructor(
    private readonly fastApi: FastApiClientService,
    private readonly supabase: SupabaseClientService,
  ) {}

  // ── Feature #1: Brief Generation Engine ────────────────────────────────────

  async generateBrief(params: {
    contextType: string;
    contextId?: string;
    templateId?: string;
    scope?: string;
    periodDays?: number;
    chunks?: any[];
    crmData?: Record<string, any>;
    emailData?: any[];
    orgId?: string;
    userId?: string;
    parentBriefId?: string;
    apiKey?: string;
  }) {
    this.logger.log(`Generating ${params.contextType} brief for context ${params.contextId}`);

    // Step 1: Resolve template sections
    let templateSections: any[] = [];
    if (params.templateId) {
      try {
        const template = await this.fastApi.getTemplate(params.templateId);
        templateSections = template?.sections || [];
      } catch {
        this.logger.warn(`Template ${params.templateId} not found, using defaults`);
      }
    }

    // Step 2: Call FastAPI for AI generation
    const result = await this.fastApi.generateBrief({
      context_type: params.contextType,
      context_id: params.contextId,
      template_id: params.templateId,
      scope: params.scope || 'THIS_CALL',
      period_days: params.periodDays || 30,
      chunks: params.chunks || [],
      crm_data: params.crmData || {},
      email_data: params.emailData || [],
      template_sections: templateSections,
      org_id: params.orgId,
      user_id: params.userId,
      parent_brief_id: params.parentBriefId,
    }, params.apiKey);

    // Step 3: Persist to Supabase (if client available)
    try {
      const client = this.supabase.getClient();
      if (client) {
        await client.from('briefs').insert({
          id: result.brief_id,
          org_id: params.orgId,
          generated_by_user_id: params.userId,
          template_id: params.templateId,
          context_type: params.contextType,
          context_id: params.contextId,
          scope: params.scope || 'THIS_CALL',
          period_days: params.periodDays || 30,
          status: 'COMPLETED',
          content: result,
          parent_brief_id: params.parentBriefId || null,
        });
      }
    } catch (err) {
      this.logger.warn('Brief persistence failed (non-blocking):', err);
    }

    return result;
  }

  // ── Feature #2: Template Management ────────────────────────────────────────

  async listTemplates(contextType?: string) {
    return this.fastApi.listTemplates(contextType);
  }

  async getTemplate(templateId: string) {
    return this.fastApi.getTemplate(templateId);
  }

  async createTemplate(payload: any) {
    return this.fastApi.createTemplate(payload);
  }

  async updateTemplate(templateId: string, payload: any) {
    return this.fastApi.updateTemplate(templateId, payload);
  }

  async deleteTemplate(templateId: string) {
    return this.fastApi.deleteTemplate(templateId);
  }

  // ── Feature #4: Scope & Period Resolver ─────────────────────────────────────

  resolveScope(contextType: string, contextId: string, periodDays: number) {
    const scopeMap: Record<string, string> = {
      CALL: 'THIS_CALL',
      DEAL: 'THIS_DEAL',
      ACCOUNT: 'ENTIRE_ACCOUNT',
      CONTACT: 'THIS_CONTACT',
    };

    return {
      scope: scopeMap[contextType] || 'THIS_CALL',
      periodDays,
      contextType,
      contextId,
    };
  }

  // ── Feature #7: Brief Persistence & History ────────────────────────────────

  async getLatestBrief(contextType: string, contextId: string) {
    return this.fastApi.getLatestBrief(contextType, contextId);
  }

  async getBriefHistory(contextType: string, contextId: string) {
    try {
      const client = this.supabase.getClient();
      if (!client) return [];
      const { data } = await client
        .from('briefs')
        .select('id, context_type, context_id, template_id, scope, status, created_at')
        .eq('context_type', contextType)
        .eq('context_id', contextId)
        .eq('is_deleted', false)
        .order('created_at', { ascending: false })
        .limit(20);
      return data || [];
    } catch {
      return [];
    }
  }

  // ── Feature #8: CRM Push Integration (stub) ────────────────────────────────

  async pushToCRM(briefId: string, crmType: string = 'hubspot') {
    this.logger.log(`CRM push requested for brief ${briefId} to ${crmType}`);
    // Stub: In production, this would call the CRM API
    return {
      pushed: false,
      briefId,
      crmType,
      message: 'CRM push is a post-MVP feature. The brief has been saved locally.',
    };
  }

  // ── Feature #9: Share & Permission ─────────────────────────────────────────

  async shareBrief(briefId: string, expiresInHours: number = 72) {
    const shareToken = uuidv4();
    const expiresAt = new Date(Date.now() + expiresInHours * 60 * 60 * 1000);

    try {
      const client = this.supabase.getClient();
      if (client) {
        await client
          .from('briefs')
          .update({ share_token: shareToken, share_expires_at: expiresAt.toISOString() })
          .eq('id', briefId);
      }
    } catch (err) {
      this.logger.warn('Share token persistence failed:', err);
    }

    return {
      shareToken,
      shareUrl: `/shared/brief/${shareToken}`,
      expiresAt: expiresAt.toISOString(),
    };
  }

  // ── Feature #10: Feedback & Flags ──────────────────────────────────────────

  async submitFeedback(payload: {
    briefId?: string;
    reportId?: string;
    bulletId?: string;
    feedbackType: string;
    templateId?: string;
    sectionId?: string;
    note?: string;
    orgId?: string;
    userId?: string;
  }) {
    return this.fastApi.submitFeedback({
      brief_id: payload.briefId,
      report_id: payload.reportId,
      bullet_id: payload.bulletId,
      feedback_type: payload.feedbackType,
      template_id: payload.templateId,
      section_id: payload.sectionId,
      note: payload.note,
      org_id: payload.orgId,
      user_id: payload.userId,
    });
  }

  async getFeedbackDashboard(orgId?: string, templateId?: string) {
    return this.fastApi.getFeedbackDashboard(orgId, templateId);
  }
}
