import {
  Injectable,
  BadRequestException,
  ConflictException,
} from "@nestjs/common";
import { PrismaService } from "../../common/prisma/prisma.service";
import { CreateUserDto } from "./dto/create-user.dto";
import { QueryUserDto } from "./dto/query-user.dto";
import { UpdateOwnProfileDto } from "./dto/update-own-profile.dto";
import { LoginRateLimitGuard } from "../auth/guards/login-rate-limit.guard";
import { EMAIL_SELF_CHANGED } from "../../common/utils/email-origin.util";
import { Prisma } from "@prisma/client";
import * as bcrypt from "bcryptjs";

@Injectable()
export class UsersService {
  constructor(private prisma: PrismaService) {}

  async findAll(query: QueryUserDto) {
    try {
      const {
        search,
        status,
        role,
        dateFrom,
        dateTo,
        page = 1,
        limit = 10,
        sortBy = "createdAt",
        sortOrder = "desc",
      } = query;


      // Build where clause
      const where: any = {};

      // Search filter
      if (search) {
        where.OR = [
          { email: { contains: search } },
          { firstName: { contains: search } },
          { lastName: { contains: search } },
        ];
      }

      // Status filter
      if (status) {
        where.isActive = status === "ACTIVE";
      }

      // Role filter
      if (role) {
        where.roles = {
          some: {
            role: {
              name: role,
            },
          },
        };
      }

      // Date range filter
      if (dateFrom || dateTo) {
        where.createdAt = {};
        if (dateFrom) {
          where.createdAt.gte = new Date(dateFrom);
        }
        if (dateTo) {
          where.createdAt.lte = new Date(dateTo);
        }
      }

      // Calculate pagination
      const skip = (page - 1) * limit;

      // Get total count for pagination
      const total = await this.prisma.user.count({ where });

      // Handle special sorting cases
      let orderBy: any = {};
      let needsApplicationSorting = false;

      if (sortBy === "role") {
        // Need to sort by role name after fetching (application-level sorting)
        needsApplicationSorting = true;
        // Fetch without orderBy first, we'll sort in memory
        orderBy = undefined;
      } else if (sortBy === "isActive") {
        // Sort by isActive field
        orderBy = {
          isActive: sortOrder,
        };
      } else {
        // Standard sorting
        orderBy = {
          [sortBy]: sortOrder,
        };
      }

      // Get users with pagination and sorting
      let users = await this.prisma.user.findMany({
        where,
        select: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
          phone: true,
          avatar: true,
          isActive: true,
          createdAt: true,
          updatedAt: true,
          roles: {
            include: {
              role: true,
            },
          },
        },
        ...(orderBy && { orderBy }),
      });

      // Handle role sorting at application level
      if (needsApplicationSorting) {
        users = users.sort((a, b) => {
          const roleA = a.roles?.[0]?.role?.name || "";
          const roleB = b.roles?.[0]?.role?.name || "";

          if (sortOrder === "asc") {
            return roleA.localeCompare(roleB);
          } else {
            return roleB.localeCompare(roleA);
          }
        });

        // Apply pagination after sorting
        users = users.slice(skip, skip + limit);
      }

      // Calculate total pages
      const totalPages = Math.ceil(total / limit);

      return {
        data: users,
        pagination: {
          page,
          limit,
          total,
          totalPages,
        },
      };
    } catch (error) {
      console.error("Error in findAll:", error);
      throw error;
    }
  }

  async findOne(id: string) {
    return this.prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        avatar: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
        userSettings: true,
        roles: {
          include: {
            role: true,
          },
        },
      },
    });
  }

  /**
   * Self-service profile update (any authenticated user). Restricted fields only.
   */
  /** The own profile. A new e-mail address signs the user in from now on, so it needs the password. */
  async updateOwnProfile(userId: string, dto: UpdateOwnProfileDto) {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { email: true, phone: true, password: true, userSettings: true },
    });
    const data: Prisma.UserUpdateInput = {};

    if (dto.firstName !== undefined) {
      data.firstName = dto.firstName.trim();
      if (!data.firstName) throw new BadRequestException("Enter your first name");
    }
    if (dto.lastName !== undefined) {
      data.lastName = dto.lastName.trim();
      if (!data.lastName) throw new BadRequestException("Enter your last name");
    }

    const phone = dto.phone?.trim() || null;
    if (dto.phone !== undefined && phone !== user.phone) {
      data.phone = phone && (await this.freePhone(phone, userId));
    }

    const email = dto.email?.trim().toLowerCase();
    const newEmail = email !== undefined && email !== user.email;
    if (newEmail) {
      if (!dto.currentPassword) {
        throw new BadRequestException("Enter your password to change your e-mail address");
      }
      // Shares its count with changing the password: both check the same secret.
      LoginRateLimitGuard.countAttempt("change-password", userId);
      if (!(await bcrypt.compare(dto.currentPassword, user.password))) {
        throw new BadRequestException("Your password isn’t right");
      }
      LoginRateLimitGuard.clearEmail("change-password", userId);
      if (await this.prisma.user.findUnique({ where: { email }, select: { id: true } })) {
        throw new ConflictException("That e-mail address is already in use");
      }
      data.email = email;
      data.emailVerifiedAt = null;
      data.emailConfirmSentAt = null;
      // Nobody has confirmed this address, so it must not open an institution's door.
      const privacySettings = {
        ...(user.userSettings?.privacySettings as Prisma.JsonObject | undefined),
        [EMAIL_SELF_CHANGED]: true,
      };
      data.userSettings = { upsert: { create: { privacySettings }, update: { privacySettings } } };
    }

    try {
      return await this.prisma.user.update({
        where: { id: userId },
        data,
        select: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
          phone: true,
          avatar: true,
          isActive: true,
          createdAt: true,
          updatedAt: true,
        },
      });
    } catch (e) {
      // Someone else took it at the same moment.
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
        throw new ConflictException("That e-mail address or phone number is already in use");
      }
      throw e;
    }
  }

  /** The number without spaces, dashes and brackets, if it is valid and nobody else has it. */
  private async freePhone(input: string, userId: string): Promise<string> {
    const phone = input.replace(/[\s\-().]/g, "");
    if (!/^\+?\d{10,15}$/.test(phone)) {
      throw new BadRequestException("Enter a valid phone number, with 10 to 15 digits");
    }
    // Older numbers are stored the way they were typed.
    const taken = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT id FROM users
      WHERE id <> ${userId} AND phone IS NOT NULL
        AND REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(phone, ' ', ''), '-', ''), '(', ''), ')', ''), '.', '') = ${phone}
      LIMIT 1`;
    if (taken.length > 0) {
      throw new ConflictException("That phone number is already in use");
    }
    return phone;
  }

  async update(id: string, updateData: any) {
    // Validate email format if provided
    if (updateData.email && !this.isValidEmail(updateData.email)) {
      throw new Error("Invalid email format");
    }

    // Validate phone format if provided
    if (updateData.phone && !this.isValidPhone(updateData.phone)) {
      throw new Error("Invalid phone format");
    }

    // An address set by an administrator counts as confirmed again.
    if (updateData.email) {
      const before = await this.prisma.user.findUnique({
        where: { id },
        select: { email: true, userSettings: { select: { privacySettings: true } } },
      });
      if (before && before.email !== updateData.email) {
        updateData = { ...updateData, emailVerifiedAt: null, emailConfirmSentAt: null };
      }
      if (before?.userSettings && before.email !== updateData.email) {
        const { [EMAIL_SELF_CHANGED]: _self, ...privacySettings } = (before.userSettings
          .privacySettings ?? {}) as Prisma.JsonObject;
        await this.prisma.userSettings.update({ where: { userId: id }, data: { privacySettings } });
      }
    }

    return this.prisma.user.update({
      where: { id },
      data: updateData,
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        avatar: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
      },
    });
  }

  private isValidEmail(email: string): boolean {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  }

  private isValidPhone(phone: string): boolean {
    const phoneRegex = /^\+?[\d\s\-\(\)]{10,}$/;
    return phoneRegex.test(phone);
  }

  async remove(id: string) {
    return this.prisma.user.update({
      where: { id },
      data: { isActive: false },
    });
  }

  async getStats() {
    const total = await this.prisma.user.count();
    const active = await this.prisma.user.count({
      where: { isActive: true },
    });
    const inactive = await this.prisma.user.count({
      where: { isActive: false },
    });

    // For now, we'll set pending to 0 since we don't have a pending status in the schema
    // You can modify this based on your business logic
    const pending = 0;

    return {
      total,
      active,
      inactive,
      pending,
    };
  }

  async create(createUserDto: CreateUserDto) {
    // Validate email format if provided
    if (createUserDto.email && !this.isValidEmail(createUserDto.email)) {
      throw new Error("Invalid email format");
    }

    // Validate phone format if provided
    if (createUserDto.phone && !this.isValidPhone(createUserDto.phone)) {
      throw new Error("Invalid phone format");
    }

    // Check if user already exists
    const existingUser = await this.prisma.user.findUnique({
      where: { email: createUserDto.email },
    });

    if (existingUser) {
      throw new Error("User with this email already exists");
    }

    // Hash password if provided
    let hashedPassword = createUserDto.password;
    if (createUserDto.password) {
      hashedPassword = await bcrypt.hash(createUserDto.password, 10);
    }

    const user = await this.prisma.user.create({
      data: {
        ...createUserDto,
        password: hashedPassword,
      },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        phone: true,
        avatar: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return user;
  }
}
