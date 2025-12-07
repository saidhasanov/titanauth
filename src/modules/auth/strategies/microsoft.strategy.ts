import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { Strategy, VerifyCallback, Profile, IProfile } from 'passport-azure-ad-oauth2';
import { PrismaService } from '../../../prisma/prisma.service';
import { OAuthUser } from './google.strategy';
import * as jwt from 'jsonwebtoken';

// Custom Microsoft Strategy using OAuth2
@Injectable()
export class MicrosoftStrategy extends PassportStrategy(
    require('passport-oauth2').Strategy,
    'microsoft',
) {
    private readonly logger = new Logger(MicrosoftStrategy.name);

    constructor(
        configService: ConfigService,
        private prisma: PrismaService,
    ) {
        const tenantId = configService.get<string>('MICROSOFT_TENANT_ID') || 'common';

        super({
            authorizationURL: `https://login.microsoftonline.com/${tenantId}/oauth2/v2.0/authorize`,
            tokenURL: `https://login.microsoftonline.com/${tenantId}/oauth2/v2.0/token`,
            clientID: configService.get<string>('MICROSOFT_CLIENT_ID') || 'placeholder',
            clientSecret: configService.get<string>('MICROSOFT_CLIENT_SECRET') || 'placeholder',
            callbackURL: configService.get<string>('MICROSOFT_CALLBACK_URL') || 'http://localhost:3000/api/v1/auth/microsoft/callback',
            scope: ['openid', 'profile', 'email', 'User.Read'],
        });
    }

    async validate(
        accessToken: string,
        refreshToken: string,
        profile: any,
        done: (error: any, user?: any) => void,
    ): Promise<void> {
        try {
            // Decode the ID token to get user info
            // In production, verify the token signature
            const decoded: any = jwt.decode(accessToken);

            // Or fetch user info from Microsoft Graph API
            const userInfo = await this.fetchMicrosoftUserInfo(accessToken);

            const email = userInfo.mail || userInfo.userPrincipalName || decoded?.email;
            const name = userInfo.displayName || decoded?.name;
            const id = userInfo.id || decoded?.oid;

            if (!email) {
                return done(new Error('Email not provided by Microsoft'), null);
            }

            // Find or create user
            let user = await this.prisma.user.findUnique({
                where: { email },
            });

            let isNewUser = false;

            if (!user) {
                user = await this.prisma.user.create({
                    data: {
                        email,
                        passwordHash: '',
                        name,
                        isEmailVerified: true,
                    },
                });
                isNewUser = true;
                this.logger.log(`New user created via Microsoft OAuth: ${email}`);
            }

            const oauthUser: OAuthUser = {
                id: user.id,
                email: user.email,
                name: user.name,
                avatarUrl: user.avatarUrl,
                provider: 'microsoft',
                providerId: id,
                isNewUser,
            };

            done(null, oauthUser);
        } catch (error) {
            this.logger.error('Microsoft OAuth validation error', error);
            done(error as Error, null);
        }
    }

    private async fetchMicrosoftUserInfo(accessToken: string): Promise<any> {
        try {
            const response = await fetch('https://graph.microsoft.com/v1.0/me', {
                headers: {
                    Authorization: `Bearer ${accessToken}`,
                },
            });
            return response.json();
        } catch (error) {
            this.logger.error('Failed to fetch Microsoft user info', error);
            return {};
        }
    }
}
