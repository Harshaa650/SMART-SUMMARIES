import { FastApiClientService } from '../../integrations/fastapi.client';
import { SupabaseClientService } from '../../integrations/supabase.client';
export declare class BriefService {
    private readonly fastApi;
    private readonly supabase;
    private readonly logger;
    constructor(fastApi: FastApiClientService, supabase: SupabaseClientService);
    generateBrief(params: {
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
    }): Promise<any>;
    listTemplates(contextType?: string): Promise<any>;
    getTemplate(templateId: string): Promise<any>;
    createTemplate(payload: any): Promise<any>;
    updateTemplate(templateId: string, payload: any): Promise<any>;
    deleteTemplate(templateId: string): Promise<any>;
    resolveScope(contextType: string, contextId: string, periodDays: number): {
        scope: string;
        periodDays: number;
        contextType: string;
        contextId: string;
    };
    getLatestBrief(contextType: string, contextId: string): Promise<any>;
    getBriefHistory(contextType: string, contextId: string): Promise<{
        id: any;
        context_type: any;
        context_id: any;
        template_id: any;
        scope: any;
        status: any;
        created_at: any;
    }[]>;
    pushToCRM(briefId: string, crmType?: string): Promise<{
        pushed: boolean;
        briefId: string;
        crmType: string;
        message: string;
    }>;
    shareBrief(briefId: string, expiresInHours?: number): Promise<{
        shareToken: string;
        shareUrl: string;
        expiresAt: string;
    }>;
    submitFeedback(payload: {
        briefId?: string;
        reportId?: string;
        bulletId?: string;
        feedbackType: string;
        templateId?: string;
        sectionId?: string;
        note?: string;
        orgId?: string;
        userId?: string;
    }): Promise<any>;
    getFeedbackDashboard(orgId?: string, templateId?: string): Promise<any>;
}
