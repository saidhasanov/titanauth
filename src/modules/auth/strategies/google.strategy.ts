import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { Strategy, VerifyCallback, Profile } from 'passport-google-oauth20';
import { PrismaService } from '../../../prisma/prisma.service';

export interface OAuthUser {
    id: string;
    email: string;
    name: string | null;
    avatarUrl: string | null;
    provider: 'google' | 'github' | 'microsoft';
    providerId: string;
    isNewUser: boolean;
}

@Injectable()
export class GoogleStrategy extends PassportStrategy(Strategy, 'google') {
    private readonly logger = new Logger(GoogleStrategy.name);

    constructor(
        configService: ConfigService,
        private prisma: PrismaService,
    ) {
        super({
            clientID: configService.get<string>('GOOGLE_CLIENT_ID') || 'placeholder',
            clientSecret: configService.get<string>('GOOGLE_CLIENT_SECRET') || 'placeholder',
            callbackURL: configService.get<string>('GOOGLE_CALLBACK_URL') || 'http://localhost:3000/api/v1/auth/google/callback',
            scope: ['email', 'profile'],
        });
    }

    async validate(
        accessToken: string,
        refreshToken: string,
        profile: Profile,
        done: VerifyCallback,
    ): Promise<void> {
        try {
            const { id, emails, displayName, photos } = profile;
            const email = emails?.[0]?.value;

            if (!email) {
                return done(new Error('Email not provided by Google'), undefined);
            }

            // Find or create user
            let user = await this.prisma.user.findUnique({
                where: { email },
            });

            let isNewUser = false;

            if (!user) {
                // Create new user with OAuth
                user = await this.prisma.user.create({
                    data: {
                        email,
                        passwordHash: '', // OAuth users don't have password
                        name: displayName,
                        avatarUrl: photos?.[0]?.value,
                        isEmailVerified: true, // OAuth emails are verified
                    },
                });
                isNewUser = true;
                this.logger.log(`New user created via Google OAuth: ${email}`);
            }

            const oauthUser: OAuthUser = {
                id: user.id,
                email: user.email,
                name: user.name,
                avatarUrl: user.avatarUrl,
                provider: 'google',
                providerId: id,
                isNewUser,
            };

            done(null, oauthUser);
        } catch (error) {
            this.logger.error('Google OAuth validation error', error);
            done(error as Error, undefined);
        }
    }
}
