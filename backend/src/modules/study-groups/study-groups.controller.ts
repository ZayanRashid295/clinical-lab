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
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { isModerator } from "../../common/utils/moderator.util";
import { StudyGroupsService } from "./study-groups.service";
import {
  CreateGroupPostDto,
  CreateStudyGroupDto,
  JoinByCodeDto,
  QueryGroupPostsDto,
  QueryStudyGroupsDto,
  TransferOwnershipDto,
  UpdateGroupPostDto,
  UpdateStudyGroupDto,
} from "./dto/study-group.dto";

@ApiTags("study-groups")
@Controller("study-groups")
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class StudyGroupsController {
  constructor(private readonly service: StudyGroupsService) {}

  @Get()
  @ApiOperation({ summary: "Browse public study groups (or my groups)" })
  list(@Request() req, @Query() query: QueryStudyGroupsDto) {
    return this.service.list(req.user?.userId, query);
  }

  @Post()
  @ApiOperation({ summary: "Create a study group" })
  create(@Request() req, @Body() dto: CreateStudyGroupDto) {
    return this.service.create(req.user?.userId, dto);
  }

  @Post("join-code")
  @ApiOperation({ summary: "Join a private group with an invite code" })
  joinCode(@Request() req, @Body() dto: JoinByCodeDto) {
    return this.service.joinByCode(req.user?.userId, dto.inviteCode);
  }

  @Get(":id")
  @ApiOperation({ summary: "Get group with members + recent posts" })
  get(@Request() req, @Param("id") id: string) {
    return this.service.findOne(req.user?.userId, id);
  }

  @Patch(":id")
  @ApiOperation({ summary: "Update group (owner only)" })
  update(
    @Request() req,
    @Param("id") id: string,
    @Body() dto: UpdateStudyGroupDto
  ) {
    return this.service.update(req.user?.userId, id, dto);
  }

  @Delete(":id")
  @ApiOperation({ summary: "Delete group (owner, or staff for an open group)" })
  remove(@Request() req, @Param("id") id: string) {
    return this.service.remove(req.user?.userId, id, isModerator(req));
  }

  @Post(":id/join")
  @ApiOperation({ summary: "Join a public group" })
  join(@Request() req, @Param("id") id: string) {
    return this.service.join(req.user?.userId, id);
  }

  @Post(":id/leave")
  @ApiOperation({ summary: "Leave a group" })
  leave(@Request() req, @Param("id") id: string) {
    return this.service.leave(req.user?.userId, id);
  }

  @Delete(":id/members/:userId")
  @ApiOperation({ summary: "Remove a member (owner only)" })
  removeMember(
    @Request() req,
    @Param("id") id: string,
    @Param("userId") memberUserId: string
  ) {
    return this.service.removeMember(req.user?.userId, id, memberUserId);
  }

  @Post(":id/invite-code")
  @ApiOperation({ summary: "Replace the invite code (owner only)" })
  renewInviteCode(@Request() req, @Param("id") id: string) {
    return this.service.renewInviteCode(req.user?.userId, id);
  }

  @Post(":id/read")
  @ApiOperation({ summary: "Mark my notifications about this group as read" })
  markRead(@Request() req, @Param("id") id: string) {
    return this.service.markRead(req.user?.userId, id);
  }

  @Post(":id/transfer-ownership")
  @ApiOperation({ summary: "Transfer group ownership to another member (owner only)" })
  transferOwnership(
    @Request() req,
    @Param("id") id: string,
    @Body() dto: TransferOwnershipDto
  ) {
    return this.service.transferOwnership(
      req.user?.userId,
      id,
      dto.newOwnerUserId
    );
  }

  @Get(":id/posts")
  @ApiOperation({ summary: "List posts in a group, newest first" })
  posts(@Request() req, @Param("id") id: string, @Query() query: QueryGroupPostsDto) {
    return this.service.listPosts(req.user?.userId, id, query.before);
  }

  @Patch(":id/posts/:postId")
  @ApiOperation({ summary: "Edit a post (its author) or pin it (owner of the group)" })
  updatePost(
    @Request() req,
    @Param("id") id: string,
    @Param("postId") postId: string,
    @Body() dto: UpdateGroupPostDto
  ) {
    return this.service.updatePost(req.user?.userId, id, postId, dto);
  }

  @Delete(":id/posts/:postId")
  @ApiOperation({ summary: "Delete a post (its author, the owner, or staff in an open group)" })
  removePost(
    @Request() req,
    @Param("id") id: string,
    @Param("postId") postId: string
  ) {
    return this.service.removePost(req.user?.userId, id, postId, isModerator(req));
  }

  @Post(":id/posts")
  @ApiOperation({ summary: "Create a post in a group" })
  createPost(
    @Request() req,
    @Param("id") id: string,
    @Body() dto: CreateGroupPostDto
  ) {
    return this.service.createPost(req.user?.userId, id, dto);
  }
}
