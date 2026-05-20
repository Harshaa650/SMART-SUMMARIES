/**
 * Research Controller — REST API for Deep Researcher
 */

import { Controller, Post, Get, Body, Param, Query, Headers } from '@nestjs/common';
import { ResearchService } from './research.service';

@Controller('api/v1/research')
export class ResearchController {
  constructor(private readonly researchService: ResearchService) {}

  @Post('submit')
  async submitResearch(
    @Body() body: {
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
    },
    @Headers('x-api-key') apiKey?: string,
  ) {
    return this.researchService.submitResearch({ ...body, apiKey });
  }

  @Get('status/:jobId')
  async getStatus(@Param('jobId') jobId: string) {
    return this.researchService.getStatus(jobId);
  }

  @Get('report/:jobId')
  async getReport(@Param('jobId') jobId: string) {
    return this.researchService.getReport(jobId);
  }

  @Post('cancel/:jobId')
  async cancelResearch(@Param('jobId') jobId: string) {
    return this.researchService.cancelResearch(jobId);
  }

  @Get('history')
  async getHistory(
    @Query('userId') userId?: string,
    @Query('limit') limit?: number,
  ) {
    return this.researchService.getHistory(userId, limit ? Number(limit) : undefined);
  }
}
