import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsString, IsNotEmpty, IsOptional, IsEnum, Length } from 'class-validator';
import { MfaType } from '@prisma/client';

export class SetupMfaDto {
    @ApiPropertyOptional({
        description: 'MFA type to setup',
        enum: MfaType,
        default: 'TOTP',
    })
    @IsEnum(MfaType)
    @IsOptional()
    type?: MfaType = MfaType.TOTP;
}

export class VerifyMfaSetupDto {
    @ApiProperty({
        description: 'TOTP code from authenticator app',
        example: '123456',
        minLength: 6,
        maxLength: 6,
    })
    @IsString()
    @IsNotEmpty()
    @Length(6, 6, { message: 'TOTP code must be 6 digits' })
    code: string;
}

export class VerifyMfaLoginDto {
    @ApiProperty({
        description: 'TOTP code from authenticator app or backup code',
        example: '123456',
    })
    @IsString()
    @IsNotEmpty()
    code: string;

    @ApiProperty({
        description: 'MFA pending token from login response',
        example: 'mfa_abc123',
    })
    @IsString()
    @IsNotEmpty()
    mfaPendingToken: string;
}

export class DisableMfaDto {
    @ApiProperty({
        description: 'Current password to confirm MFA disable',
        example: 'MySecurePassword123',
    })
    @IsString()
    @IsNotEmpty()
    password: string;

    @ApiProperty({
        description: 'TOTP code for verification',
        example: '123456',
    })
    @IsString()
    @IsNotEmpty()
    code: string;
}

// Response DTOs

export class MfaSetupResponse {
    @ApiProperty({
        description: 'TOTP secret (base32 encoded)',
        example: 'JBSWY3DPEHPK3PXP',
    })
    secret: string;

    @ApiProperty({
        description: 'OTP Auth URI for QR code generation',
        example: 'otpauth://totp/AuthAPI:user@example.com?secret=JBSWY3DPEHPK3PXP&issuer=AuthAPI',
    })
    otpauthUrl: string;

    @ApiProperty({
        description: 'QR code data URL (base64 PNG)',
        example: 'data:image/png;base64,...',
    })
    qrCodeDataUrl: string;
}

export class MfaVerifyResponse {
    @ApiProperty({
        description: 'Whether MFA setup was successful',
    })
    success: boolean;

    @ApiProperty({
        description: 'Backup codes (only returned on first setup)',
        type: [String],
        example: ['ABC123', 'DEF456', 'GHI789'],
    })
    backupCodes?: string[];
}

export class MfaStatusResponse {
    @ApiProperty({
        description: 'Whether MFA is enabled',
    })
    enabled: boolean;

    @ApiProperty({
        description: 'MFA type if enabled',
        enum: MfaType,
        nullable: true,
    })
    type: MfaType | null;

    @ApiProperty({
        description: 'Number of remaining backup codes',
    })
    backupCodesRemaining: number;
}
