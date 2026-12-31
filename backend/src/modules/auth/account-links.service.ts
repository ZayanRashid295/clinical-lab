import {
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import { Prisma } from "@prisma/client";
import * as bcrypt from "bcryptjs";
import { PrismaService } from "../../common/prisma/prisma.service";
import { EMAIL_SELF_CHANGED } from "../../common/utils/email-origin.util";
import { passwordStamp } from "../../common/utils/password-stamp.util";
import { MailService } from "./mail.service";

type Purpose = "reset" | "confirm";
type LinkToken = { sub: string; email: string; pv?: string };

const VALID_FOR: Record<Purpose, string> = { reset: "1h", confirm: "7d" };

/**
 * The links sent by e-mail: choosing a new password, and confirming the address.
 *
 * Nothing about a link is stored. It is signed, names the address it was sent to, and stops
 * working when that address changes. A reset link also carries the fingerprint of the current
 * password, so it works once: using it changes the password.
 */
@Injectable()
export class AccountLinksService {
  private readonly logger = new Logger(AccountLinksService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly mail: MailService,
  ) {}

  get enabled(): boolean {
    return this.mail.enabled;
  }

  /** Does nothing, silently, for an address without an active account. */
  async sendReset(address: string): Promise<void> {
    if (!this.enabled) return;
    const user = await this.prisma.user.findUnique({
      where: { email: address.trim().toLowerCase() },
      select: { id: true, email: true, firstName: true, password: true, isActive: true },
    });
    if (!user?.isActive) return;
    const token = this.sign("reset", {
      sub: user.id,
      email: user.email,
      pv: passwordStamp(user.password),
    });
    await this.mail.send({
      to: user.email,
      subject: "Choose a new UScorly password",
      heading: `Hello ${user.firstName}, choose a new password`,
      text: "Someone asked for a new password for your UScorly account. Use the button to choose one.",
      button: "Choose a new password",
      link: this.link("reset", token),
      note: "The link works once and for one hour. If this wasn't you, ignore this e-mail: your password stays the same.",
    });
  }

  /** Sets the new password. Every sign-in with the old one ends. */
  async resetPassword(token: string, newPassword: string): Promise<{ id: string; email: string }> {
    const link = this.read("reset", token);
    const user = await this.prisma.user.findUnique({
      where: { id: link.sub },
      select: { id: true, email: true, password: true, isActive: true, emailVerifiedAt: true },
    });
    if (!user?.isActive || user.email !== link.email || passwordStamp(user.password) !== link.pv) {
      throw this.expired("reset");
    }
    // The old password is part of the condition, so two uses at the same moment can't both win.
    const { count } = await this.prisma.user.updateMany({
      where: { id: user.id, password: user.password },
      data: { password: await bcrypt.hash(newPassword, 10) },
    });
    if (!count) throw this.expired("reset");
    // The link came from this mailbox, so the address is right too.
    if (!user.emailVerifiedAt) await this.markConfirmed(user.id, user.email);
    return { id: user.id, email: user.email };
  }

  /** Sends the confirmation link to the user's current address. */
  async sendConfirmation(userId: string): Promise<void> {
    if (!this.enabled) {
      throw new ServiceUnavailableException("E-mails can't be sent at the moment");
    }
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { id: true, email: true, firstName: true, emailVerifiedAt: true },
    });
    if (user.emailVerifiedAt) return;
    // From here on the app reminds the user, also when sending fails, so they can ask again.
    await this.prisma.user.update({
      where: { id: user.id },
      data: { emailConfirmSentAt: new Date() },
    });
    try {
      await this.mail.send({
        to: user.email,
        subject: "Confirm your e-mail address for UScorly",
        heading: `Hello ${user.firstName}, confirm your e-mail address`,
        text: "Confirm that this address is yours, so you can always get back into your account if you forget your password.",
        button: "Confirm my address",
        link: this.link("confirm", this.sign("confirm", { sub: user.id, email: user.email })),
        note: "The link works for 7 days. If you didn't create a UScorly account, ignore this e-mail.",
      });
    } catch (error) {
      this.logger.error(`Confirmation e-mail not sent: ${(error as Error).message}`);
      throw new ServiceUnavailableException("The e-mail couldn't be sent. Please try again later.");
    }
  }

  async confirmEmail(token: string): Promise<{ email: string }> {
    const link = this.read("confirm", token);
    const user = await this.prisma.user.findUnique({
      where: { id: link.sub },
      select: { id: true, email: true, isActive: true, emailVerifiedAt: true },
    });
    if (!user?.isActive || user.email !== link.email) throw this.expired("confirm");
    if (!user.emailVerifiedAt) await this.markConfirmed(user.id, user.email);
    return { email: user.email };
  }

  /** For work that must not hold up or fail the request that started it. */
  inBackground(work: Promise<void>): void {
    void work.catch((error) => this.logger.error(`E-mail not sent: ${(error as Error).message}`));
  }

  private async markConfirmed(userId: string, email: string): Promise<void> {
    const { count } = await this.prisma.user.updateMany({
      where: { id: userId, email },
      data: { emailVerifiedAt: new Date() },
    });
    if (!count) return;
    const settings = await this.prisma.userSettings.findUnique({
      where: { userId },
      select: { privacySettings: true },
    });
    const { [EMAIL_SELF_CHANGED]: selfChanged, ...privacySettings } = (settings?.privacySettings ??
      {}) as Prisma.JsonObject;
    if (selfChanged) {
      await this.prisma.userSettings.update({ where: { userId }, data: { privacySettings } });
    }
  }

  /** Each purpose has its own key, so a link can't be used as a sign-in token or the other way round. */
  private secret(purpose: Purpose): string {
    return `${this.config.getOrThrow<string>("JWT_SECRET")}:${purpose}-link`;
  }

  private sign(purpose: Purpose, token: LinkToken): string {
    return this.jwt.sign(token, { secret: this.secret(purpose), expiresIn: VALID_FOR[purpose] });
  }

  private read(purpose: Purpose, token: string): LinkToken {
    try {
      return this.jwt.verify<LinkToken>(token, { secret: this.secret(purpose) });
    } catch {
      throw this.expired(purpose);
    }
  }

  private expired(purpose: Purpose): BadRequestException {
    return new BadRequestException(
      purpose === "reset"
        ? "This link has expired or was already used. Ask for a new one."
        : "This link has expired or belongs to another address. Sign in to get a new one.",
    );
  }

  /** The token is behind a #, which browsers never send to a server or to other sites. */
  private link(purpose: Purpose, token: string): string {
    const site = this.config.getOrThrow<string>("FRONTEND_URL").replace(/\/+$/, "");
    return `${site}/auth?mode=${purpose}#token=${token}`;
  }
}
