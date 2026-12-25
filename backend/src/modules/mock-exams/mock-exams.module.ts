import { Module } from "@nestjs/common";
import { MockExamsController } from "./mock-exams.controller";
import { MockExamsService } from "./mock-exams.service";
import { NotificationsModule } from "../notifications/notifications.module";
import { AssessmentsModule } from "../assessments/assessments.module";
import { BillingModule } from "../billing/billing.module";

@Module({
  imports: [NotificationsModule, AssessmentsModule, BillingModule],
  controllers: [MockExamsController],
  providers: [MockExamsService],
  exports: [MockExamsService],
})
export class MockExamsModule {}
