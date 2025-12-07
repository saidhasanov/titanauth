import {
    Controller,
    Post,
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
import { Throttle } from '@nestjs/throttler';
import { AuthService } from './auth.service';
import {
    RegisterDto,
    LoginDto,
    RefreshTokenDto,
    ForgotPasswordDto,
    ResetPasswordDto,
    ChangePasswordDto,
    VerifyEmailDto,
    LoginResponse,
    RegisterResponse,
    AuthTokensResponse,
    MessageResponse,
} from './dto';
import { Public, CurrentUser, RequestInfo } from '../../common/decorators';
import type { RequestMetadata } from '../../common/decorators';
import { JwtAuthGuard } from '../../common/guards';

@ApiTags('Authentication')
@Controller('auth')
export class AuthController {
    constructor(private readonly authService: AuthService) { }

    @Post('register')
    @Public()
    @Throttle({ default: { limit: 3, ttl: 60000 } })
    @HttpCode(HttpStatus.CREATED)
    @ApiOperation({ summary: 'Register a new user' })
    @ApiResponse({
        status: 201,
        description: 'User successfully registered',
        type: RegisterResponse,
    })
    @ApiResponse({ status: 400, description: 'Validation error' })
    @ApiResponse({ status: 409, description: 'User already exists' })
    @ApiResponse({ status: 429, description: 'Too many requests' })
    async register(
        @Body() dto: RegisterDto,
        @RequestInfo() metadata: RequestMetadata,
    ): Promise<RegisterResponse> {
        return this.authService.register(dto, metadata);
    }

    @Post('login')
    @Public()
    @Throttle({ default: { limit: 5, ttl: 60000 } })
    @HttpCode(HttpStatus.OK)
    @ApiOperation({ summary: 'Login with email and password' })
    @ApiResponse({
        status: 200,
        description: 'Login successful',
        type: LoginResponse,
    })
    @ApiResponse({ status: 401, description: 'Invalid credentials' })
    @ApiResponse({ status: 429, description: 'Too many requests' })
    async login(
        @Body() dto: LoginDto,
        @RequestInfo() metadata: RequestMetadata,
    ): Promise<LoginResponse> {
        return this.authService.login(dto, metadata);
    }

    @Post('refresh')
    @Public()
    @Throttle({ default: { limit: 10, ttl: 60000 } })
    @HttpCode(HttpStatus.OK)
    @ApiOperation({ summary: 'Refresh access token using refresh token' })
    @ApiResponse({
        status: 200,
        description: 'Tokens refreshed successfully',
        type: AuthTokensResponse,
    })
    @ApiResponse({ status: 401, description: 'Invalid or expired refresh token' })
    async refresh(
        @Body() dto: RefreshTokenDto,
        @RequestInfo() metadata: RequestMetadata,
    ): Promise<AuthTokensResponse> {
        return this.authService.refreshTokens(dto, metadata);
    }

    @Post('logout')
    @UseGuards(JwtAuthGuard)
    @HttpCode(HttpStatus.OK)
    @ApiBearerAuth()
    @ApiOperation({ summary: 'Logout and revoke all tokens' })
    @ApiResponse({
        status: 200,
        description: 'Logged out successfully',
        type: MessageResponse,
    })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    async logout(
        @CurrentUser('sub') userId: string,
        @RequestInfo() metadata: RequestMetadata,
    ): Promise<MessageResponse> {
        await this.authService.logout(userId, metadata);
        return { message: 'Logged out successfully' };
    }

    @Post('verify-email')
    @Public()
    @HttpCode(HttpStatus.OK)
    @ApiOperation({ summary: 'Verify email address' })
    @ApiResponse({
        status: 200,
        description: 'Email verified successfully',
        type: MessageResponse,
    })
    @ApiResponse({ status: 400, description: 'Invalid or expired token' })
    async verifyEmail(
        @Body() dto: VerifyEmailDto,
        @RequestInfo() metadata: RequestMetadata,
    ): Promise<MessageResponse> {
        await this.authService.verifyEmail(dto.token, metadata);
        return { message: 'Email verified successfully' };
    }

    @Post('forgot-password')
    @Public()
    @Throttle({ default: { limit: 3, ttl: 3600000 } }) // 3 per hour
    @HttpCode(HttpStatus.OK)
    @ApiOperation({ summary: 'Request password reset' })
    @ApiResponse({
        status: 200,
        description: 'If the email exists, a reset link has been sent',
        type: MessageResponse,
    })
    async forgotPassword(
        @Body() dto: ForgotPasswordDto,
        @RequestInfo() metadata: RequestMetadata,
    ): Promise<MessageResponse> {
        await this.authService.forgotPassword(dto, metadata);
        return { message: 'If the email exists, a reset link has been sent' };
    }

    @Post('reset-password')
    @Public()
    @HttpCode(HttpStatus.OK)
    @ApiOperation({ summary: 'Reset password with token' })
    @ApiResponse({
        status: 200,
        description: 'Password reset successfully',
        type: MessageResponse,
    })
    @ApiResponse({ status: 400, description: 'Invalid or expired token' })
    async resetPassword(
        @Body() dto: ResetPasswordDto,
        @RequestInfo() metadata: RequestMetadata,
    ): Promise<MessageResponse> {
        await this.authService.resetPassword(dto, metadata);
        return { message: 'Password reset successfully' };
    }

    @Post('change-password')
    @UseGuards(JwtAuthGuard)
    @HttpCode(HttpStatus.OK)
    @ApiBearerAuth()
    @ApiOperation({ summary: 'Change password for authenticated user' })
    @ApiResponse({
        status: 200,
        description: 'Password changed successfully',
        type: MessageResponse,
    })
    @ApiResponse({ status: 401, description: 'Current password is incorrect' })
    async changePassword(
        @CurrentUser('sub') userId: string,
        @Body() dto: ChangePasswordDto,
        @RequestInfo() metadata: RequestMetadata,
    ): Promise<MessageResponse> {
        await this.authService.changePassword(userId, dto, metadata);
        return { message: 'Password changed successfully' };
    }
}
