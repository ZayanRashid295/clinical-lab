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
import { FeedbackService } from "./feedback.service";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { isSupport } from "../../common/utils/moderator.util";
import {
  CreateFeedbackDto,
  CreateFeedbackReplyDto,
  QueryFeedbackDto,
  UpdateFeedbackDto,
} from "./dto/feedback.dto";

@ApiTags("feedback")
@Controller("feedback")
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class FeedbackController {
  constructor(private readonly service: FeedbackService) {}

  @Get("me")
  @ApiOperation({ summary: "List my tickets" })
  myTickets(@Request() req, @Query() query: QueryFeedbackDto) {
    return this.service.list(req.user?.userId, query, false);
  }

  @Get()
  @ApiOperation({ summary: "List all tickets (admin) or my own" })
  list(@Request() req, @Query() query: QueryFeedbackDto) {
    return this.service.list(req.user?.userId, query, isSupport(req));
  }

  @Get("counts")
  @ApiOperation({ summary: "Number of tickets per status, all (admin) or my own" })
  counts(@Request() req) {
    return this.service.counts(req.user?.userId, isSupport(req));
  }

  @Post()
  @ApiOperation({ summary: "Create a feedback / support ticket" })
  create(@Request() req, @Body() dto: CreateFeedbackDto) {
    return this.service.create(req.user?.userId, dto);
  }

  @Get(":id")
  @ApiOperation({ summary: "Get a ticket with replies" })
  get(@Request() req, @Param("id") id: string) {
    return this.service.findOne(req.user?.userId, id, isSupport(req));
  }

  @Patch(":id")
  @ApiOperation({ summary: "Update a ticket" })
  update(
    @Request() req,
    @Param("id") id: string,
    @Body() dto: UpdateFeedbackDto
  ) {
    return this.service.update(req.user?.userId, id, dto, isSupport(req));
  }

  @Post(":id/replies")
  @ApiOperation({ summary: "Reply to a ticket" })
  reply(
    @Request() req,
    @Param("id") id: string,
    @Body() dto: CreateFeedbackReplyDto
  ) {
    return this.service.addReply(req.user?.userId, id, dto, isSupport(req));
  }
}
