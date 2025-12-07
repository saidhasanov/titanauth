import {
    Injectable,
    UnauthorizedException,
    ConflictException,
    BadRequestException,
    Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import { v4 as uuidv4 } from 'uuid';
import { PrismaService } from '../../prisma/prisma.service';
import { TokenType, TokenStatus, AuditAction, AuditSeverity } from '@prisma/client';
import {
    RegisterDto,
    LoginDto,
    RefreshTokenDto,
    ForgotPasswordDto,
    ResetPasswordDto,
    ChangePasswordDto,
} from './dto';
import {
    AuthTokensResponse,
    UserResponse,
    LoginResponse,
    RegisterResponse,
} from './dto';

interface TokenPayload {
    sub: string;
    email: string;
    jti: string;
    type: 'access' | 'refresh';
    sessionId?: string;
    projectId?: string;
}

interface RequestMetadata {
    ipAddress?: string;
    userAgent?: string;
    projectId?: string;
}

@Injectable()
export class AuthService {
    private readonly logger = new Logger(AuthService.name);

    constructor(
        private prisma: PrismaService,
        private jwtService: JwtService,
        private configService: ConfigService,
    ) { }

    // ============================================
    // REGISTRATION
    // ============================================

    async register(
        dto: RegisterDto,
        metadata: RequestMetadata,
    ): Promise<RegisterResponse> {
        // Check if user already exists
        const existingUser = await this.prisma.user.findUnique({
            where: { email: dto.email.toLowerCase() },
        });

        if (existingUser) {
            throw new ConflictException('User with this email already exists');
        }

        // Hash password with Argon2id
        const passwordHash = await this.hashPassword(dto.password);

        // Generate email verification token
        const emailVerifyToken = uuidv4();
        const emailVerifyExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours

        // Create user
        const user = await this.prisma.user.create({
            data: {
                email: dto.email.toLowerCase(),
                passwordHash,
                name: dto.name,
                emailVerifyToken,
                emailVerifyExpiry,
            },
        });

        // Create audit log
        await this.createAuditLog({
            userId: user.id,
            action: AuditAction.USER_REGISTERED,
            severity: AuditSeverity.INFO,
            metadata: { email: user.email },
            ...metadata,
        });

        // TODO: Send verification email
        this.logger.log(`User registered: ${user.email}. Verification token: ${emailVerifyToken}`);

        return {
            user: this.formatUserResponse(user),
            message: 'Registration successful. Please check your email to verify your account.',
        };
    }

    // ============================================
    // LOGIN
    // ============================================

    async login(dto: LoginDto, metadata: RequestMetadata): Promise<LoginResponse> {
        const user = await this.prisma.user.findUnique({
            where: { email: dto.email.toLowerCase() },
            include: {
                mfaSettings: {
                    where: { isEnabled: true, isVerified: true },
                },
            },
        });

        if (!user) {
            // Don't reveal whether user exists
            throw new UnauthorizedException('Invalid email or password');
        }

        // Check if account is locked
        if (user.lockedUntil && user.lockedUntil > new Date()) {
            await this.createAuditLog({
                userId: user.id,
                action: AuditAction.USER_LOGIN_FAILED,
                severity: AuditSeverity.WARNING,
                metadata: { reason: 'Account locked' },
                ...metadata,
            });
            throw new UnauthorizedException('Account is temporarily locked. Please try again later.');
        }

        // Verify password
        const isPasswordValid = await this.verifyPassword(user.passwordHash, dto.password);

        if (!isPasswordValid) {
            await this.handleFailedLogin(user.id, metadata);
            throw new UnauthorizedException('Invalid email or password');
        }

        // Reset failed login attempts
        await this.prisma.user.update({
            where: { id: user.id },
            data: {
                failedLoginAttempts: 0,
                lockedUntil: null,
                lastLoginAt: new Date(),
            },
        });

        // Check if MFA is required
        const mfaEnabled = user.mfaSettings.length > 0;
        if (mfaEnabled) {
            // Generate MFA pending token
            const mfaPendingToken = await this.generateMfaPendingToken(user.id, metadata);

            return {
                user: this.formatUserResponse(user),
                tokens: {
                    accessToken: '',
                    refreshToken: '',
                    expiresIn: 0,
                    tokenType: 'Bearer',
                },
                mfaRequired: true,
                mfaPendingToken,
            };
        }

        // Generate tokens
        const tokens = await this.generateTokens(user.id, user.email, metadata);

        // Create audit log
        await this.createAuditLog({
            userId: user.id,
            action: AuditAction.USER_LOGIN_SUCCESS,
            severity: AuditSeverity.INFO,
            ...metadata,
        });

        return {
            user: this.formatUserResponse(user),
            tokens,
            mfaRequired: false,
        };
    }

    // ============================================
    // TOKEN REFRESH (with Rotation)
    // ============================================

    async refreshTokens(
        dto: RefreshTokenDto,
        metadata: RequestMetadata,
    ): Promise<AuthTokensResponse> {
        try {
            // Verify refresh token
            const payload = await this.jwtService.verifyAsync<TokenPayload>(
                dto.refreshToken,
                {
                    secret: this.configService.get<string>('jwt.refreshSecret'),
                },
            );

            if (payload.type !== 'refresh') {
                throw new UnauthorizedException('Invalid token type');
            }

            // Find the token in database
            const storedToken = await this.prisma.token.findUnique({
                where: { jti: payload.jti },
                include: { user: true },
            });

            if (!storedToken) {
                throw new UnauthorizedException('Token not found');
            }

            // Check if token is already used (reuse detection)
            if (storedToken.status === TokenStatus.ROTATED) {
                // Token reuse detected! Revoke entire token family
                if (storedToken.familyId) {
                    await this.revokeTokenFamily(storedToken.familyId, 'Token reuse detected');
                }

                await this.createAuditLog({
                    userId: storedToken.userId,
                    action: AuditAction.SUSPICIOUS_TOKEN_REUSE,
                    severity: AuditSeverity.CRITICAL,
                    metadata: { tokenId: storedToken.id, familyId: storedToken.familyId },
                    ...metadata,
                });

                throw new UnauthorizedException('Token has been compromised. Please login again.');
            }

            if (storedToken.status !== TokenStatus.ACTIVE) {
                throw new UnauthorizedException('Token is no longer valid');
            }

            // Mark current token as rotated
            await this.prisma.token.update({
                where: { id: storedToken.id },
                data: {
                    status: TokenStatus.ROTATED,
                    rotatedAt: new Date(),
                },
            });

            // Generate new tokens (with same family)
            const newTokens = await this.generateTokens(
                storedToken.userId,
                storedToken.user.email,
                metadata,
                storedToken.familyId ?? undefined,
            );

            // Link new token to old one
            await this.prisma.token.updateMany({
                where: {
                    userId: storedToken.userId,
                    type: TokenType.REFRESH,
                    status: TokenStatus.ACTIVE,
                },
                data: {
                    parentTokenId: storedToken.id,
                },
            });

            await this.createAuditLog({
                userId: storedToken.userId,
                action: AuditAction.TOKEN_REFRESHED,
                severity: AuditSeverity.INFO,
                ...metadata,
            });

            return newTokens;
        } catch (error) {
            if (error instanceof UnauthorizedException) {
                throw error;
            }
            throw new UnauthorizedException('Invalid or expired refresh token');
        }
    }

    // ============================================
    // LOGOUT
    // ============================================

    async logout(userId: string, metadata: RequestMetadata): Promise<void> {
        // Revoke all active tokens for this user
        await this.prisma.token.updateMany({
            where: {
                userId,
                status: TokenStatus.ACTIVE,
            },
            data: {
                status: TokenStatus.REVOKED,
                revokedAt: new Date(),
                revokeReason: 'User logout',
            },
        });

        // Revoke all active sessions
        await this.prisma.session.updateMany({
            where: {
                userId,
                isActive: true,
            },
            data: {
                isActive: false,
                revokedAt: new Date(),
                revokeReason: 'User logout',
            },
        });

        await this.createAuditLog({
            userId,
            action: AuditAction.USER_LOGOUT,
            severity: AuditSeverity.INFO,
            ...metadata,
        });
    }

    // ============================================
    // EMAIL VERIFICATION
    // ============================================

    async verifyEmail(token: string, metadata: RequestMetadata): Promise<void> {
        const user = await this.prisma.user.findFirst({
            where: {
                emailVerifyToken: token,
                emailVerifyExpiry: { gt: new Date() },
            },
        });

        if (!user) {
            throw new BadRequestException('Invalid or expired verification token');
        }

        await this.prisma.user.update({
            where: { id: user.id },
            data: {
                isEmailVerified: true,
                emailVerifyToken: null,
                emailVerifyExpiry: null,
            },
        });

        await this.createAuditLog({
            userId: user.id,
            action: AuditAction.USER_EMAIL_VERIFIED,
            severity: AuditSeverity.INFO,
            ...metadata,
        });
    }

    // ============================================
    // PASSWORD RESET
    // ============================================

    async forgotPassword(dto: ForgotPasswordDto, metadata: RequestMetadata): Promise<void> {
        const user = await this.prisma.user.findUnique({
            where: { email: dto.email.toLowerCase() },
        });

        // Always return success to prevent email enumeration
        if (!user) {
            this.logger.log(`Password reset requested for non-existent email: ${dto.email}`);
            return;
        }

        const resetToken = uuidv4();
        const resetExpiry = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

        await this.prisma.user.update({
            where: { id: user.id },
            data: {
                passwordResetToken: resetToken,
                passwordResetExpiry: resetExpiry,
            },
        });

        await this.createAuditLog({
            userId: user.id,
            action: AuditAction.PASSWORD_RESET_REQUESTED,
            severity: AuditSeverity.INFO,
            ...metadata,
        });

        // TODO: Send password reset email
        this.logger.log(`Password reset token for ${user.email}: ${resetToken}`);
    }

    async resetPassword(dto: ResetPasswordDto, metadata: RequestMetadata): Promise<void> {
        const user = await this.prisma.user.findFirst({
            where: {
                passwordResetToken: dto.token,
                passwordResetExpiry: { gt: new Date() },
            },
        });

        if (!user) {
            throw new BadRequestException('Invalid or expired reset token');
        }

        const passwordHash = await this.hashPassword(dto.newPassword);

        // Update password and revoke all tokens
        await this.prisma.$transaction([
            this.prisma.user.update({
                where: { id: user.id },
                data: {
                    passwordHash,
                    passwordResetToken: null,
                    passwordResetExpiry: null,
                },
            }),
            this.prisma.token.updateMany({
                where: { userId: user.id, status: TokenStatus.ACTIVE },
                data: { status: TokenStatus.REVOKED, revokedAt: new Date(), revokeReason: 'Password reset' },
            }),
            this.prisma.session.updateMany({
                where: { userId: user.id, isActive: true },
                data: { isActive: false, revokedAt: new Date(), revokeReason: 'Password reset' },
            }),
        ]);

        await this.createAuditLog({
            userId: user.id,
            action: AuditAction.PASSWORD_RESET_COMPLETED,
            severity: AuditSeverity.INFO,
            ...metadata,
        });
    }

    async changePassword(
        userId: string,
        dto: ChangePasswordDto,
        metadata: RequestMetadata,
    ): Promise<void> {
        const user = await this.prisma.user.findUnique({
            where: { id: userId },
        });

        if (!user) {
            throw new UnauthorizedException('User not found');
        }

        const isCurrentPasswordValid = await this.verifyPassword(
            user.passwordHash,
            dto.currentPassword,
        );

        if (!isCurrentPasswordValid) {
            throw new UnauthorizedException('Current password is incorrect');
        }

        const passwordHash = await this.hashPassword(dto.newPassword);

        await this.prisma.user.update({
            where: { id: userId },
            data: { passwordHash },
        });

        await this.createAuditLog({
            userId,
            action: AuditAction.PASSWORD_CHANGED,
            severity: AuditSeverity.INFO,
            ...metadata,
        });
    }

    // ============================================
    // HELPER METHODS
    // ============================================

    private async hashPassword(password: string): Promise<string> {
        return argon2.hash(password, {
            type: argon2.argon2id,
            memoryCost: this.configService.get<number>('argon.memoryCost'),
            timeCost: this.configService.get<number>('argon.timeCost'),
            parallelism: this.configService.get<number>('argon.parallelism'),
        });
    }

    private async verifyPassword(hash: string, password: string): Promise<boolean> {
        try {
            return await argon2.verify(hash, password);
        } catch {
            return false;
        }
    }

    private async generateTokens(
        userId: string,
        email: string,
        metadata: RequestMetadata,
        familyId?: string,
    ): Promise<AuthTokensResponse> {
        const accessJti = uuidv4();
        const refreshJti = uuidv4();
        const tokenFamilyId = familyId || uuidv4();

        // Calculate expiration times (in seconds for JWT)
        const accessExpiresInSeconds = 900; // 15 minutes
        const refreshExpiresInSeconds = 604800; // 7 days

        const accessExpiresAt = new Date(Date.now() + accessExpiresInSeconds * 1000);
        const refreshExpiresAt = new Date(Date.now() + refreshExpiresInSeconds * 1000);

        // Create session
        const session = await this.prisma.session.create({
            data: {
                userId,
                // @ts-ignore
                projectId: metadata.projectId || undefined, // Optional - undefined if no project
                ipAddress: metadata.ipAddress,
                userAgent: metadata.userAgent,
                expiresAt: refreshExpiresAt,
            },
        });

        // Generate JWT tokens
        const accessPayload: TokenPayload = {
            sub: userId,
            email,
            jti: accessJti,
            type: 'access',
            sessionId: session.id,
        };

        const refreshPayload: TokenPayload = {
            sub: userId,
            email,
            jti: refreshJti,
            type: 'refresh',
            sessionId: session.id,
        };

        const accessToken = await this.jwtService.signAsync(accessPayload, {
            secret: this.configService.get<string>('jwt.accessSecret'),
            expiresIn: accessExpiresInSeconds,
        });

        const refreshToken = await this.jwtService.signAsync(refreshPayload, {
            secret: this.configService.get<string>('jwt.refreshSecret'),
            expiresIn: refreshExpiresInSeconds,
        });

        // Store tokens in database
        await this.prisma.token.createMany({
            data: [
                {
                    userId,
                    // @ts-ignore
                    projectId: metadata.projectId || undefined,
                    sessionId: session.id,
                    type: TokenType.ACCESS,
                    jti: accessJti,
                    expiresAt: accessExpiresAt,
                    familyId: tokenFamilyId,
                },
                {
                    userId,
                    // @ts-ignore
                    projectId: metadata.projectId || undefined,
                    sessionId: session.id,
                    type: TokenType.REFRESH,
                    jti: refreshJti,
                    expiresAt: refreshExpiresAt,
                    familyId: tokenFamilyId,
                },
            ],
        });

        return {
            accessToken,
            refreshToken,
            expiresIn: Math.floor((accessExpiresAt.getTime() - Date.now()) / 1000),
            tokenType: 'Bearer',
        };
    }

    private async generateMfaPendingToken(userId: string, metadata: RequestMetadata): Promise<string> {
        const pendingToken = uuidv4();
        // Store in cache or temporary storage (simplified for now)
        // In production, use Redis or similar
        return `mfa_${pendingToken}`;
    }

    private async handleFailedLogin(userId: string, metadata: RequestMetadata): Promise<void> {
        const maxAttempts = 5;
        const lockDuration = 15 * 60 * 1000; // 15 minutes

        const user = await this.prisma.user.findUnique({
            where: { id: userId },
        });

        const newAttempts = (user?.failedLoginAttempts || 0) + 1;
        const shouldLock = newAttempts >= maxAttempts;

        await this.prisma.user.update({
            where: { id: userId },
            data: {
                failedLoginAttempts: newAttempts,
                lockedUntil: shouldLock ? new Date(Date.now() + lockDuration) : null,
            },
        });

        await this.createAuditLog({
            userId,
            action: AuditAction.USER_LOGIN_FAILED,
            severity: shouldLock ? AuditSeverity.WARNING : AuditSeverity.INFO,
            metadata: { attempts: newAttempts, locked: shouldLock },
            ...metadata,
        });

        if (shouldLock) {
            await this.createAuditLog({
                userId,
                action: AuditAction.ACCOUNT_LOCKED,
                severity: AuditSeverity.WARNING,
                metadata: { reason: 'Too many failed login attempts' },
                ...metadata,
            });
        }
    }

    private async revokeTokenFamily(familyId: string, reason: string): Promise<void> {
        await this.prisma.token.updateMany({
            where: { familyId },
            data: {
                status: TokenStatus.REVOKED,
                revokedAt: new Date(),
                revokeReason: reason,
            },
        });
    }

    private parseExpiration(expiration: string): Date {
        const match = expiration.match(/^(\d+)([smhd])$/);
        if (!match) {
            return new Date(Date.now() + 15 * 60 * 1000); // Default 15 minutes
        }

        const value = parseInt(match[1], 10);
        const unit = match[2];

        const multipliers: Record<string, number> = {
            s: 1000,
            m: 60 * 1000,
            h: 60 * 60 * 1000,
            d: 24 * 60 * 60 * 1000,
        };

        return new Date(Date.now() + value * multipliers[unit]);
    }

    private formatUserResponse(user: any): UserResponse {
        return {
            id: user.id,
            email: user.email,
            name: user.name,
            avatarUrl: user.avatarUrl,
            isEmailVerified: user.isEmailVerified,
            createdAt: user.createdAt,
        };
    }

    private async createAuditLog(data: {
        userId?: string;
        projectId?: string;
        organizationId?: string;
        action: AuditAction;
        severity?: AuditSeverity;
        metadata?: any;
        ipAddress?: string;
        userAgent?: string;
    }): Promise<void> {
        try {
            await this.prisma.auditLog.create({
                data: {
                    userId: data.userId,
                    projectId: data.projectId,
                    organizationId: data.organizationId,
                    action: data.action,
                    severity: data.severity || AuditSeverity.INFO,
                    metadata: data.metadata,
                    ipAddress: data.ipAddress,
                    userAgent: data.userAgent,
                },
            });
        } catch (error) {
            // Don't fail the main operation if audit logging fails
            this.logger.error('Failed to create audit log', error);
        }
    }
}
