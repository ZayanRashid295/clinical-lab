import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import { NotificationsService } from "./notifications.service";

/**
 * Checks the `?token=` of the live stream. A guard answers before the stream opens, so a
 * refused token gets a real 401.
 */
@Injectable()
export class StreamTokenGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly notificationsService: NotificationsService
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest();
    const token = req.query?.token;
    if (!token || typeof token !== "string") {
      throw new UnauthorizedException("token query parameter is required");
    }
    let payload: any;
    try {
      payload = this.jwtService.verify(token, {
        secret: this.configService.get<string>("JWT_SECRET"),
      });
    } catch {
      throw new UnauthorizedException("invalid token");
    }
    const userId: string | undefined = payload?.sub;
    if (!userId || payload?.typ) {
      throw new UnauthorizedException("invalid token payload");
    }
    if (!(await this.notificationsService.mayListen(userId, payload))) {
      throw new UnauthorizedException("invalid token");
    }
    req.streamUserId = userId;
    return true;
  }
}
