import { ConfigService } from '@nestjs/config';
import { SupabaseClient } from '@supabase/supabase-js';
export declare class SupabaseClientService {
    private config;
    private client;
    constructor(config: ConfigService);
    getClient(): SupabaseClient;
    createSignedUploadUrl(bucket: string, path: string): Promise<string>;
    getSignedDownloadUrl(bucket: string, path: string, expiresIn?: number): Promise<string>;
    uploadFile(bucket: string, path: string, file: Buffer, contentType: string): Promise<{
        id: string;
        path: string;
        fullPath: string;
    }>;
    insertDocument(doc: Record<string, any>): Promise<any>;
    updateDocument(id: string, updates: Record<string, any>): Promise<any>;
    getDocument(id: string): Promise<any>;
    getUserDocuments(userId: string): Promise<any[]>;
    saveAnalysis(analysis: Record<string, any>): Promise<any>;
    saveChunks(chunks: Record<string, any>[]): Promise<null>;
    getChunks(documentId: string): Promise<string[]>;
    saveChatMessage(msg: Record<string, any>): Promise<void>;
    getChatHistory(documentId: string, limit?: number): Promise<any[]>;
    trackCost(costData: Record<string, any>): Promise<void>;
}
