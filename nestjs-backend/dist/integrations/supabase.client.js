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
Object.defineProperty(exports, "__esModule", { value: true });
exports.SupabaseClientService = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const supabase_js_1 = require("@supabase/supabase-js");
let SupabaseClientService = class SupabaseClientService {
    constructor(config) {
        this.config = config;
        const url = this.config.get('SUPABASE_URL');
        const key = this.config.get('SUPABASE_SERVICE_KEY');
        if (!url || !key) {
            console.warn('⚠️  Supabase env vars not set. Some features will be unavailable.');
            return;
        }
        this.client = (0, supabase_js_1.createClient)(url, key, {
            auth: { autoRefreshToken: false, persistSession: false },
        });
    }
    getClient() {
        return this.client;
    }
    async createSignedUploadUrl(bucket, path) {
        const { data, error } = await this.client.storage
            .from(bucket)
            .createSignedUploadUrl(path);
        if (error)
            throw new Error(`Signed URL error: ${error.message}`);
        return data.signedUrl;
    }
    async getSignedDownloadUrl(bucket, path, expiresIn = 3600) {
        const { data, error } = await this.client.storage
            .from(bucket)
            .createSignedUrl(path, expiresIn);
        if (error)
            throw new Error(`Signed URL error: ${error.message}`);
        return data.signedUrl;
    }
    async uploadFile(bucket, path, file, contentType) {
        const { data, error } = await this.client.storage
            .from(bucket)
            .upload(path, file, { contentType, upsert: false });
        if (error)
            throw new Error(`Upload error: ${error.message}`);
        return data;
    }
    async insertDocument(doc) {
        const { data, error } = await this.client
            .from('documents')
            .insert(doc)
            .select()
            .single();
        if (error)
            throw new Error(`DB insert error: ${error.message}`);
        return data;
    }
    async updateDocument(id, updates) {
        const { data, error } = await this.client
            .from('documents')
            .update(updates)
            .eq('id', id)
            .select()
            .single();
        if (error)
            throw new Error(`DB update error: ${error.message}`);
        return data;
    }
    async getDocument(id) {
        const { data, error } = await this.client
            .from('documents')
            .select('*')
            .eq('id', id)
            .single();
        if (error)
            throw new Error(`DB fetch error: ${error.message}`);
        return data;
    }
    async getUserDocuments(userId) {
        const { data, error } = await this.client
            .from('documents')
            .select('*')
            .eq('user_id', userId)
            .order('created_at', { ascending: false });
        if (error)
            throw new Error(`DB fetch error: ${error.message}`);
        return data || [];
    }
    async saveAnalysis(analysis) {
        const { data, error } = await this.client
            .from('document_analyses')
            .insert(analysis)
            .select()
            .single();
        if (error)
            throw new Error(`DB insert error: ${error.message}`);
        return data;
    }
    async saveChunks(chunks) {
        const { data, error } = await this.client
            .from('document_chunks')
            .insert(chunks);
        if (error)
            throw new Error(`DB insert chunks error: ${error.message}`);
        return data;
    }
    async getChunks(documentId) {
        const { data, error } = await this.client
            .from('document_chunks')
            .select('content')
            .eq('document_id', documentId)
            .order('chunk_index', { ascending: true });
        if (error)
            return [];
        return (data || []).map((c) => c.content);
    }
    async saveChatMessage(msg) {
        const { error } = await this.client.from('chat_messages').insert(msg);
        if (error)
            throw new Error(`Chat insert error: ${error.message}`);
    }
    async getChatHistory(documentId, limit = 20) {
        const { data, error } = await this.client
            .from('chat_messages')
            .select('*')
            .eq('document_id', documentId)
            .order('created_at', { ascending: false })
            .limit(limit);
        if (error)
            return [];
        return (data || []).reverse();
    }
    async trackCost(costData) {
        const { error } = await this.client.from('cost_tracking').insert(costData);
        if (error)
            console.warn('Cost tracking insert failed:', error.message);
    }
};
exports.SupabaseClientService = SupabaseClientService;
exports.SupabaseClientService = SupabaseClientService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [config_1.ConfigService])
], SupabaseClientService);
//# sourceMappingURL=supabase.client.js.map