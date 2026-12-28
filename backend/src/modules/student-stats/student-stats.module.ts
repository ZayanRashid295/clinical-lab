import { Module } from "@nestjs/common";
import { AssessmentsModule } from "../assessments/assessments.module";
import { StudentStatsController } from "./student-stats.controller";
import { StudentStatsService } from "./student-stats.service";

@Module({
  imports: [AssessmentsModule],
  controllers: [StudentStatsController],
  providers: [StudentStatsService],
  exports: [StudentStatsService],
})
export class StudentStatsModule {}
