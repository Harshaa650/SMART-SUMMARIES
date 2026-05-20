import { ResearchService } from './research.service';
export declare class ResearchController {
    private readonly researchService;
    constructor(researchService: ResearchService);
    submitResearch(body: {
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
    }, apiKey?: string): Promise<any>;
    getStatus(jobId: string): Promise<any>;
    getReport(jobId: string): Promise<any>;
    cancelResearch(jobId: string): Promise<any>;
    getHistory(userId?: string, limit?: number): Promise<any>;
}
