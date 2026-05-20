import { BriefService } from './brief.service';
export declare class BriefController {
    private readonly briefService;
    constructor(briefService: BriefService);
    generateBrief(body: {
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
    }, apiKey?: string): Promise<any>;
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
    shareBrief(briefId: string, body: {
        expiresInHours?: number;
    }): Promise<{
        shareToken: string;
        shareUrl: string;
        expiresAt: string;
    }>;
    pushToCRM(briefId: string, body: {
        crmType?: string;
    }): Promise<{
        pushed: boolean;
        briefId: string;
        crmType: string;
        message: string;
    }>;
    listTemplates(contextType?: string): Promise<any>;
    getTemplate(templateId: string): Promise<any>;
    createTemplate(body: any): Promise<any>;
    updateTemplate(templateId: string, body: any): Promise<any>;
    deleteTemplate(templateId: string): Promise<any>;
    submitFeedback(body: any): Promise<any>;
    getFeedbackDashboard(orgId?: string, templateId?: string): Promise<any>;
}
