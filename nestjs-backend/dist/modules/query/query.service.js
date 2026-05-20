"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var QueryService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.QueryService = void 0;
const common_1 = require("@nestjs/common");
const fastapi_client_1 = require("../../integrations/fastapi.client");
const supabase_client_1 = require("../../integrations/supabase.client");
const DATA_CAPS = {
    CALL: { maxCalls: 1, maxEmails: 0 },
    DEAL: { maxCalls: 60, maxEmails: 500 },
    ACCOUNT: { maxCalls: 100, maxEmails: 500 },
    CONTACT: { maxCalls: 20, maxEmails: 100 },
    CROSS_CALL: { maxCalls: 100, maxEmails: 0 },
};
const RATE_LIMITS = {
    queriesPerMinute: 50,
    queriesPerDay: 500,
};
let QueryService = QueryService_1 = class QueryService {
    constructor(fastApi, supabase) {
        this.fastApi = fastApi;
        this.supabase = supabase;
        this.logger = new common_1.Logger(QueryService_1.name);
        this.rateCounts = new Map();
        this.responseCache = new Map();
    }
    async askAnything(params) {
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
        const cacheKey = this.buildCacheKey(params);
        const cached = this.getCachedResponse(cacheKey);
        if (cached) {
            this.logger.log('Cache hit for query');
            return { ...cached, metadata: { ...cached.metadata, cache_hit: true } };
        }
        const caps = DATA_CAPS[params.contextType || 'DEAL'] || DATA_CAPS.DEAL;
        const chunks = (params.chunks || []).slice(0, caps.maxCalls * 5);
        const emails = (params.emailData || []).slice(0, caps.maxEmails);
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
        this.cacheResponse(cacheKey, result);
        this.logQueryAnalytics(params, result);
        return result;
    }
    async getSessions(userId) {
        return this.fastApi.getQuerySessions(userId);
    }
    async escalateToResearch(params) {
        return this.fastApi.escalateToResearch({
            session_id: params.sessionId,
            question: params.question,
            context_type: params.contextType,
            context_id: params.contextId,
            scope: params.scope,
            period_days: params.periodDays,
        });
    }
    checkRateLimit(userId) {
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
    buildCacheKey(params) {
        const parts = [
            params.question?.toLowerCase()?.trim(),
            params.contextType,
            params.contextId,
        ].filter(Boolean);
        return parts.join('::');
    }
    getCachedResponse(key) {
        const entry = this.responseCache.get(key);
        if (!entry)
            return null;
        if (entry.expiresAt < Date.now()) {
            this.responseCache.delete(key);
            return null;
        }
        return entry.response;
    }
    cacheResponse(key, response, ttlMs = 900000) {
        this.responseCache.set(key, {
            response,
            expiresAt: Date.now() + ttlMs,
        });
        if (this.responseCache.size > 1000) {
            const now = Date.now();
            for (const [k, v] of this.responseCache) {
                if (v.expiresAt < now)
                    this.responseCache.delete(k);
            }
        }
    }
    async logQueryAnalytics(params, result) {
        try {
            const client = this.supabase.getClient();
            if (!client)
                return;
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
        }
        catch {
        }
    }
};
exports.QueryService = QueryService;
exports.QueryService = QueryService = QueryService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [fastapi_client_1.FastApiClientService,
        supabase_client_1.SupabaseClientService])
], QueryService);
//# sourceMappingURL=query.service.js.map