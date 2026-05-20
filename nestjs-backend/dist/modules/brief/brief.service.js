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
var BriefService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.BriefService = void 0;
const common_1 = require("@nestjs/common");
const fastapi_client_1 = require("../../integrations/fastapi.client");
const supabase_client_1 = require("../../integrations/supabase.client");
const uuid_1 = require("uuid");
let BriefService = BriefService_1 = class BriefService {
    constructor(fastApi, supabase) {
        this.fastApi = fastApi;
        this.supabase = supabase;
        this.logger = new common_1.Logger(BriefService_1.name);
    }
    async generateBrief(params) {
        this.logger.log(`Generating ${params.contextType} brief for context ${params.contextId}`);
        let templateSections = [];
        if (params.templateId) {
            try {
                const template = await this.fastApi.getTemplate(params.templateId);
                templateSections = template?.sections || [];
            }
            catch {
                this.logger.warn(`Template ${params.templateId} not found, using defaults`);
            }
        }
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
        }
        catch (err) {
            this.logger.warn('Brief persistence failed (non-blocking):', err);
        }
        return result;
    }
    async listTemplates(contextType) {
        return this.fastApi.listTemplates(contextType);
    }
    async getTemplate(templateId) {
        return this.fastApi.getTemplate(templateId);
    }
    async createTemplate(payload) {
        return this.fastApi.createTemplate(payload);
    }
    async updateTemplate(templateId, payload) {
        return this.fastApi.updateTemplate(templateId, payload);
    }
    async deleteTemplate(templateId) {
        return this.fastApi.deleteTemplate(templateId);
    }
    resolveScope(contextType, contextId, periodDays) {
        const scopeMap = {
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
    async getLatestBrief(contextType, contextId) {
        return this.fastApi.getLatestBrief(contextType, contextId);
    }
    async getBriefHistory(contextType, contextId) {
        try {
            const client = this.supabase.getClient();
            if (!client)
                return [];
            const { data } = await client
                .from('briefs')
                .select('id, context_type, context_id, template_id, scope, status, created_at')
                .eq('context_type', contextType)
                .eq('context_id', contextId)
                .eq('is_deleted', false)
                .order('created_at', { ascending: false })
                .limit(20);
            return data || [];
        }
        catch {
            return [];
        }
    }
    async pushToCRM(briefId, crmType = 'hubspot') {
        this.logger.log(`CRM push requested for brief ${briefId} to ${crmType}`);
        return {
            pushed: false,
            briefId,
            crmType,
            message: 'CRM push is a post-MVP feature. The brief has been saved locally.',
        };
    }
    async shareBrief(briefId, expiresInHours = 72) {
        const shareToken = (0, uuid_1.v4)();
        const expiresAt = new Date(Date.now() + expiresInHours * 60 * 60 * 1000);
        try {
            const client = this.supabase.getClient();
            if (client) {
                await client
                    .from('briefs')
                    .update({ share_token: shareToken, share_expires_at: expiresAt.toISOString() })
                    .eq('id', briefId);
            }
        }
        catch (err) {
            this.logger.warn('Share token persistence failed:', err);
        }
        return {
            shareToken,
            shareUrl: `/shared/brief/${shareToken}`,
            expiresAt: expiresAt.toISOString(),
        };
    }
    async submitFeedback(payload) {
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
    async getFeedbackDashboard(orgId, templateId) {
        return this.fastApi.getFeedbackDashboard(orgId, templateId);
    }
};
exports.BriefService = BriefService;
exports.BriefService = BriefService = BriefService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [fastapi_client_1.FastApiClientService,
        supabase_client_1.SupabaseClientService])
], BriefService);
//# sourceMappingURL=brief.service.js.map