import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { Strategy, Profile } from 'passport-github2';
import { PrismaService } from '../../../prisma/prisma.service';
import { OAuthUser } from './google.strategy';

@Injectable()
export class GitHubStrategy extends PassportStrategy(Strategy, 'github') {
    private readonly logger = new Logger(GitHubStrategy.name);

    constructor(
        configService: ConfigService,
        private prisma: PrismaService,
    ) {
        super({
            clientID: configService.get<string>('GITHUB_CLIENT_ID') || 'placeholder',
            clientSecret: configService.get<string>('GITHUB_CLIENT_SECRET') || 'placeholder',
            callbackURL: configService.get<string>('GITHUB_CALLBACK_URL') || 'http://localhost:3000/api/v1/auth/github/callback',
            scope: ['user:email'],
        });
    }

    async validate(
        accessToken: string,
        refreshToken: string,
        profile: Profile,
        done: (error: any, user?: any) => void,
    ): Promise<void> {
        try {
            const { id, emails, displayName, username, photos } = profile;
            const email = emails?.[0]?.value;

            if (!email) {
                return done(new Error('Email not provided by GitHub'), null);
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
                        name: displayName || username,
                        avatarUrl: photos?.[0]?.value,
                        isEmailVerified: true,
                    },
                });
                isNewUser = true;
                this.logger.log(`New user created via GitHub OAuth: ${email}`);
            }

            const oauthUser: OAuthUser = {
                id: user.id,
                email: user.email,
                name: user.name,
                avatarUrl: user.avatarUrl,
                provider: 'github',
                providerId: id,
                isNewUser,
            };

            done(null, oauthUser);
        } catch (error) {
            this.logger.error('GitHub OAuth validation error', error);
            done(error as Error, null);
        }
    }
}
