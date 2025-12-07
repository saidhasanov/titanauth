import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../../prisma/prisma.service';
import { TokenStatus, TokenType } from '@prisma/client';

@Injectable()
export class JwtRefreshStrategy extends PassportStrategy(Strategy, 'jwt-refresh') {
    constructor(
        configService: ConfigService,
        private prisma: PrismaService,
    ) {
        super({
            jwtFromRequest: ExtractJwt.fromBodyField('refreshToken'),
            ignoreExpiration: false,
            secretOrKey: configService.get<string>('jwt.refreshSecret') || 'fallback-refresh-secret',
        });
    }

    async validate(payload: any) {
        // Verify token is still active in database
        const token = await this.prisma.token.findUnique({
            where: { jti: payload.jti },
            include: { user: true },
        });

        if (!token) {
            throw new UnauthorizedException('Token not found');
        }

        if (token.status !== TokenStatus.ACTIVE) {
            throw new UnauthorizedException('Token has been revoked');
        }

        if (token.type !== TokenType.REFRESH) {
            throw new UnauthorizedException('Invalid token type');
        }

        return {
            sub: payload.sub,
            email: payload.email,
            jti: payload.jti,
            sessionId: payload.sessionId,
        };
    }
}
