/**
 * Query Module — NestJS Orchestration for Ask Anything
 * Covers SDD Features #11-#20
 */

import { Module } from '@nestjs/common';
import { QueryController } from './query.controller';
import { QueryService } from './query.service';
import { FastApiClientService } from '../../integrations/fastapi.client';
import { SupabaseClientService } from '../../integrations/supabase.client';
import { ConfigModule } from '@nestjs/config';

@Module({
  imports: [ConfigModule],
  controllers: [QueryController],
  providers: [QueryService, FastApiClientService, SupabaseClientService],
  exports: [QueryService],
})
export class QueryModule {}
