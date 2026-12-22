import { Module } from "@nestjs/common";
import { QuestionBuilderController } from "./question-builder.controller";
import { QuestionBuilderService } from "./question-builder.service";
import { QuestionUploadsService } from "./question-uploads.service";
import { PrismaModule } from "../../common/prisma/prisma.module";
import { AuthModule } from "../auth/auth.module";
import { ActivityLogModule } from "../activity-log/activity-log.module";

@Module({
  imports: [PrismaModule, AuthModule, ActivityLogModule],
  controllers: [QuestionBuilderController],
  providers: [QuestionBuilderService, QuestionUploadsService],
  exports: [QuestionUploadsService],
})
export class QuestionBuilderModule {}
