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
var ResearchService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.ResearchService = void 0;
const common_1 = require("@nestjs/common");
const fastapi_client_1 = require("../../integrations/fastapi.client");
const supabase_client_1 = require("../../integrations/supabase.client");
let ResearchService = ResearchService_1 = class ResearchService {
    constructor(fastapi, supabase) {
        this.fastapi = fastapi;
        this.supabase = supabase;
        this.logger = new common_1.Logger(ResearchService_1.name);
    }
    async submitResearch(payload) {
        this.logger.log(`Submitting deep research query: ${payload.query}`);
        const aggregatedPayload = await this.aggregateContextData(payload);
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
        }
        catch (err) {
            this.logger.warn('Research job persistence failed (non-blocking):', err);
        }
        return result;
    }
    async getStatus(jobId) {
        const status = await this.fastapi.getResearchStatus(jobId);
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
        }
        catch { }
        return status;
    }
    async getReport(jobId) {
        const report = await this.fastapi.getResearchReport(jobId);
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
        }
        catch { }
        return report;
    }
    async cancelResearch(jobId) {
        const cancelResult = await this.fastapi.cancelResearch(jobId);
        try {
            const client = this.supabase.getClient();
            if (client) {
                await client
                    .from('research_jobs')
                    .update({ status: 'CANCELLED', updated_at: new Date().toISOString() })
                    .eq('id', jobId);
            }
        }
        catch { }
        return cancelResult;
    }
    async getHistory(userId, limit) {
        return this.fastapi.getResearchHistory(userId, limit);
    }
    async aggregateContextData(payload) {
        const result = { ...payload };
        if (!result.chunks)
            result.chunks = [];
        if (!result.crmData)
            result.crmData = {};
        if (!result.emailData)
            result.emailData = [];
        return result;
    }
};
exports.ResearchService = ResearchService;
exports.ResearchService = ResearchService = ResearchService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [fastapi_client_1.FastApiClientService,
        supabase_client_1.SupabaseClientService])
], ResearchService);
//# sourceMappingURL=research.service.js.map