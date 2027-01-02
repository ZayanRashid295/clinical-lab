import { Module } from "@nestjs/common";
import { AiTutorController } from "./ai-tutor.controller";
import { AiTutorService } from "./ai-tutor.service";
import { PrismaModule } from "../../common/prisma/prisma.module";
import { ConfigModule } from "@nestjs/config";
import { BillingModule } from "../billing/billing.module";
import { AchievementsModule } from "../achievements/achievements.module";
import { AssessmentsModule } from "../assessments/assessments.module";
import { ExplanationSearchService } from "./explanation-search.service";
import { GeminiClient } from "./gemini.client";
import { StudentAnalysisService } from "./student-analysis.service";
import { TutorBrainService } from "./tutor-brain.service";

@Module({
  imports: [PrismaModule, ConfigModule, BillingModule, AchievementsModule, AssessmentsModule],
  controllers: [AiTutorController],
  providers: [
    AiTutorService,
    TutorBrainService,
    StudentAnalysisService,
    ExplanationSearchService,
    GeminiClient,
  ],
  exports: [AiTutorService],
})
export class AiTutorModule {}
