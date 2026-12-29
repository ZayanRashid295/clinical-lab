import {
  Controller,
  Post,
  Patch,
  Body,
  UseGuards,
  Get,
  HttpCode,
  Request,
} from "@nestjs/common";
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
} from "@nestjs/swagger";
import { AuthService } from "./auth.service";
import { LoginDto } from "./dto/login.dto";
import { RegisterDto } from "./dto/register.dto";
import { JwtAuthGuard } from "./guards/jwt-auth.guard";
import { PatchUiPreferencesDto } from "./dto/patch-ui-preferences.dto";
import { ChangePasswordDto } from "./dto/change-password.dto";
import { UsersService } from "../users/users.service";
import { UpdateOwnProfileDto } from "../users/dto/update-own-profile.dto";
import { ActivityLogService } from "../activity-log/activity-log.service";
import {
  ACTIVITY_COMPONENTS,
  ACTIVITY_EVENTS,
} from "../activity-log/activity-log.constants";
import { extractRequestContext } from "../../common/utils/request-context.util";
import { LoginRateLimitGuard } from "./guards/login-rate-limit.guard";

@ApiTags("auth")
@Controller("auth")
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly usersService: UsersService,
    private readonly activityLogService: ActivityLogService,
  ) {}

  @Post("register")
  @UseGuards(LoginRateLimitGuard)
  @ApiOperation({ summary: "Register a new user" })
  @ApiResponse({ status: 201, description: "User successfully registered" })
  @ApiResponse({ status: 400, description: "Bad request" })
  async register(@Request() req, @Body() registerDto: RegisterDto) {
    const user = await this.authService.register(registerDto);
    const ctx = extractRequestContext(req);
    this.activityLogService.logAsync({
      userId: user.id,
      affectedUserId: user.id,
      component: ACTIVITY_COMPONENTS.AUTH,
      eventName: ACTIVITY_EVENTS.USER_REGISTERED,
      contextType: "user",
      contextId: user.id,
      contextLabel: `${user.firstName} ${user.lastName}`,
      ...ctx,
    });
    return user;
  }

  @Post("login")
  @UseGuards(LoginRateLimitGuard)
  @ApiOperation({ summary: "Login user" })
  @ApiResponse({ status: 200, description: "User successfully logged in" })
  @ApiResponse({ status: 401, description: "Invalid credentials" })
  async login(@Request() req, @Body() loginDto: LoginDto) {
    const result = await this.authService.login(loginDto);
    LoginRateLimitGuard.clearEmail(LoginRateLimitGuard.routeKey(req), loginDto.email ?? "");
    const ctx = extractRequestContext(req);
    const user = result.user as { id: string; firstName?: string; lastName?: string };
    this.activityLogService.logAsync({
      userId: user.id,
      affectedUserId: user.id,
      component: ACTIVITY_COMPONENTS.AUTH,
      eventName: ACTIVITY_EVENTS.USER_LOGGED_IN,
      contextType: "user",
      contextId: user.id,
      contextLabel: `${user.firstName ?? ""} ${user.lastName ?? ""}`.trim(),
      ...ctx,
    });
    return result;
  }

  @Get("profile")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Get user profile" })
  @ApiResponse({
    status: 200,
    description: "User profile retrieved successfully",
  })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async getProfile(@Request() req) {
    return this.authService.findUserById(req.user.userId);
  }

  @Get("profile/ui-preferences")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Get persisted UI preferences" })
  @ApiResponse({ status: 200, description: "UI preferences" })
  async getUiPreferences(@Request() req) {
    const prefs = await this.authService.getUiPreferences(req.user.userId);
    return prefs ?? {};
  }

  @Patch("profile/ui-preferences")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Update persisted UI preferences" })
  @ApiResponse({ status: 200, description: "Updated UI preferences" })
  async patchUiPreferences(
    @Request() req,
    @Body() dto: PatchUiPreferencesDto,
  ) {
    return this.authService.patchUiPreferences(req.user.userId, dto);
  }

  @Patch("profile")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: "Update own profile",
    description:
      "Update first name, last name, email, or phone for the authenticated user. A new email needs the current password.",
  })
  @ApiResponse({ status: 200, description: "Profile updated" })
  @ApiResponse({ status: 400, description: "Invalid input" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  @ApiResponse({ status: 409, description: "Email or phone already in use" })
  async updateOwnProfile(
    @Request() req,
    @Body() dto: UpdateOwnProfileDto
  ) {
    const updated = await this.usersService.updateOwnProfile(req.user.userId, dto);
    const ctx = extractRequestContext(req);
    this.activityLogService.logAsync({
      userId: req.user.userId,
      affectedUserId: req.user.userId,
      component: ACTIVITY_COMPONENTS.AUTH,
      eventName: ACTIVITY_EVENTS.PROFILE_UPDATED,
      contextType: "user",
      contextId: req.user.userId,
      contextLabel: updated.email,
      // Lets an administrator give an account back to its owner.
      ...(updated.email !== req.user.email && { metadata: { previousEmail: req.user.email } }),
      ...ctx,
    });
    return updated;
  }

  @Post("change-password")
  @HttpCode(200)
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Change own password; ends all other sign-ins" })
  @ApiResponse({ status: 200, description: "Password changed, new token returned" })
  @ApiResponse({ status: 400, description: "Wrong current password or weak new one" })
  @ApiResponse({ status: 429, description: "Too many attempts" })
  async changePassword(@Request() req, @Body() dto: ChangePasswordDto) {
    const userId = req.user.userId;
    LoginRateLimitGuard.countAttempt("change-password", userId);
    const result = await this.authService.changePassword(userId, dto);
    LoginRateLimitGuard.clearEmail("change-password", userId);
    this.activityLogService.logAsync({
      userId,
      affectedUserId: userId,
      component: ACTIVITY_COMPONENTS.AUTH,
      eventName: ACTIVITY_EVENTS.PASSWORD_CHANGED,
      contextType: "user",
      contextId: userId,
      contextLabel: req.user.email,
      ...extractRequestContext(req),
    });
    return result;
  }

  @Post("logout")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Logout user" })
  @ApiResponse({ status: 200, description: "User successfully logged out" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async logout(@Request() req) {
    const authHeader = req.headers.authorization;
    const token = authHeader && authHeader.split(" ")[1];

    const result = await this.authService.logout(req.user.userId, token);
    const ctx = extractRequestContext(req);
    this.activityLogService.logAsync({
      userId: req.user.userId,
      affectedUserId: req.user.userId,
      component: ACTIVITY_COMPONENTS.AUTH,
      eventName: ACTIVITY_EVENTS.USER_LOGGED_OUT,
      contextType: "user",
      contextId: req.user.userId,
      ...ctx,
    });
    return result;
  }
}
