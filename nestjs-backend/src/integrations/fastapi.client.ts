import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios, { AxiosInstance } from 'axios';
import FormData from 'form-data';

@Injectable()
export class FastApiClientService {
  private http: AxiosInstance;
  private readonly logger = new Logger(FastApiClientService.name);

  constructor(private config: ConfigService) {
    const baseURL = this.config.get<string>('FASTAPI_URL') || 'http://localhost:8000';
    this.http = axios.create({
      baseURL,
      timeout: 120000, // 2 min for long AI calls
      headers: { 'Content-Type': 'application/json' },
    });
  }

  // ── Summarization ─────────────────────────────────────────────────────────

  async summarizeText(payload: {
    text: string;
    doc_name: string;
    mode: 'executive' | 'analyst';
    audience?: string;
    model?: string;
  }, apiKey?: string) {
    try {
      const headers: any = {};
      if (apiKey) {
        headers['X-API-Key'] = apiKey;
        this.logger.log(`Forwarding request to FastAPI with X-API-Key (length: ${apiKey.length})`);
      } else {
        this.logger.warn('No API key provided to summarizeText, using FastAPI default');
      }

      const { data } = await this.http.post('/ai/summarize/text', payload, { headers });
      return data;
    } catch (e: any) {
      this.logger.error('FastAPI summarize/text error:', e.response?.data || e.message);
      throw new Error(e.response?.data?.detail || e.message);
    }
  }

  async summarizeFile(
    fileBuffer: Buffer,
    filename: string,
    contentType: string,
    options: {
      mode: 'executive' | 'analyst';
      audience?: string;
      model?: string;
    }
  ) {
    try {
      const form = new FormData();
      form.append('file', fileBuffer, { filename, contentType });
      form.append('mode', options.mode);
      form.append('audience', options.audience || '');
      form.append('model', options.model || 'groq/meta-llama/llama-4-scout-17b-16e-instruct');

      const { data } = await this.http.post('/ai/summarize/upload', form, {
        headers: form.getHeaders(),
        timeout: 180000,
      });
      return data;
    } catch (e: any) {
      this.logger.error('FastAPI summarize/upload error:', e.response?.data || e.message);
      throw new Error(e.response?.data?.detail || e.message);
    }
  }

  // ── RAG Chat ──────────────────────────────────────────────────────────────

  async ragChat(payload: {
    text: string;
    question: string;
    chat_history: { role: string; content: string }[];
    mode: 'executive' | 'analyst';
    model?: string;
    doc_name?: string;
  }) {
    try {
      const { data } = await this.http.post('/ai/rag/ask', payload);
      return data;
    } catch (e: any) {
      this.logger.error('FastAPI rag/ask error:', e.response?.data || e.message);
      throw new Error(e.response?.data?.detail || e.message);
    }
  }

  async ragChatWithChunks(payload: {
    chunks: string[];
    question: string;
    chat_history: { role: string; content: string }[];
    mode: 'executive' | 'analyst';
    model?: string;
  }) {
    try {
      const { data } = await this.http.post('/ai/rag/ask-chunks', payload);
      return data;
    } catch (e: any) {
      this.logger.error('FastAPI rag/ask-chunks error:', e.response?.data || e.message);
      throw new Error(e.response?.data?.detail || e.message);
    }
  }

  async chunkText(payload: {
    text: string;
    doc_id: string;
    doc_name?: string;
    chunk_size?: number;
    chunk_overlap?: number;
  }) {
    try {
      const { data } = await this.http.post('/ai/rag/chunk', payload);
      return data;
    } catch (e: any) {
      this.logger.error('FastAPI rag/chunk error:', e.response?.data || e.message);
      throw new Error(e.response?.data?.detail || e.message);
    }
  }

  // ── Comparison ────────────────────────────────────────────────────────────

  async compareDocuments(payload: {
    documents: { name: string; text: string }[];
    mode: 'executive' | 'analyst';
    model?: string;
  }, apiKey?: string) {
    try {
      const headers: any = {};
      if (apiKey) headers['X-API-Key'] = apiKey;

      const { data } = await this.http.post('/ai/compare/documents', payload, { headers });
      return data;
    } catch (e: any) {
      this.logger.error('FastAPI compare/documents error:', e.response?.data || e.message);
      throw new Error(e.response?.data?.detail || e.message);
    }
  }

