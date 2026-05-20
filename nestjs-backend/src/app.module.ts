import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { AppController } from './app.controller';

import { ResearchModule } from './modules/research/research.module';
import { BriefModule } from './modules/brief/brief.module';
import { QueryModule } from './modules/query/query.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    EventEmitterModule.forRoot(),
    ResearchModule,
    BriefModule,
    QueryModule,
  ],
  controllers: [AppController],
})
export class AppModule {}
