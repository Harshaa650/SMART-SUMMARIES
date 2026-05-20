/**
 * Query Controller — REST API for Ask Anything
 */

import { Controller, Post, Get, Delete, Body, Query, Param, Headers } from '@nestjs/common';
import { QueryService } from './query.service';

@Controller('api/v1/query')
export class QueryController {
  constructor(private readonly queryService: QueryService) {}

  @Post('ask')
  async askAnything(
    @Body() body: {
      question: string;
      contextType?: string;
      contextId?: string;
      sessionId?: string;
      chunks?: any[];
      crmData?: Record<string, any>;
      emailData?: any[];
      orgId?: string;
      userId?: string;
    },
    @Headers('x-api-key') apiKey?: string,
  ) {
    return this.queryService.askAnything({ ...body, apiKey });
  }

  @Post('escalate')
  async escalateToResearch(
    @Body() body: {
      sessionId: string;
      question?: string;
      contextType?: string;
      contextId?: string;
      scope?: string;
      periodDays?: number;
    },
  ) {
    return this.queryService.escalateToResearch(body);
  }

  @Get('sessions')
  async getSessions(@Query('userId') userId?: string) {
    return this.queryService.getSessions(userId);
  }
}
