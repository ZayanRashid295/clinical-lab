import { Injectable } from "@nestjs/common";
import { PrismaService } from "../../common/prisma/prisma.service";
import { COLOR_SCHEMES } from "../auth/dto/patch-ui-preferences.dto";

const STUDENT_COLOR_KEY = "student_color_scheme";

/** The purple of the logo. */
export const DEFAULT_STUDENT_COLOR = "violet";

/** Slate and Zinc are left out: students can use dark mode, where these are hard to see. */
export const STUDENT_COLORS = COLOR_SCHEMES.filter((c) => c !== "slate" && c !== "zinc");

@Injectable()
export class SiteSettingsService {
  constructor(private readonly prisma: PrismaService) {}

  /** The colour everyone except admins sees. */
  async getAppearance() {
    const row = await this.prisma.systemSettings.findUnique({ where: { key: STUDENT_COLOR_KEY } });
    const saved = STUDENT_COLORS.find((c) => c === row?.value);
    return { colorScheme: saved ?? DEFAULT_STUDENT_COLOR };
  }

  async setAppearance(colorScheme: string) {
    await this.prisma.systemSettings.upsert({
      where: { key: STUDENT_COLOR_KEY },
      create: { key: STUDENT_COLOR_KEY, value: colorScheme },
      update: { value: colorScheme },
    });
    return { colorScheme };
  }
}
