import { FastApiClientService } from '../../integrations/fastapi.client';
import { SupabaseClientService } from '../../integrations/supabase.client';
export declare class ResearchService {
    private readonly fastapi;
    private readonly supabase;
    private readonly logger;
    constructor(fastapi: FastApiClientService, supabase: SupabaseClientService);
    submitResearch(payload: {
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
    }): Promise<any>;
    getStatus(jobId: string): Promise<any>;
    getReport(jobId: string): Promise<any>;
    cancelResearch(jobId: string): Promise<any>;
    getHistory(userId?: string, limit?: number): Promise<any>;
    private aggregateContextData;
}
