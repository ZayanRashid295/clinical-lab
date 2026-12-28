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
import { AchievementsService } from "./achievements.service";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import {
  CreateAchievementDto,
  UpdateAchievementDto,
} from "./dto/achievement.dto";
import { RolesGuard } from "../auth/guards/roles.guard";
import { Roles } from "../auth/decorators/roles.decorator";

@ApiTags("achievements")
@Controller("achievements")
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class AchievementsController {
  constructor(private readonly service: AchievementsService) {}

  @Get()
  @ApiOperation({ summary: "List achievements catalog" })
  list() {
    return this.service.listAchievements();
  }

  @Get("me")
  @ApiOperation({ summary: "Get my achievements / streak / points overview" })
  me(@Request() req) {
    return this.service.getUserOverview(req.user?.userId);
  }

  @Get("me/rank")
  @ApiOperation({ summary: "Get my place on the leaderboard" })
  myRank(@Request() req) {
    return this.service.getMyRank(req.user?.userId);
  }

  @Get("leaderboard")
  @ApiOperation({ summary: "Top points earners" })
  leaderboard(@Query("limit") limit?: string) {
    const rows = Math.floor(Number(limit));
    return this.service.getLeaderboard(rows >= 1 ? Math.min(rows, 100) : 10);
  }

  // ----- admin catalog -----
  @Post()
  @UseGuards(RolesGuard)
  @Roles("ADMIN")
  @ApiOperation({ summary: "Create achievement (admin)" })
  create(@Body() dto: CreateAchievementDto) {
    return this.service.createAchievement(dto);
  }

  @Patch(":id")
  @UseGuards(RolesGuard)
  @Roles("ADMIN")
  @ApiOperation({ summary: "Update achievement (admin)" })
  update(@Param("id") id: string, @Body() dto: UpdateAchievementDto) {
    return this.service.updateAchievement(id, dto);
  }

  @Delete(":id")
  @UseGuards(RolesGuard)
  @Roles("ADMIN")
  @ApiOperation({ summary: "Delete achievement (admin)" })
  remove(@Param("id") id: string) {
    return this.service.removeAchievement(id);
  }
}