  // ── Versioning ────────────────────────────────────────────────────────────

  async versionDiff(payload: {
    original_text: string;
    new_text: string;
    original_name: string;
    new_name: string;
    mode?: 'executive' | 'analyst';
    model?: string;
  }) {
    try {
      const { data } = await this.http.post('/ai/version/diff', payload);
      return data;
    } catch (e: any) {
      this.logger.error('FastAPI version/diff error:', e.response?.data || e.message);
      throw new Error(e.response?.data?.detail || e.message);
    }
  }

  // ── Extraction ────────────────────────────────────────────────────────────

  async extractInsights(payload: {
    text: string;
    mode?: 'executive' | 'analyst';
    model?: string;
  }) {
    try {
      const { data } = await this.http.post('/ai/extract/insights', payload);
      return data;
    } catch (e: any) {
      this.logger.error('FastAPI extract/insights error:', e.response?.data || e.message);
      throw new Error(e.response?.data?.detail || e.message);
    }
  }

  // ── AI Smart Summaries — Brief Generation (SDD Features #1-#10) ──────────

  async generateBrief(payload: {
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
  }, apiKey?: string) {
    try {
      const headers: any = {};
      if (apiKey) headers['X-API-Key'] = apiKey;
      const { data } = await this.http.post('/ai/briefs/generate', payload, { headers });
      return data;
    } catch (e: any) {
      this.logger.error('FastAPI briefs/generate error:', e.response?.data || e.message);
      throw new Error(e.response?.data?.detail || e.message);
    }
  }

  async getLatestBrief(contextType: string, contextId: string) {
    try {
      const { data } = await this.http.get(`/ai/briefs/latest?context_type=${contextType}&context_id=${contextId}`);
      return data;
    } catch (e: any) {
      this.logger.error('FastAPI briefs/latest error:', e.response?.data || e.message);
      throw new Error(e.response?.data?.detail || e.message);
    }
  }

  // ── Ask Anything — Query (SDD Features #11-#20) ───────────────────────────

  async askAnything(payload: {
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
  }, apiKey?: string) {
    try {
      const headers: any = {};
      if (apiKey) headers['X-API-Key'] = apiKey;
      const { data } = await this.http.post('/ai/query/ask', payload, { headers });
      return data;
    } catch (e: any) {
      this.logger.error('FastAPI query/ask error:', e.response?.data || e.message);
      throw new Error(e.response?.data?.detail || e.message);
    }
  }

  async escalateToResearch(payload: {
    session_id: string;
    question?: string;
    context_type?: string;
    context_id?: string;
    scope?: string;
    period_days?: number;
  }) {
    try {
      const { data } = await this.http.post('/ai/query/escalate', payload);
      return data;
    } catch (e: any) {
      this.logger.error('FastAPI query/escalate error:', e.response?.data || e.message);
      throw new Error(e.response?.data?.detail || e.message);
    }
  }

  async getQuerySessions(userId?: string) {
    try {
      const url = userId ? `/ai/query/sessions?user_id=${userId}` : '/ai/query/sessions';
      const { data } = await this.http.get(url);
      return data;
    } catch (e: any) {
      this.logger.error('FastAPI query/sessions error:', e.response?.data || e.message);
      throw new Error(e.response?.data?.detail || e.message);
    }
  }

  // ── Template Management (SDD Feature #2) ──────────────────────────────────

  async listTemplates(contextType?: string) {
    try {
      const url = contextType ? `/ai/templates/?context_type=${contextType}` : '/ai/templates/';
      const { data } = await this.http.get(url);
      return data;
    } catch (e: any) {
      this.logger.error('FastAPI templates list error:', e.response?.data || e.message);
      throw new Error(e.response?.data?.detail || e.message);
    }
  }

  async getTemplate(templateId: string) {
    try {
      const { data } = await this.http.get(`/ai/templates/${templateId}`);
      return data;
    } catch (e: any) {
      this.logger.error('FastAPI templates get error:', e.response?.data || e.message);
      throw new Error(e.response?.data?.detail || e.message);
    }
  }

