import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Request,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { QuestionReportsService } from "./question-reports.service";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { RolesGuard } from "../auth/guards/roles.guard";
import { Roles } from "../auth/decorators/roles.decorator";
import {
  CreateQuestionReportDto,
  QueryQuestionReportsDto,
  UpdateQuestionReportDto,
} from "./dto/question-report.dto";
import { ActivityLogService } from "../activity-log/activity-log.service";
import {
  ACTIVITY_COMPONENTS,
  ACTIVITY_EVENTS,
} from "../activity-log/activity-log.constants";
import { isSupport } from "../../common/utils/moderator.util";
import { extractRequestContext } from "../../common/utils/request-context.util";

@ApiTags("question-reports")
@Controller("question-reports")
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class QuestionReportsController {
  constructor(
    private readonly service: QuestionReportsService,
    private readonly activityLogService: ActivityLogService,
  ) {}

  @Get("me")
  @ApiOperation({ summary: "List my submitted reports" })
  myReports(@Request() req, @Query() query: QueryQuestionReportsDto) {
    return this.service.list(req.user?.userId, query, false);
  }

  @Get()
  @ApiOperation({ summary: "List all reports (admin) or my own" })
  list(@Request() req, @Query() query: QueryQuestionReportsDto) {
    return this.service.list(req.user?.userId, query, isSupport(req));
  }

  @Get("counts")
  @ApiOperation({ summary: "Number of reports per status, all (admin) or my own" })
  counts(@Request() req) {
    return this.service.counts(req.user?.userId, isSupport(req));
  }

  @Get(":id")
  @ApiOperation({ summary: "Get a report" })
  get(@Request() req, @Param("id") id: string) {
    return this.service.findOne(req.user?.userId, id, isSupport(req));
  }

  @Post()
  @ApiOperation({ summary: "File a question report" })
  async create(@Request() req, @Body() dto: CreateQuestionReportDto) {
    const report = await this.service.create(req.user?.userId, dto, isSupport(req));
    const ctx = extractRequestContext(req);
    this.activityLogService.logAsync({
      userId: req.user?.userId,
      affectedUserId: req.user?.userId,
      component: ACTIVITY_COMPONENTS.QUESTION_REPORT,
      eventName: ACTIVITY_EVENTS.QUESTION_REPORT_CREATED,
      contextType: "question",
      contextId: dto.questionId,
      contextLabel: dto.reason,
      metadata: { reportId: report.id },
      ...ctx,
    });
    return report;
  }

  @Patch(":id")
  @UseGuards(RolesGuard)
  @Roles("ADMIN")
  @ApiOperation({ summary: "Update / triage a report (admin)" })
  update(
    @Request() req,
    @Param("id") id: string,
    @Body() dto: UpdateQuestionReportDto
  ) {
    return this.service.update(req.user?.userId, id, dto);
  }
}
