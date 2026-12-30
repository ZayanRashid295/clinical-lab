import { Injectable, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { QuestionCache } from '../utils/question-cache.util';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit {
  /** Whole questions; any write to their tables empties it. */
  readonly questionCache = new QuestionCache<any>();

  async onModuleInit() {
    this.$use(async (params, next) => {
      this.questionCache.onDatabaseAction(params.model, params.action);
      return next(params);
    });
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
