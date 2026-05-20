import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient, SupabaseClient } from '@supabase/supabase-js';

@Injectable()
export class SupabaseClientService {
  private client: SupabaseClient;

  constructor(private config: ConfigService) {
    const url = this.config.get<string>('SUPABASE_URL');
    const key = this.config.get<string>('SUPABASE_SERVICE_KEY'); // Service role for backend

    if (!url || !key) {
      console.warn('⚠️  Supabase env vars not set. Some features will be unavailable.');
      return;
    }

    this.client = createClient(url, key, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
  }

  getClient(): SupabaseClient {
    return this.client;
  }

  // ── Document Storage ──────────────────────────────────────────────────────

  async createSignedUploadUrl(bucket: string, path: string): Promise<string> {
    const { data, error } = await this.client.storage
      .from(bucket)
      .createSignedUploadUrl(path);
    if (error) throw new Error(`Signed URL error: ${error.message}`);
    return data.signedUrl;
  }

  async getSignedDownloadUrl(bucket: string, path: string, expiresIn = 3600): Promise<string> {
    const { data, error } = await this.client.storage
      .from(bucket)
      .createSignedUrl(path, expiresIn);
    if (error) throw new Error(`Signed URL error: ${error.message}`);
    return data.signedUrl;
  }

  async uploadFile(bucket: string, path: string, file: Buffer, contentType: string) {
    const { data, error } = await this.client.storage
      .from(bucket)
      .upload(path, file, { contentType, upsert: false });
    if (error) throw new Error(`Upload error: ${error.message}`);
    return data;
  }

  // ── Database Operations ───────────────────────────────────────────────────

  async insertDocument(doc: Record<string, any>) {
    const { data, error } = await this.client
      .from('documents')
      .insert(doc)
      .select()
      .single();
    if (error) throw new Error(`DB insert error: ${error.message}`);
    return data;
  }

  async updateDocument(id: string, updates: Record<string, any>) {
    const { data, error } = await this.client
      .from('documents')
      .update(updates)
      .eq('id', id)
      .select()
      .single();
    if (error) throw new Error(`DB update error: ${error.message}`);
    return data;
  }

  async getDocument(id: string) {
    const { data, error } = await this.client
      .from('documents')
      .select('*')
      .eq('id', id)
      .single();
    if (error) throw new Error(`DB fetch error: ${error.message}`);
    return data;
  }

  async getUserDocuments(userId: string) {
    const { data, error } = await this.client
      .from('documents')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });
    if (error) throw new Error(`DB fetch error: ${error.message}`);
    return data || [];
  }

  async saveAnalysis(analysis: Record<string, any>) {
    const { data, error } = await this.client
      .from('document_analyses')
      .insert(analysis)
      .select()
      .single();
    if (error) throw new Error(`DB insert error: ${error.message}`);
    return data;
  }

  async saveChunks(chunks: Record<string, any>[]) {
    const { data, error } = await this.client
      .from('document_chunks')
      .insert(chunks);
    if (error) throw new Error(`DB insert chunks error: ${error.message}`);
    return data;
  }

  async getChunks(documentId: string): Promise<string[]> {
    const { data, error } = await this.client
      .from('document_chunks')
      .select('content')
      .eq('document_id', documentId)
      .order('chunk_index', { ascending: true });
    if (error) return [];
    return (data || []).map((c: any) => c.content);
  }

  async saveChatMessage(msg: Record<string, any>) {
    const { error } = await this.client.from('chat_messages').insert(msg);
    if (error) throw new Error(`Chat insert error: ${error.message}`);
  }

  async getChatHistory(documentId: string, limit = 20) {
    const { data, error } = await this.client
      .from('chat_messages')
      .select('*')
      .eq('document_id', documentId)
      .order('created_at', { ascending: false })
      .limit(limit);
    if (error) return [];
    return (data || []).reverse();
  }

  async trackCost(costData: Record<string, any>) {
    const { error } = await this.client.from('cost_tracking').insert(costData);
    if (error) console.warn('Cost tracking insert failed:', error.message);
  }
}
