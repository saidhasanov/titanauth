import {
    Injectable,
    BadRequestException,
    UnauthorizedException,
    Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as OTPAuth from 'otplib';
import * as crypto from 'crypto';
import * as argon2 from 'argon2';
import { PrismaService } from '../../prisma/prisma.service';
import { MfaType, AuditAction, AuditSeverity } from '@prisma/client';
import {
    SetupMfaDto,
    VerifyMfaSetupDto,
    DisableMfaDto,
    MfaSetupResponse,
    MfaVerifyResponse,
    MfaStatusResponse,
} from './dto';

interface RequestMetadata {
    ipAddress?: string;
    userAgent?: string;
    projectId?: string;
}

@Injectable()
export class MfaService {
    private readonly logger = new Logger(MfaService.name);

    constructor(
        private prisma: PrismaService,
        private configService: ConfigService,
    ) {
        // Configure TOTP options
        OTPAuth.authenticator.options = {
            digits: 6,
            step: 30,
            window: 1, // Allow 1 step before/after for clock drift
        };
    }

    // ============================================
    // MFA SETUP
    // ============================================

    async setupMfa(
        userId: string,
        dto: SetupMfaDto,
        metadata: RequestMetadata,
    ): Promise<MfaSetupResponse> {
        const user = await this.prisma.user.findUnique({
            where: { id: userId },
        });

        if (!user) {
            throw new UnauthorizedException('User not found');
        }

        // Check if MFA is already enabled
        const existingMfa = await this.prisma.mfaSetting.findFirst({
            where: { userId, type: dto.type, isEnabled: true },
        });

        if (existingMfa) {
            throw new BadRequestException('MFA is already enabled for this method');
        }

        // Generate TOTP secret
        const secret = OTPAuth.authenticator.generateSecret();

        // Create or update MFA setting (not yet verified)
        const mfaType = dto.type ?? MfaType.TOTP;
        await this.prisma.mfaSetting.upsert({
            where: {
                userId_type: { userId, type: mfaType },
            },
            create: {
                userId,
                type: mfaType,
                secret: await this.encryptSecret(secret),
                isEnabled: false,
                isVerified: false,
            },
            update: {
                secret: await this.encryptSecret(secret),
                isEnabled: false,
                isVerified: false,
            },
        });

        // Generate OTPAuth URL
        const appName = this.configService.get<string>('mfa.appName') || 'Auth API';
        const otpauthUrl = OTPAuth.authenticator.keyuri(user.email, appName, secret);

        // Generate QR code (simplified - in production use qrcode library)
        const qrCodeDataUrl = await this.generateQRCodeDataUrl(otpauthUrl);

        return {
            secret,
            otpauthUrl,
            qrCodeDataUrl,
        };
    }

    // ============================================
    // VERIFY MFA SETUP
    // ============================================

    async verifyMfaSetup(
        userId: string,
        dto: VerifyMfaSetupDto,
        metadata: RequestMetadata,
    ): Promise<MfaVerifyResponse> {
        const mfaSetting = await this.prisma.mfaSetting.findFirst({
            where: { userId, isVerified: false },
        });

        if (!mfaSetting) {
            throw new BadRequestException('No pending MFA setup found');
        }

        // Decrypt and verify the code
        if (!mfaSetting.secret) {
            throw new BadRequestException('MFA secret not found');
        }
        const secret = await this.decryptSecret(mfaSetting.secret);
        const isValid = OTPAuth.authenticator.verify({
            token: dto.code,
            secret,
        });

        if (!isValid) {
            throw new BadRequestException('Invalid TOTP code');
        }

        // Generate backup codes
        const backupCodes = this.generateBackupCodes();
        const hashedBackupCodes = await Promise.all(
            backupCodes.map(code => this.hashBackupCode(code)),
        );

        // Enable MFA
        await this.prisma.mfaSetting.update({
            where: { id: mfaSetting.id },
            data: {
                isEnabled: true,
                isVerified: true,
                backupCodes: hashedBackupCodes,
            },
        });

        await this.createAuditLog({
            userId,
            action: AuditAction.MFA_ENABLED,
            severity: AuditSeverity.INFO,
            metadata: { type: mfaSetting.type },
            ...metadata,
        });

        return {
            success: true,
            backupCodes,
        };
    }

    // ============================================
    // VERIFY MFA (for login)
    // ============================================

    async verifyMfaCode(userId: string, code: string, metadata: RequestMetadata): Promise<boolean> {
        const mfaSetting = await this.prisma.mfaSetting.findFirst({
            where: { userId, isEnabled: true, isVerified: true },
        });

        if (!mfaSetting) {
            return false;
        }

        // Try TOTP verification first
        if (!mfaSetting.secret) {
            return false;
        }
        const secret = await this.decryptSecret(mfaSetting.secret);
        const isValidTotp = OTPAuth.authenticator.verify({
            token: code,
            secret,
        });

        if (isValidTotp) {
            await this.prisma.mfaSetting.update({
                where: { id: mfaSetting.id },
                data: { lastUsedAt: new Date() },
            });

            await this.createAuditLog({
                userId,
                action: AuditAction.MFA_VERIFIED,
                severity: AuditSeverity.INFO,
                ...metadata,
            });

            return true;
        }

        // Try backup code
        const backupCodes = (mfaSetting.backupCodes as string[]) || [];
        for (let i = 0; i < backupCodes.length; i++) {
            const isValidBackup = await this.verifyBackupCode(code, backupCodes[i]);
            if (isValidBackup) {
                // Remove used backup code
                backupCodes.splice(i, 1);
                await this.prisma.mfaSetting.update({
                    where: { id: mfaSetting.id },
                    data: {
                        backupCodes,
                        lastUsedAt: new Date(),
                    },
                });

                await this.createAuditLog({
                    userId,
                    action: AuditAction.MFA_BACKUP_CODE_USED,
                    severity: AuditSeverity.WARNING,
                    metadata: { codesRemaining: backupCodes.length },
                    ...metadata,
                });

                return true;
            }
        }

        await this.createAuditLog({
            userId,
            action: AuditAction.MFA_FAILED,
            severity: AuditSeverity.WARNING,
            ...metadata,
        });

        return false;
    }

    // ============================================
    // DISABLE MFA
    // ============================================

    async disableMfa(
        userId: string,
        dto: DisableMfaDto,
        metadata: RequestMetadata,
    ): Promise<void> {
        const user = await this.prisma.user.findUnique({
            where: { id: userId },
        });

        if (!user) {
            throw new UnauthorizedException('User not found');
        }

        // Verify password
        const isPasswordValid = await argon2.verify(user.passwordHash, dto.password);
        if (!isPasswordValid) {
            throw new UnauthorizedException('Invalid password');
        }

        // Verify TOTP code
        const isCodeValid = await this.verifyMfaCode(userId, dto.code, metadata);
        if (!isCodeValid) {
            throw new BadRequestException('Invalid MFA code');
        }

        // Disable MFA
        await this.prisma.mfaSetting.updateMany({
            where: { userId, isEnabled: true },
            data: {
                isEnabled: false,
                isVerified: false,
                secret: null,
                backupCodes: [], // Reset backup codes to empty array instead of null
            },
        });

        await this.createAuditLog({
            userId,
            action: AuditAction.MFA_DISABLED,
            severity: AuditSeverity.WARNING,
            ...metadata,
        });
    }

    // ============================================
    // GET MFA STATUS
    // ============================================

    async getMfaStatus(userId: string): Promise<MfaStatusResponse> {
        const mfaSetting = await this.prisma.mfaSetting.findFirst({
            where: { userId, isEnabled: true, isVerified: true },
        });

        if (!mfaSetting) {
            return {
                enabled: false,
                type: null,
                backupCodesRemaining: 0,
            };
        }

        const backupCodes = (mfaSetting.backupCodes as string[]) || [];

        return {
            enabled: true,
            type: mfaSetting.type,
            backupCodesRemaining: backupCodes.length,
        };
    }

    // ============================================
    // REGENERATE BACKUP CODES
    // ============================================

    async regenerateBackupCodes(
        userId: string,
        password: string,
        metadata: RequestMetadata,
    ): Promise<string[]> {
        const user = await this.prisma.user.findUnique({
            where: { id: userId },
        });

        if (!user) {
            throw new UnauthorizedException('User not found');
        }

        // Verify password
        const isPasswordValid = await argon2.verify(user.passwordHash, password);
        if (!isPasswordValid) {
            throw new UnauthorizedException('Invalid password');
        }

        const mfaSetting = await this.prisma.mfaSetting.findFirst({
            where: { userId, isEnabled: true, isVerified: true },
        });

        if (!mfaSetting) {
            throw new BadRequestException('MFA is not enabled');
        }

        // Generate new backup codes
        const backupCodes = this.generateBackupCodes();
        const hashedBackupCodes = await Promise.all(
            backupCodes.map(code => this.hashBackupCode(code)),
        );

        await this.prisma.mfaSetting.update({
            where: { id: mfaSetting.id },
            data: { backupCodes: hashedBackupCodes },
        });

        return backupCodes;
    }

    // ============================================
    // HELPER METHODS
    // ============================================

    private generateBackupCodes(): string[] {
        const count = this.configService.get<number>('mfa.backupCodesCount') || 10;
        const codes: string[] = [];

        for (let i = 0; i < count; i++) {
            const code = crypto.randomBytes(4).toString('hex').toUpperCase();
            codes.push(code);
        }

        return codes;
    }

    private async hashBackupCode(code: string): Promise<string> {
        return crypto.createHash('sha256').update(code.toUpperCase()).digest('hex');
    }

    private async verifyBackupCode(input: string, hash: string): Promise<boolean> {
        const inputHash = crypto.createHash('sha256').update(input.toUpperCase()).digest('hex');
        return inputHash === hash;
    }

    private async encryptSecret(secret: string): Promise<string> {
        // In production, use proper encryption (e.g., AES-256-GCM with a KMS)
        // For now, just base64 encode (NOT SECURE - replace in production)
        return Buffer.from(secret).toString('base64');
    }

    private async decryptSecret(encrypted: string): Promise<string> {
        return Buffer.from(encrypted, 'base64').toString('utf-8');
    }

    private async generateQRCodeDataUrl(otpauthUrl: string): Promise<string> {
        // In production, use a QR code library like 'qrcode'
        // For now, return a placeholder
        return `data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg"><text>Use otpauth URL: ${encodeURIComponent(otpauthUrl)}</text></svg>`;
    }

    private async createAuditLog(data: {
        userId?: string;
        projectId?: string;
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
                    action: data.action,
                    severity: data.severity || AuditSeverity.INFO,
                    metadata: data.metadata,
                    ipAddress: data.ipAddress,
                    userAgent: data.userAgent,
                },
            });
        } catch (error) {
            this.logger.error('Failed to create audit log', error);
        }
    }
}
