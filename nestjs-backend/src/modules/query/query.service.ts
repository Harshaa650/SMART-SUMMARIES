/**
 * Query Service — Business logic for Ask Anything
 * Features #11–#20: NL Query Handler, Contextual Retriever, Session Manager,
 * Access Controller, Rate Limiter, Response Cache, Query Analytics.
 */

import { Injectable, Logger } from '@nestjs/common';
import { FastApiClientService } from '../../integrations/fastapi.client';
import { SupabaseClientService } from '../../integrations/supabase.client';

// ── Feature #18: Data Caps per PRD §6.2.3 / §15.2 ──────────────────────────
const DATA_CAPS: Record<string, { maxCalls: number; maxEmails: number }> = {
  CALL: { maxCalls: 1, maxEmails: 0 },
  DEAL: { maxCalls: 60, maxEmails: 500 },
  ACCOUNT: { maxCalls: 100, maxEmails: 500 },
  CONTACT: { maxCalls: 20, maxEmails: 100 },
  CROSS_CALL: { maxCalls: 100, maxEmails: 0 },
};

// ── Feature #18: Rate Limits ────────────────────────────────────────────────
const RATE_LIMITS = {
  queriesPerMinute: 50,
  queriesPerDay: 500,
};

@Injectable()
export class QueryService {
  private readonly logger = new Logger(QueryService.name);

  // In-memory rate tracking (replaces Redis)
  private rateCounts: Map<string, { count: number; resetAt: number }> = new Map();

  // In-memory response cache (Feature #19)
  private responseCache: Map<string, { response: any; expiresAt: number }> = new Map();

  constructor(
    private readonly fastApi: FastApiClientService,
    private readonly supabase: SupabaseClientService,
  ) {}

  // ── Feature #11: NL Query Handler ──────────────────────────────────────────

  async askAnything(params: {
    question: string;
    contextType?: string;
    contextId?: string;
    sessionId?: string;
    chunks?: any[];
    crmData?: Record<string, any>;
    emailData?: any[];
    orgId?: string;
    userId?: string;
    apiKey?: string;
  }) {
    // Feature #18: Check rate limit
    const rateLimitCheck = this.checkRateLimit(params.userId || 'anonymous');
    if (!rateLimitCheck.allowed) {
      return {
        answer: `Rate limit exceeded. You can make ${RATE_LIMITS.queriesPerMinute} queries per minute. Please try again in ${rateLimitCheck.retryAfter} seconds.`,
        citations: [],
        follow_up_questions: [],
        session_id: params.sessionId || '',
        metadata: { error: 'RATE_LIMIT_EXCEEDED', retryAfter: rateLimitCheck.retryAfter },
      };
    }

    // Feature #19: Check response cache
    const cacheKey = this.buildCacheKey(params);
    const cached = this.getCachedResponse(cacheKey);
    if (cached) {
      this.logger.log('Cache hit for query');
      return { ...cached, metadata: { ...cached.metadata, cache_hit: true } };
    }

    // Feature #12: Apply data caps
    const caps = DATA_CAPS[params.contextType || 'DEAL'] || DATA_CAPS.DEAL;
    const chunks = (params.chunks || []).slice(0, caps.maxCalls * 5); // ~5 chunks per call
    const emails = (params.emailData || []).slice(0, caps.maxEmails);

    // Feature #11: Delegate to FastAPI
    const result = await this.fastApi.askAnything({
      question: params.question,
      context_type: params.contextType,
      context_id: params.contextId,
      session_id: params.sessionId,
      chunks,
      crm_data: params.crmData,
      email_data: emails,
      org_id: params.orgId,
      user_id: params.userId,
    }, params.apiKey);

    // Feature #19: Cache response
    this.cacheResponse(cacheKey, result);

    // Feature #20: Log analytics
    this.logQueryAnalytics(params, result);

    return result;
  }

  // ── Feature #16: Session Management ────────────────────────────────────────

  async getSessions(userId?: string) {
    return this.fastApi.getQuerySessions(userId);
  }

  // ── PRD §5.4: Escalation to Deep Researcher ────────────────────────────────

  async escalateToResearch(params: {
    sessionId: string;
    question?: string;
    contextType?: string;
    contextId?: string;
    scope?: string;
    periodDays?: number;
  }) {
    return this.fastApi.escalateToResearch({
      session_id: params.sessionId,
      question: params.question,
      context_type: params.contextType,
      context_id: params.contextId,
      scope: params.scope,
      period_days: params.periodDays,
    });
  }

  // ── Feature #18: Rate Limiter ──────────────────────────────────────────────

  private checkRateLimit(userId: string): { allowed: boolean; retryAfter?: number } {
    const key = `rate:${userId}`;
    const now = Date.now();
    const entry = this.rateCounts.get(key);

    if (!entry || entry.resetAt < now) {
      this.rateCounts.set(key, { count: 1, resetAt: now + 60000 });
      return { allowed: true };
    }

    if (entry.count >= RATE_LIMITS.queriesPerMinute) {
      const retryAfter = Math.ceil((entry.resetAt - now) / 1000);
      return { allowed: false, retryAfter };
    }

    entry.count++;
    return { allowed: true };
  }

  // ── Feature #19: Response Cache ────────────────────────────────────────────

  private buildCacheKey(params: any): string {
    const parts = [
      params.question?.toLowerCase()?.trim(),
      params.contextType,
      params.contextId,
    ].filter(Boolean);
    return parts.join('::');
  }

  private getCachedResponse(key: string): any | null {
    const entry = this.responseCache.get(key);
    if (!entry) return null;
    if (entry.expiresAt < Date.now()) {
      this.responseCache.delete(key);
      return null;
    }
    return entry.response;
  }

  private cacheResponse(key: string, response: any, ttlMs: number = 900000) {
    // 15 min TTL
    this.responseCache.set(key, {
      response,
      expiresAt: Date.now() + ttlMs,
    });

    // Cleanup old entries
    if (this.responseCache.size > 1000) {
      const now = Date.now();
      for (const [k, v] of this.responseCache) {
        if (v.expiresAt < now) this.responseCache.delete(k);
      }
    }
  }

  // ── Feature #20: Query Analytics ──────────────────────────────────────────

  private async logQueryAnalytics(params: any, result: any) {
    try {
      const client = this.supabase.getClient();
      if (!client) return;
      await client.from('query_analytics').insert({
        org_id: params.orgId,
        user_id: params.userId,
        query_type: 'ASK_ANYTHING',
        context_type: params.contextType,
        context_id: params.contextId,
        query_text: params.question?.substring(0, 500),
        model_used: result?.metadata?.model_used,
        tokens_prompt: result?.metadata?.tokens?.prompt || 0,
        tokens_completion: result?.metadata?.tokens?.completion || 0,
        latency_ms: result?.metadata?.latency_ms || 0,
        grounding_pass_rate: result?.metadata?.grounding_rate || 0,
        cache_hit: result?.metadata?.cache_hit || false,
        status: result?.metadata?.error ? 'FAILED' : 'SUCCESS',
      });
    } catch {
      // Non-blocking analytics
    }
  }
}
