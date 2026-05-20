import { FastApiClientService } from '../../integrations/fastapi.client';
import { SupabaseClientService } from '../../integrations/supabase.client';
export declare class QueryService {
    private readonly fastApi;
    private readonly supabase;
    private readonly logger;
    private rateCounts;
    private responseCache;
    constructor(fastApi: FastApiClientService, supabase: SupabaseClientService);
    askAnything(params: {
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
    }): Promise<any>;
    getSessions(userId?: string): Promise<any>;
    escalateToResearch(params: {
        sessionId: string;
        question?: string;
        contextType?: string;
        contextId?: string;
        scope?: string;
        periodDays?: number;
    }): Promise<any>;
    private checkRateLimit;
    private buildCacheKey;
    private getCachedResponse;
    private cacheResponse;
    private logQueryAnalytics;
}
