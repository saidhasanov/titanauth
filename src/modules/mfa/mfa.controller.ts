import {
    Controller,
    Post,
    Get,
    Body,
    HttpCode,
    HttpStatus,
    UseGuards,
} from '@nestjs/common';
import {
    ApiTags,
    ApiOperation,
    ApiResponse,
    ApiBearerAuth,
} from '@nestjs/swagger';
import { MfaService } from './mfa.service';
import {
    SetupMfaDto,
    VerifyMfaSetupDto,
    DisableMfaDto,
    MfaSetupResponse,
    MfaVerifyResponse,
    MfaStatusResponse,
} from './dto';
import { CurrentUser, RequestInfo } from '../../common/decorators';
import type { RequestMetadata } from '../../common/decorators';
import { JwtAuthGuard } from '../../common/guards';

@ApiTags('Multi-Factor Authentication')
@Controller('mfa')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class MfaController {
    constructor(private readonly mfaService: MfaService) { }

    @Get('status')
    @HttpCode(HttpStatus.OK)
    @ApiOperation({ summary: 'Get MFA status for current user' })
    @ApiResponse({
        status: 200,
        description: 'MFA status',
        type: MfaStatusResponse,
    })
    async getStatus(@CurrentUser('sub') userId: string): Promise<MfaStatusResponse> {
        return this.mfaService.getMfaStatus(userId);
    }

    @Post('setup')
    @HttpCode(HttpStatus.OK)
    @ApiOperation({ summary: 'Setup MFA (get TOTP secret and QR code)' })
    @ApiResponse({
        status: 200,
        description: 'MFA setup information',
        type: MfaSetupResponse,
    })
    async setup(
        @CurrentUser('sub') userId: string,
        @Body() dto: SetupMfaDto,
        @RequestInfo() metadata: RequestMetadata,
    ): Promise<MfaSetupResponse> {
        return this.mfaService.setupMfa(userId, dto, metadata);
    }

    @Post('verify-setup')
    @HttpCode(HttpStatus.OK)
    @ApiOperation({ summary: 'Verify TOTP code to complete MFA setup' })
    @ApiResponse({
        status: 200,
        description: 'MFA enabled with backup codes',
        type: MfaVerifyResponse,
    })
    @ApiResponse({ status: 400, description: 'Invalid TOTP code' })
    async verifySetup(
        @CurrentUser('sub') userId: string,
        @Body() dto: VerifyMfaSetupDto,
        @RequestInfo() metadata: RequestMetadata,
    ): Promise<MfaVerifyResponse> {
        return this.mfaService.verifyMfaSetup(userId, dto, metadata);
    }

    @Post('disable')
    @HttpCode(HttpStatus.OK)
    @ApiOperation({ summary: 'Disable MFA' })
    @ApiResponse({
        status: 200,
        description: 'MFA disabled successfully',
    })
    @ApiResponse({ status: 400, description: 'Invalid MFA code' })
    @ApiResponse({ status: 401, description: 'Invalid password' })
    async disable(
        @CurrentUser('sub') userId: string,
        @Body() dto: DisableMfaDto,
        @RequestInfo() metadata: RequestMetadata,
    ): Promise<{ message: string }> {
        await this.mfaService.disableMfa(userId, dto, metadata);
        return { message: 'MFA disabled successfully' };
    }

    @Post('regenerate-backup-codes')
    @HttpCode(HttpStatus.OK)
    @ApiOperation({ summary: 'Regenerate backup codes' })
    @ApiResponse({
        status: 200,
        description: 'New backup codes generated',
        schema: {
            type: 'object',
            properties: {
                backupCodes: {
                    type: 'array',
                    items: { type: 'string' },
                },
            },
        },
    })
    async regenerateBackupCodes(
        @CurrentUser('sub') userId: string,
        @Body('password') password: string,
        @RequestInfo() metadata: RequestMetadata,
    ): Promise<{ backupCodes: string[] }> {
        const backupCodes = await this.mfaService.regenerateBackupCodes(
            userId,
            password,
            metadata,
        );
        return { backupCodes };
    }
}
