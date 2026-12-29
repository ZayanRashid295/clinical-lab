import {
  Injectable,
  UnauthorizedException,
  BadRequestException,
  ConflictException,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../../common/prisma/prisma.service";
import * as bcrypt from "bcryptjs";
import { LoginDto } from "./dto/login.dto";
import { RegisterDto } from "./dto/register.dto";
import { TokenBlacklistService } from "./token-blacklist.service";
import { NotificationsService } from "../notifications/notifications.service";
import { InstitutionService } from "../institution/institution.service";
import { StudentActivityType } from "@prisma/client";
import { PatchUiPreferencesDto } from "./dto/patch-ui-preferences.dto";
import { ChangePasswordDto } from "./dto/change-password.dto";
import { EMAIL_SELF_CHANGED } from "../../common/utils/email-origin.util";
import { passwordStamp } from "../../common/utils/password-stamp.util";

@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
    private tokenBlacklistService: TokenBlacklistService,
    private notifications: NotificationsService,
    private institutionService: InstitutionService,
  ) {}

  private async ensureStudentRole(userId: string) {
    const studentRole = await this.prisma.role.findUnique({
      where: { name: "STUDENT" },
    });
    if (!studentRole) return;
    const hasRole = await this.prisma.userRole.findFirst({
      where: { userId, roleId: studentRole.id },
    });
    if (!hasRole) {
      await this.prisma.userRole.create({
        data: { userId, roleId: studentRole.id },
      });
    }
  }

  private async shouldAutoLinkInstitution(userId: string): Promise<boolean> {
    const faculty = await this.prisma.facultyProfile.findUnique({
      where: { userId },
    });
    if (faculty) return false;

    const userRoles = await this.prisma.userRole.findMany({
      where: { userId },
      include: { role: true },
    });
    const names = userRoles.map((ur) => ur.role.name);
    return !names.some((n) =>
      ["FACULTY", "INSTITUTION_MANAGER", "SUPERADMIN", "ADMIN"].includes(n),
    );
  }

  private async linkInstitutionForUser(userId: string, email: string) {
    if (!(await this.shouldAutoLinkInstitution(userId))) return;
    const settings = await this.prisma.userSettings.findUnique({
      where: { userId },
      select: { privacySettings: true },
    });
    const privacy = settings?.privacySettings as Prisma.JsonObject | undefined;
    if (!privacy?.[EMAIL_SELF_CHANGED]) {
      await this.institutionService.resolveMemberForUser(userId, email);
    }
    await this.institutionService.recordActivity(
      userId,
      StudentActivityType.LOGIN,
      "Signed in",
    );
  }

  async validateUser(email: string, password: string): Promise<any> {
    const user = await this.prisma.user.findUnique({
      where: { email },
    });

    if (user && (await bcrypt.compare(password, user.password))) {
      const { password, ...result } = user;
      return result;
    }
    return null;
  }

  async login(loginDto: LoginDto) {
    const email = loginDto.email.trim().toLowerCase();
    const user = await this.validateUser(email, loginDto.password);
    if (!user) {
      throw new UnauthorizedException("Invalid credentials");
    }

    await this.linkInstitutionForUser(user.id, email);

    return this.openSession(user);
  }

  /** A new sign-in token plus the user it belongs to. */
  private async openSession(user: { id: string; email: string }) {
    // Get user with access information
    const userWithAccess = await this.getUserWithAccess(user.id);
    const { password } = await this.prisma.user.findUniqueOrThrow({
      where: { id: user.id },
      select: { password: true },
    });

    // Extract roles and permissions for JWT payload
    const roles = userWithAccess?.roles || [];
    const permissions = userWithAccess?.permissions || [];

    const payload = {
      email: user.email,
      sub: user.id,
      roles: roles,
      permissions: permissions,
      pv: passwordStamp(password),
    };

    return {
      access_token: this.jwtService.sign(payload),
      user: userWithAccess || user,
    };
  }

  async register(registerDto: RegisterDto) {
    const email = registerDto.email.trim().toLowerCase();
    if (!this.isValidEmail(email)) {
      throw new BadRequestException("Invalid email format");
    }

    if (!this.isValidPassword(registerDto.password)) {
      throw new BadRequestException(
        "Password must be at least 8 characters and include at least one letter and one number"
      );
    }

    const existingUser = await this.prisma.user.findUnique({
      where: { email },
    });

    if (existingUser) {
      throw new ConflictException("An account with this email already exists");
    }

    const hashedPassword = await bcrypt.hash(registerDto.password, 10);
    const phoneTrimmed = registerDto.phone?.trim() || undefined;

    if (phoneTrimmed) {
      const existingPhone = await this.prisma.user.findFirst({
        where: { phone: phoneTrimmed },
      });
      if (existingPhone) {
        throw new ConflictException("An account with this phone number already exists");
      }
    }

    let user;
    try {
      user = await this.prisma.user.create({
        data: {
          email,
          firstName: registerDto.firstName.trim(),
          lastName: registerDto.lastName.trim(),
          password: hashedPassword,
          ...(phoneTrimmed ? { phone: phoneTrimmed } : {}),
        },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        const target = Array.isArray(error.meta?.target)
          ? error.meta.target.join(",")
          : String(error.meta?.target ?? "");

        if (target.includes("email")) {
          throw new ConflictException("An account with this email already exists");
        }
        if (target.includes("phone")) {
          throw new ConflictException("An account with this phone number already exists");
        }
        throw new ConflictException("An account with these details already exists");
      }
      throw error;
    }

    await this.ensureStudentRole(user.id);
    await this.linkInstitutionForUser(user.id, email);

    void this.notifications
      .emit({
        userId: user.id,
        type: "WELCOME",
        title: `Welcome, ${user.firstName}!`,
        message:
          "Your account is ready. Start with a practice test, set a goal, or join a study group.",
        data: { route: "/study" },
      })
      .catch(() => undefined);

    const { password, ...result } = user;
    return result;
  }

  /**
   * Changes the password of the signed-in user. Every other sign-in ends; this device
   * gets a new token. A wrong current password is a 400, because a 401 signs the app out.
   */
  async changePassword(userId: string, dto: ChangePasswordDto) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, password: true },
    });
    if (!user || !(await bcrypt.compare(dto.currentPassword, user.password))) {
      throw new BadRequestException("Your current password isn’t right");
    }
    if (dto.newPassword === dto.currentPassword) {
      throw new BadRequestException("Choose a password that differs from the current one");
    }

    await this.prisma.user.update({
      where: { id: userId },
      data: { password: await bcrypt.hash(dto.newPassword, 10) },
    });
    const { access_token } = await this.openSession(user);
    return { access_token };
  }

  private isValidEmail(email: string): boolean {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  }

  private isValidPassword(password: string): boolean {
    // At least 8 characters, one letter, one number
    const passwordRegex = /^(?=.*[A-Za-z])(?=.*\d)[A-Za-z\d@$!%*#?&]{8,}$/;
    return passwordRegex.test(password);
  }

  /** Loads a user with roles and permissions. The password hash is never returned. */
  async findUserById(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      include: {
        userSettings: true,
        roles: {
          include: {
            role: {
              include: {
                permissions: {
                  include: {
                    permission: true,
                  },
                },
              },
            },
          },
        },
        permissions: {
          include: {
            permission: true,
          },
        },
      },
    });
    if (!user) return user;
    const { password: _password, ...safeUser } = user;
    return safeUser;
  }

  /**
   * Get user with all access information (roles, permissions)
   */
  async getUserWithAccess(userId: string) {
    const user = await this.findUserById(userId);
    if (!user) {
      return null;
    }

    // Extract role names
    const roles = user.roles?.map((ur) => {
      // ur is a UserRole object with { role: Role }
      if (ur && typeof ur === 'object' && 'role' in ur) {
        return ur.role?.name;
      }
      return null;
    }).filter(Boolean) as string[] || [];

    // Extract permissions from roles
    const rolePermissions = new Set<string>();
    user.roles?.forEach((ur) => {
      if (ur && typeof ur === 'object' && 'role' in ur) {
        const role = ur.role;
        if (role?.permissions) {
          role.permissions.forEach((rp: any) => {
            if (rp && typeof rp === 'object' && 'permission' in rp) {
              const permission = rp.permission;
              if (permission?.name) {
                rolePermissions.add(permission.name);
              }
            }
          });
        }
      }
    });

    // Extract direct user permissions
    const userPermissions = user.permissions?.map((up) => {
      if (up && typeof up === 'object' && 'permission' in up) {
        return up.permission?.name;
      }
      return null;
    }).filter(Boolean) as string[] || [];

    // Combine all permissions
    const allPermissions = Array.from(
      new Set([...Array.from(rolePermissions), ...userPermissions])
    );

    return {
      ...user,
      roles: roles,
      permissions: allPermissions,
    };
  }

  /**
   * Check if user has a specific permission
   */
  async userHasPermission(userId: string, permission: string): Promise<boolean> {
    const userWithAccess = await this.getUserWithAccess(userId);
    if (!userWithAccess) {
      return false;
    }
    return userWithAccess.permissions.includes(permission);
  }

  /**
   * Check if user has a specific role
   */
  async userHasRole(userId: string, role: string): Promise<boolean> {
    const userWithAccess = await this.getUserWithAccess(userId);
    if (!userWithAccess) {
      return false;
    }
    return userWithAccess.roles.includes(role);
  }

  async getUiPreferences(userId: string) {
    const row = await this.prisma.userSettings.findUnique({
      where: { userId },
      select: {
        uiTheme: true,
        uiColorScheme: true,
        uiMenuLayout: true,
        uiMenuStyle: true,
        uiFontSize: true,
        uiTypographyPreset: true,
      },
    });
    return row;
  }

  async patchUiPreferences(userId: string, dto: PatchUiPreferencesDto) {
    const updateData: Record<string, string> = {};
    if (dto.uiTheme !== undefined) updateData.uiTheme = dto.uiTheme;
    if (dto.uiColorScheme !== undefined) updateData.uiColorScheme = dto.uiColorScheme;
    if (dto.uiMenuLayout !== undefined) updateData.uiMenuLayout = dto.uiMenuLayout;
    if (dto.uiMenuStyle !== undefined) updateData.uiMenuStyle = dto.uiMenuStyle;
    if (dto.uiFontSize !== undefined) updateData.uiFontSize = dto.uiFontSize;
    if (dto.uiTypographyPreset !== undefined) {
      updateData.uiTypographyPreset = dto.uiTypographyPreset;
    }

    if (Object.keys(updateData).length === 0) {
      return (await this.getUiPreferences(userId)) ?? {};
    }

    return this.prisma.userSettings.upsert({
      where: { userId },
      create: {
        userId,
        language: "en",
        timezone: "UTC",
        notifications: {},
        privacySettings: {},
        uiTheme: dto.uiTheme ?? "light",
        uiColorScheme: dto.uiColorScheme ?? "emerald",
        uiMenuLayout: dto.uiMenuLayout ?? "vertical",
        uiMenuStyle: dto.uiMenuStyle ?? "sidebar",
        uiFontSize: dto.uiFontSize ?? "medium",
        uiTypographyPreset: dto.uiTypographyPreset ?? "system",
      },
      update: updateData,
      select: {
        uiTheme: true,
        uiColorScheme: true,
        uiMenuLayout: true,
        uiMenuStyle: true,
        uiFontSize: true,
        uiTypographyPreset: true,
      },
    });
  }

  async logout(userId: string, token?: string) {
    try {
      // Add token to blacklist if provided
      if (token) {
        this.tokenBlacklistService.addToBlacklist(token);
      }

      // Update user's last logout time
      await this.prisma.user.update({
        where: { id: userId },
        data: {
          updatedAt: new Date(),
        },
      });

      return {
        message: "User successfully logged out",
        timestamp: new Date().toISOString(),
        blacklisted: !!token,
      };
    } catch (error) {
      // Even if there's an error updating the user, we should still return success
      // because the client-side token will be removed regardless
      return {
        message: "User successfully logged out",
        timestamp: new Date().toISOString(),
        blacklisted: !!token,
      };
    }
  }
}