  async createTemplate(payload: {
    name: string;
    context_types: string[];
    default_period_days?: number;
    default_scope?: string;
    sections?: any[];
  }) {
    try {
      const { data } = await this.http.post('/ai/templates/', payload);
      return data;
    } catch (e: any) {
      this.logger.error('FastAPI templates create error:', e.response?.data || e.message);
      throw new Error(e.response?.data?.detail || e.message);
    }
  }

  async updateTemplate(templateId: string, payload: any) {
    try {
      const { data } = await this.http.put(`/ai/templates/${templateId}`, payload);
      return data;
    } catch (e: any) {
      this.logger.error('FastAPI templates update error:', e.response?.data || e.message);
      throw new Error(e.response?.data?.detail || e.message);
    }
  }

  async deleteTemplate(templateId: string) {
    try {
      const { data } = await this.http.delete(`/ai/templates/${templateId}`);
      return data;
    } catch (e: any) {
      this.logger.error('FastAPI templates delete error:', e.response?.data || e.message);
      throw new Error(e.response?.data?.detail || e.message);
    }
  }

  // ── Feedback (SDD Feature #10) ────────────────────────────────────────────

  async submitFeedback(payload: {
    brief_id?: string;
    report_id?: string;
    bullet_id?: string;
    feedback_type: string;
    template_id?: string;
    section_id?: string;
    note?: string;
    org_id?: string;
    user_id?: string;
  }) {
    try {
      const { data } = await this.http.post('/ai/feedback/submit', payload);
      return data;
    } catch (e: any) {
      this.logger.error('FastAPI feedback/submit error:', e.response?.data || e.message);
      throw new Error(e.response?.data?.detail || e.message);
    }
  }

  async getFeedbackDashboard(orgId?: string, templateId?: string) {
    try {
      const params = new URLSearchParams();
      if (orgId) params.append('org_id', orgId);
      if (templateId) params.append('template_id', templateId);
      const { data } = await this.http.get(`/ai/feedback/dashboard?${params.toString()}`);
      return data;
    } catch (e: any) {
      this.logger.error('FastAPI feedback/dashboard error:', e.response?.data || e.message);
      throw new Error(e.response?.data?.detail || e.message);
    }
  }

  // ── Deep Research — Enhanced (SDD Features #21-#30) ───────────────────────

  async submitResearch(payload: {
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
  }, apiKey?: string) {
    try {
      const headers: any = {};
      if (apiKey) headers['X-API-Key'] = apiKey;
      const { data } = await this.http.post('/ai/research/submit', payload, { headers });
      return data;
    } catch (e: any) {
      this.logger.error('FastAPI research/submit error:', e.response?.data || e.message);
      throw new Error(e.response?.data?.detail || e.message);
    }
  }

  async getResearchStatus(jobId: string) {
    try {
      const { data } = await this.http.get(`/ai/research/status/${jobId}`);
      return data;
    } catch (e: any) {
      this.logger.error('FastAPI research/status error:', e.response?.data || e.message);
      throw new Error(e.response?.data?.detail || e.message);
    }
  }

  async getResearchReport(jobId: string) {
    try {
      const { data } = await this.http.get(`/ai/research/report/${jobId}`);
      return data;
    } catch (e: any) {
      this.logger.error('FastAPI research/report error:', e.response?.data || e.message);
      throw new Error(e.response?.data?.detail || e.message);
    }
  }

  async cancelResearch(jobId: string) {
    try {
      const { data } = await this.http.post(`/ai/research/cancel/${jobId}`);
      return data;
    } catch (e: any) {
      this.logger.error('FastAPI research/cancel error:', e.response?.data || e.message);
      throw new Error(e.response?.data?.detail || e.message);
    }
  }

  async getResearchHistory(userId?: string, limit?: number) {
    try {
      const params = new URLSearchParams();
      if (userId) params.append('user_id', userId);
      if (limit) params.append('limit', String(limit));
      const { data } = await this.http.get(`/ai/research/history?${params.toString()}`);
      return data;
    } catch (e: any) {
      this.logger.error('FastAPI research/history error:', e.response?.data || e.message);
      throw new Error(e.response?.data?.detail || e.message);
    }
  }

  // ── Health ────────────────────────────────────────────────────────────────

  async healthCheck() {
    try {
      const { data } = await this.http.get('/health');
      return data;
    } catch (e) {
      return { status: 'unavailable' };
    }
  }
}
