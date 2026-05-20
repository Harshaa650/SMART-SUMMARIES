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
var FastApiClientService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.FastApiClientService = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const axios_1 = require("axios");
const form_data_1 = require("form-data");
let FastApiClientService = FastApiClientService_1 = class FastApiClientService {
    constructor(config) {
        this.config = config;
        this.logger = new common_1.Logger(FastApiClientService_1.name);
        const baseURL = this.config.get('FASTAPI_URL') || 'http://localhost:8000';
        this.http = axios_1.default.create({
            baseURL,
            timeout: 120000,
            headers: { 'Content-Type': 'application/json' },
        });
    }
    async summarizeText(payload, apiKey) {
        try {
            const headers = {};
            if (apiKey) {
                headers['X-API-Key'] = apiKey;
                this.logger.log(`Forwarding request to FastAPI with X-API-Key (length: ${apiKey.length})`);
            }
            else {
                this.logger.warn('No API key provided to summarizeText, using FastAPI default');
            }
            const { data } = await this.http.post('/ai/summarize/text', payload, { headers });
            return data;
        }
        catch (e) {
            this.logger.error('FastAPI summarize/text error:', e.response?.data || e.message);
            throw new Error(e.response?.data?.detail || e.message);
        }
    }
    async summarizeFile(fileBuffer, filename, contentType, options) {
        try {
            const form = new form_data_1.default();
            form.append('file', fileBuffer, { filename, contentType });
            form.append('mode', options.mode);
            form.append('audience', options.audience || '');
            form.append('model', options.model || 'groq/meta-llama/llama-4-scout-17b-16e-instruct');
            const { data } = await this.http.post('/ai/summarize/upload', form, {
                headers: form.getHeaders(),
                timeout: 180000,
            });
            return data;
        }
        catch (e) {
            this.logger.error('FastAPI summarize/upload error:', e.response?.data || e.message);
            throw new Error(e.response?.data?.detail || e.message);
        }
    }
    async ragChat(payload) {
        try {
            const { data } = await this.http.post('/ai/rag/ask', payload);
            return data;
        }
        catch (e) {
            this.logger.error('FastAPI rag/ask error:', e.response?.data || e.message);
            throw new Error(e.response?.data?.detail || e.message);
        }
    }
    async ragChatWithChunks(payload) {
        try {
            const { data } = await this.http.post('/ai/rag/ask-chunks', payload);
            return data;
        }
        catch (e) {
            this.logger.error('FastAPI rag/ask-chunks error:', e.response?.data || e.message);
            throw new Error(e.response?.data?.detail || e.message);
        }
    }
    async chunkText(payload) {
        try {
            const { data } = await this.http.post('/ai/rag/chunk', payload);
            return data;
        }
        catch (e) {
            this.logger.error('FastAPI rag/chunk error:', e.response?.data || e.message);
            throw new Error(e.response?.data?.detail || e.message);
        }
    }
    async compareDocuments(payload, apiKey) {
        try {
            const headers = {};
            if (apiKey)
                headers['X-API-Key'] = apiKey;
            const { data } = await this.http.post('/ai/compare/documents', payload, { headers });
            return data;
        }
        catch (e) {
            this.logger.error('FastAPI compare/documents error:', e.response?.data || e.message);
            throw new Error(e.response?.data?.detail || e.message);
        }
    }
    async versionDiff(payload) {
        try {
            const { data } = await this.http.post('/ai/version/diff', payload);
            return data;
        }
        catch (e) {
            this.logger.error('FastAPI version/diff error:', e.response?.data || e.message);
            throw new Error(e.response?.data?.detail || e.message);
        }
    }
    async extractInsights(payload) {
        try {
            const { data } = await this.http.post('/ai/extract/insights', payload);
            return data;
        }
        catch (e) {
            this.logger.error('FastAPI extract/insights error:', e.response?.data || e.message);
            throw new Error(e.response?.data?.detail || e.message);
        }
    }
    async generateBrief(payload, apiKey) {
        try {
            const headers = {};
            if (apiKey)
                headers['X-API-Key'] = apiKey;
            const { data } = await this.http.post('/ai/briefs/generate', payload, { headers });
            return data;
        }
        catch (e) {
            this.logger.error('FastAPI briefs/generate error:', e.response?.data || e.message);
            throw new Error(e.response?.data?.detail || e.message);
        }
    }
    async getLatestBrief(contextType, contextId) {
        try {
            const { data } = await this.http.get(`/ai/briefs/latest?context_type=${contextType}&context_id=${contextId}`);
            return data;
        }
        catch (e) {
            this.logger.error('FastAPI briefs/latest error:', e.response?.data || e.message);
            throw new Error(e.response?.data?.detail || e.message);
        }
    }
    async askAnything(payload, apiKey) {
        try {
            const headers = {};
            if (apiKey)
                headers['X-API-Key'] = apiKey;
            const { data } = await this.http.post('/ai/query/ask', payload, { headers });
            return data;
        }
        catch (e) {
            this.logger.error('FastAPI query/ask error:', e.response?.data || e.message);
            throw new Error(e.response?.data?.detail || e.message);
        }
    }
    async escalateToResearch(payload) {
        try {
            const { data } = await this.http.post('/ai/query/escalate', payload);
            return data;
        }
        catch (e) {
            this.logger.error('FastAPI query/escalate error:', e.response?.data || e.message);
            throw new Error(e.response?.data?.detail || e.message);
        }
    }
    async getQuerySessions(userId) {
        try {
            const url = userId ? `/ai/query/sessions?user_id=${userId}` : '/ai/query/sessions';
            const { data } = await this.http.get(url);
            return data;
        }
        catch (e) {
            this.logger.error('FastAPI query/sessions error:', e.response?.data || e.message);
            throw new Error(e.response?.data?.detail || e.message);
        }
    }
    async listTemplates(contextType) {
        try {
            const url = contextType ? `/ai/templates/?context_type=${contextType}` : '/ai/templates/';
            const { data } = await this.http.get(url);
            return data;
        }
        catch (e) {
            this.logger.error('FastAPI templates list error:', e.response?.data || e.message);
            throw new Error(e.response?.data?.detail || e.message);
        }
    }
    async getTemplate(templateId) {
        try {
            const { data } = await this.http.get(`/ai/templates/${templateId}`);
            return data;
        }
        catch (e) {
            this.logger.error('FastAPI templates get error:', e.response?.data || e.message);
            throw new Error(e.response?.data?.detail || e.message);
        }
    }
    async createTemplate(payload) {
        try {
            const { data } = await this.http.post('/ai/templates/', payload);
            return data;
        }
        catch (e) {
            this.logger.error('FastAPI templates create error:', e.response?.data || e.message);
            throw new Error(e.response?.data?.detail || e.message);
        }
    }
    async updateTemplate(templateId, payload) {
        try {
            const { data } = await this.http.put(`/ai/templates/${templateId}`, payload);
            return data;
        }
        catch (e) {
            this.logger.error('FastAPI templates update error:', e.response?.data || e.message);
            throw new Error(e.response?.data?.detail || e.message);
        }
    }
    async deleteTemplate(templateId) {
        try {
            const { data } = await this.http.delete(`/ai/templates/${templateId}`);
            return data;
        }
        catch (e) {
            this.logger.error('FastAPI templates delete error:', e.response?.data || e.message);
            throw new Error(e.response?.data?.detail || e.message);
        }
    }
    async submitFeedback(payload) {
        try {
            const { data } = await this.http.post('/ai/feedback/submit', payload);
            return data;
        }
        catch (e) {
            this.logger.error('FastAPI feedback/submit error:', e.response?.data || e.message);
            throw new Error(e.response?.data?.detail || e.message);
        }
    }
    async getFeedbackDashboard(orgId, templateId) {
        try {
            const params = new URLSearchParams();
            if (orgId)
                params.append('org_id', orgId);
            if (templateId)
                params.append('template_id', templateId);
            const { data } = await this.http.get(`/ai/feedback/dashboard?${params.toString()}`);
            return data;
        }
        catch (e) {
            this.logger.error('FastAPI feedback/dashboard error:', e.response?.data || e.message);
            throw new Error(e.response?.data?.detail || e.message);
        }
    }
    async submitResearch(payload, apiKey) {
        try {
            const headers = {};
            if (apiKey)
                headers['X-API-Key'] = apiKey;
            const { data } = await this.http.post('/ai/research/submit', payload, { headers });
            return data;
        }
        catch (e) {
            this.logger.error('FastAPI research/submit error:', e.response?.data || e.message);
            throw new Error(e.response?.data?.detail || e.message);
        }
    }
    async getResearchStatus(jobId) {
        try {
            const { data } = await this.http.get(`/ai/research/status/${jobId}`);
            return data;
        }
        catch (e) {
            this.logger.error('FastAPI research/status error:', e.response?.data || e.message);
            throw new Error(e.response?.data?.detail || e.message);
        }
    }
    async getResearchReport(jobId) {
        try {
            const { data } = await this.http.get(`/ai/research/report/${jobId}`);
            return data;
        }
        catch (e) {
            this.logger.error('FastAPI research/report error:', e.response?.data || e.message);
            throw new Error(e.response?.data?.detail || e.message);
        }
    }
    async cancelResearch(jobId) {
        try {
            const { data } = await this.http.post(`/ai/research/cancel/${jobId}`);
            return data;
        }
        catch (e) {
            this.logger.error('FastAPI research/cancel error:', e.response?.data || e.message);
            throw new Error(e.response?.data?.detail || e.message);
        }
    }
    async getResearchHistory(userId, limit) {
        try {
            const params = new URLSearchParams();
            if (userId)
                params.append('user_id', userId);
            if (limit)
                params.append('limit', String(limit));
            const { data } = await this.http.get(`/ai/research/history?${params.toString()}`);
            return data;
        }
        catch (e) {
            this.logger.error('FastAPI research/history error:', e.response?.data || e.message);
            throw new Error(e.response?.data?.detail || e.message);
        }
    }
    async healthCheck() {
        try {
            const { data } = await this.http.get('/health');
            return data;
        }
        catch (e) {
            return { status: 'unavailable' };
        }
    }
};
exports.FastApiClientService = FastApiClientService;
exports.FastApiClientService = FastApiClientService = FastApiClientService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [config_1.ConfigService])
], FastApiClientService);
//# sourceMappingURL=fastapi.client.js.map