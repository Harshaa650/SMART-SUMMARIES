import { ConfigService } from '@nestjs/config';
export declare class FastApiClientService {
    private config;
    private http;
    private readonly logger;
    constructor(config: ConfigService);
    summarizeText(payload: {
        text: string;
        doc_name: string;
        mode: 'executive' | 'analyst';
        audience?: string;
        model?: string;
    }, apiKey?: string): Promise<any>;
    summarizeFile(fileBuffer: Buffer, filename: string, contentType: string, options: {
        mode: 'executive' | 'analyst';
        audience?: string;
        model?: string;
    }): Promise<any>;
    ragChat(payload: {
        text: string;
        question: string;
        chat_history: {
            role: string;
            content: string;
        }[];
        mode: 'executive' | 'analyst';
        model?: string;
        doc_name?: string;
    }): Promise<any>;
    ragChatWithChunks(payload: {
        chunks: string[];
        question: string;
        chat_history: {
            role: string;
            content: string;
        }[];
        mode: 'executive' | 'analyst';
        model?: string;
    }): Promise<any>;
    chunkText(payload: {
        text: string;
        doc_id: string;
        doc_name?: string;
        chunk_size?: number;
        chunk_overlap?: number;
    }): Promise<any>;
    compareDocuments(payload: {
        documents: {
            name: string;
            text: string;
        }[];
        mode: 'executive' | 'analyst';
        model?: string;
    }, apiKey?: string): Promise<any>;
    versionDiff(payload: {
        original_text: string;
        new_text: string;
        original_name: string;
        new_name: string;
        mode?: 'executive' | 'analyst';
        model?: string;
    }): Promise<any>;
    extractInsights(payload: {
        text: string;
        mode?: 'executive' | 'analyst';
        model?: string;
    }): Promise<any>;
    generateBrief(payload: {
        context_type: string;
        context_id?: string;
        template_id?: string;
        scope?: string;
        period_days?: number;
        chunks?: any[];
        crm_data?: Record<string, any>;
        email_data?: any[];
        template_sections?: any[];
        org_id?: string;
        user_id?: string;
        parent_brief_id?: string;
        model?: string;
    }, apiKey?: string): Promise<any>;
    getLatestBrief(contextType: string, contextId: string): Promise<any>;
    askAnything(payload: {
        question: string;
        context_type?: string;
        context_id?: string;
        session_id?: string;
        chunks?: any[];
        crm_data?: Record<string, any>;
        email_data?: any[];
        org_id?: string;
        user_id?: string;
        model?: string;
    }, apiKey?: string): Promise<any>;
    escalateToResearch(payload: {
        session_id: string;
        question?: string;
        context_type?: string;
        context_id?: string;
        scope?: string;
        period_days?: number;
    }): Promise<any>;
    getQuerySessions(userId?: string): Promise<any>;
    listTemplates(contextType?: string): Promise<any>;
    getTemplate(templateId: string): Promise<any>;
    createTemplate(payload: {
        name: string;
        context_types: string[];
        default_period_days?: number;
        default_scope?: string;
        sections?: any[];
    }): Promise<any>;
    updateTemplate(templateId: string, payload: any): Promise<any>;
    deleteTemplate(templateId: string): Promise<any>;
    submitFeedback(payload: {
        brief_id?: string;
        report_id?: string;
        bullet_id?: string;
        feedback_type: string;
        template_id?: string;
        section_id?: string;
        note?: string;
        org_id?: string;
        user_id?: string;
    }): Promise<any>;
    getFeedbackDashboard(orgId?: string, templateId?: string): Promise<any>;
    submitResearch(payload: {
        query: string;
        context_type?: string;
        context_id?: string;
        scope?: string;
        period_days?: number;
        chunks?: any[];
        crm_data?: Record<string, any>;
        email_data?: any[];
        segments?: any[];
        org_id?: string;
        user_id?: string;
        model?: string;
    }, apiKey?: string): Promise<any>;
    getResearchStatus(jobId: string): Promise<any>;
    getResearchReport(jobId: string): Promise<any>;
    cancelResearch(jobId: string): Promise<any>;
    getResearchHistory(userId?: string, limit?: number): Promise<any>;
    healthCheck(): Promise<any>;
}
