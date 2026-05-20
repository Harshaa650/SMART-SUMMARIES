/**
 * Brief Controller — REST API for AI Smart Summaries
 * Routes for brief generation, templates, feedback, sharing, CRM push.
 */

import { Controller, Post, Get, Put, Delete, Body, Param, Query, Headers } from '@nestjs/common';
import { BriefService } from './brief.service';

@Controller('api/v1')
export class BriefController {
  constructor(private readonly briefService: BriefService) {}

  // ── Brief Generation ───────────────────────────────────────────────────────

  @Post('briefs/generate')
  async generateBrief(
    @Body() body: {
      contextType: string;
      contextId?: string;
      templateId?: string;
      scope?: string;
      periodDays?: number;
      chunks?: any[];
      crmData?: Record<string, any>;
      emailData?: any[];
      orgId?: string;
      userId?: string;
      parentBriefId?: string;
    },
    @Headers('x-api-key') apiKey?: string,
  ) {
    return this.briefService.generateBrief({ ...body, apiKey });
  }

  @Get('briefs/latest')
  async getLatestBrief(
    @Query('contextType') contextType: string,
    @Query('contextId') contextId: string,
  ) {
    return this.briefService.getLatestBrief(contextType, contextId);
  }

  @Get('briefs/history')
  async getBriefHistory(
    @Query('contextType') contextType: string,
    @Query('contextId') contextId: string,
  ) {
    return this.briefService.getBriefHistory(contextType, contextId);
  }

  // ── Share & CRM Push ───────────────────────────────────────────────────────

  @Post('briefs/:briefId/share')
  async shareBrief(
    @Param('briefId') briefId: string,
    @Body() body: { expiresInHours?: number },
  ) {
    return this.briefService.shareBrief(briefId, body.expiresInHours);
  }

  @Post('briefs/:briefId/crm-push')
  async pushToCRM(
    @Param('briefId') briefId: string,
    @Body() body: { crmType?: string },
  ) {
    return this.briefService.pushToCRM(briefId, body.crmType);
  }

  // ── Templates ──────────────────────────────────────────────────────────────

  @Get('templates')
  async listTemplates(@Query('contextType') contextType?: string) {
    return this.briefService.listTemplates(contextType);
  }

  @Get('templates/:templateId')
  async getTemplate(@Param('templateId') templateId: string) {
    return this.briefService.getTemplate(templateId);
  }

  @Post('templates')
  async createTemplate(@Body() body: any) {
    return this.briefService.createTemplate(body);
  }

  @Put('templates/:templateId')
  async updateTemplate(
    @Param('templateId') templateId: string,
    @Body() body: any,
  ) {
    return this.briefService.updateTemplate(templateId, body);
  }

  @Delete('templates/:templateId')
  async deleteTemplate(@Param('templateId') templateId: string) {
    return this.briefService.deleteTemplate(templateId);
  }

  // ── Feedback ───────────────────────────────────────────────────────────────

  @Post('feedback')
  async submitFeedback(@Body() body: any) {
    return this.briefService.submitFeedback(body);
  }

  @Get('feedback/dashboard')
  async getFeedbackDashboard(
    @Query('orgId') orgId?: string,
    @Query('templateId') templateId?: string,
  ) {
    return this.briefService.getFeedbackDashboard(orgId, templateId);
  }
}
