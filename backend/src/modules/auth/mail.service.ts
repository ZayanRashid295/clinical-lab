import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { createTransport, type Transporter } from "nodemailer";

export interface MailContent {
  to: string;
  subject: string;
  heading: string;
  text: string;
  button: string;
  link: string;
  /** Small print under the button. */
  note: string;
}

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Sends e-mail through the SMTP account in the server's settings. Off until one is filled in. */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly transport: Transporter | null;
  private readonly from: string;

  constructor(config: ConfigService) {
    const setting = (name: string) => config.get<string>(name)?.trim() ?? "";
    const host = setting("SMTP_HOST");
    const user = setting("SMTP_USER");
    const pass = setting("SMTP_PASS");
    const port = Number(setting("SMTP_PORT")) || 587;
    // The example settings file has "your-email@gmail.com".
    const ready = Boolean(host && user && pass) && !user.startsWith("your-email");

    this.from = setting("MAIL_FROM") || user;
    this.transport = ready
      ? createTransport({
          host,
          port,
          secure: port === 465,
          // Never send the password or a sign-in link over an open connection.
          requireTLS: port !== 465 && !["localhost", "127.0.0.1"].includes(host),
          auth: { user, pass },
          connectionTimeout: 15_000,
          greetingTimeout: 15_000,
          socketTimeout: 30_000,
        })
      : null;
    if (!ready) this.logger.warn("No e-mail account is set up, so no e-mails are sent");
  }

  get enabled(): boolean {
    return this.transport !== null;
  }

  async send(mail: MailContent): Promise<void> {
    if (!this.transport) throw new Error("No e-mail account is set up");
    const e = escapeHtml;
    await this.transport.sendMail({
      from: { name: "UScorly", address: this.from },
      to: mail.to,
      subject: mail.subject,
      text: `${mail.heading}\n\n${mail.text}\n\n${mail.button}:\n${mail.link}\n\n${mail.note}\n\nUScorly`,
      html: `<!DOCTYPE html>
<html lang="en">
<body style="margin:0;padding:32px 16px;background:#f4f4f7;font-family:Arial,Helvetica,sans-serif;color:#1b1330">
  <div style="max-width:480px;margin:0 auto;padding:32px;background:#ffffff;border:1px solid #e4e4ec;border-radius:14px">
    <div style="font-size:24px;font-weight:bold"><span style="color:#6d28d9">U</span>Scorly</div>
    <h1 style="margin:24px 0 12px;font-size:20px;line-height:1.35">${e(mail.heading)}</h1>
    <p style="margin:0 0 24px;font-size:15px;line-height:1.6">${e(mail.text)}</p>
    <a href="${e(mail.link)}" style="display:inline-block;padding:13px 24px;background:#6d28d9;color:#ffffff;font-size:15px;font-weight:bold;text-decoration:none;border-radius:10px">${e(mail.button)}</a>
    <p style="margin:24px 0 0;font-size:13px;line-height:1.6;color:#6b6780">${e(mail.note)}</p>
    <p style="margin:16px 0 0;font-size:12px;line-height:1.6;color:#6b6780;word-break:break-all">If the button doesn't work, copy this link into your browser:<br>${e(mail.link)}</p>
  </div>
</body>
</html>`,
    });
  }
}
