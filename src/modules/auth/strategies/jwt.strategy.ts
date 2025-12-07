import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../../prisma/prisma.service';
import { TokenStatus, TokenType } from '@prisma/client';

export interface JwtPayload {
    sub: string;
    email: string;
    jti: string;
    type: 'access' | 'refresh';
    sessionId?: string;
    projectId?: string;
    iat?: number;
    exp?: number;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
    constructor(
        configService: ConfigService,
        private prisma: PrismaService,
    ) {
        super({
            jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
            ignoreExpiration: false,
            secretOrKey: configService.get<string>('jwt.accessSecret') || 'fallback-access-secret',
        });
    }

    async validate(payload: JwtPayload) {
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

        if (token.type !== TokenType.ACCESS) {
            throw new UnauthorizedException('Invalid token type');
        }

        // Return user payload for request
        // Return valid user from token
        return token.user;
    }
}
