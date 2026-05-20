/**
 * Brief Module — NestJS Orchestration Layer
 * Covers SDD Features #1-#10 (AI Smart Summaries)
 * 
 * Features:
 * #1  Brief Generation Engine
 * #2  Template Management Service
 * #3  Multi-Source Data Aggregator (via data passed from frontend)
 * #4  Scope & Period Resolver
 * #5  Source Citation Linker (delegated to FastAPI)
 * #6  Role-Based Section Filter (simplified)
 * #7  Brief Persistence & History Store
 * #8  CRM Push Integration (stub)
 * #9  Brief Share & Permission Service
 * #10 Feedback & Flag Storage
 */

import { Module } from '@nestjs/common';
import { BriefController } from './brief.controller';
import { BriefService } from './brief.service';
import { FastApiClientService } from '../../integrations/fastapi.client';
import { SupabaseClientService } from '../../integrations/supabase.client';
import { ConfigModule } from '@nestjs/config';

@Module({
  imports: [ConfigModule],
  controllers: [BriefController],
  providers: [BriefService, FastApiClientService, SupabaseClientService],
  exports: [BriefService],
})
export class BriefModule {}
