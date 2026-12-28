import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Request,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { DiscussionsService } from "./discussions.service";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import {
  CreateDiscussionDto,
  CreateReplyDto,
  QueryDiscussionDto,
  UpdateDiscussionDto,
  UpdateReplyDto,
  VoteDto,
} from "./dto/discussion.dto";

/** Staff keep discussions in order: they can pin, close and delete any of them. */
function isModerator(req: any): boolean {
  const roles: string[] = req.user?.roles ?? [];
  return ["SUPERADMIN", "ADMIN", "FACULTY"].some((role) => roles.includes(role));
}

@ApiTags("discussions")
@Controller("discussions")
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class DiscussionsController {
  constructor(private readonly service: DiscussionsService) {}

  @Get()
  @ApiOperation({ summary: "List discussions with optional filters" })
  list(@Query() query: QueryDiscussionDto) {
    return this.service.list(query);
  }

  @Get(":id")
  @ApiOperation({ summary: "Get a discussion with replies" })
  get(@Request() req, @Param("id") id: string) {
    return this.service.findOne(id, req.user?.userId);
  }

  @Post()
  @ApiOperation({ summary: "Create a discussion" })
  create(@Request() req, @Body() dto: CreateDiscussionDto) {
    return this.service.create(req.user?.userId, dto);
  }

  @Patch(":id")
  @ApiOperation({ summary: "Edit a discussion (author), pin or close it (staff)" })
  update(
    @Request() req,
    @Param("id") id: string,
    @Body() dto: UpdateDiscussionDto
  ) {
    return this.service.update(req.user?.userId, id, dto, isModerator(req));
  }

  @Delete(":id")
  @ApiOperation({ summary: "Delete a discussion (author or staff)" })
  remove(@Request() req, @Param("id") id: string) {
    return this.service.remove(req.user?.userId, id, isModerator(req));
  }

  @Post(":id/replies")
  @ApiOperation({ summary: "Reply to a discussion" })
  reply(
    @Request() req,
    @Param("id") id: string,
    @Body() dto: CreateReplyDto
  ) {
    return this.service.addReply(req.user?.userId, id, dto);
  }

  @Patch(":id/replies/:replyId")
  @ApiOperation({ summary: "Edit a reply (its author) or mark it as the answer" })
  updateReply(
    @Request() req,
    @Param("id") id: string,
    @Param("replyId") replyId: string,
    @Body() dto: UpdateReplyDto
  ) {
    return this.service.updateReply(req.user?.userId, id, replyId, dto, isModerator(req));
  }

  @Delete(":id/replies/:replyId")
  @ApiOperation({ summary: "Delete a reply (its author or staff)" })
  removeReply(
    @Request() req,
    @Param("id") id: string,
    @Param("replyId") replyId: string
  ) {
    return this.service.removeReply(req.user?.userId, id, replyId, isModerator(req));
  }

  @Post(":id/vote")
  @ApiOperation({ summary: "Vote on a discussion or take the vote back" })
  vote(@Request() req, @Param("id") id: string, @Body() dto: VoteDto) {
    return this.service.vote(req.user?.userId, id, dto);
  }
}
