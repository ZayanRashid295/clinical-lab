import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { tokenMatchesPassword } from '../../../common/utils/password-stamp.util';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    private configService: ConfigService,
    private prisma: PrismaService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: configService.get<string>('JWT_SECRET'),
    });
  }

  async validate(payload: any) {
    const userId = payload?.sub;
    if (!userId) {
      throw new UnauthorizedException('Invalid token payload');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        isActive: true,
        password: true,
        // Roles come from the database on every request, not from the token, so a role
        // removed from a user takes effect immediately instead of when the token expires.
        roles: { select: { role: { select: { name: true } } } },
      },
    });

    if (!user || !user.isActive || !tokenMatchesPassword(payload, user.password)) {
      throw new UnauthorizedException('User session is invalid. Please sign in again.');
    }

    return {
      userId: user.id,
      id: user.id,
      email: user.email,
      roles: user.roles.map((ur) => ur.role?.name).filter(Boolean) as string[],
      permissions: payload.permissions || [],
    };
  }
}
