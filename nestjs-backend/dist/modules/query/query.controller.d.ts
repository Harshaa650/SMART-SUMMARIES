import { QueryService } from './query.service';
export declare class QueryController {
    private readonly queryService;
    constructor(queryService: QueryService);
    askAnything(body: {
        question: string;
        contextType?: string;
        contextId?: string;
        sessionId?: string;
        chunks?: any[];
        crmData?: Record<string, any>;
        emailData?: any[];
        orgId?: string;
        userId?: string;
    }, apiKey?: string): Promise<any>;
    escalateToResearch(body: {
        sessionId: string;
        question?: string;
        contextType?: string;
        contextId?: string;
        scope?: string;
        periodDays?: number;
    }): Promise<any>;
    getSessions(userId?: string): Promise<any>;
}
