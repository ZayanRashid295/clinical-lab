import {
  ForbiddenException,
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
  UpdateQuestionReportDto,
} from "./dto/question-report.dto";
import { ActivityLogService } from "../activity-log/activity-log.service";
import {
  ACTIVITY_COMPONENTS,
  ACTIVITY_EVENTS,
} from "../activity-log/activity-log.constants";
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
  myReports(@Request() req) {
    return this.service.listMy(req.user?.userId);
  }

  @Get()
  @UseGuards(RolesGuard)
  @Roles("ADMIN")
  @ApiOperation({ summary: "List all reports (admin)" })
  list(
    @Query("status") status?: string,
    @Query("questionId") questionId?: string
  ) {
    return this.service.listAll({ status, questionId });
  }

  @Get(":id")
  @ApiOperation({ summary: "Get a report" })
  async get(@Request() req, @Param("id") id: string) {
    const report: any = await this.service.findOne(id);
    const roles: string[] = req.user?.roles ?? [];
    const isStaff = roles.includes("ADMIN") || roles.includes("SUPERADMIN");
    if (!isStaff && report?.reporterId !== req.user?.userId) {
      throw new ForbiddenException("You can only view your own reports");
    }
    return report;
  }

  @Post()
  @ApiOperation({ summary: "File a question report" })
  async create(@Request() req, @Body() dto: CreateQuestionReportDto) {
    const report = await this.service.create(req.user?.userId, dto);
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
