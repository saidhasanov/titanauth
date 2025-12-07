import { ApiProperty } from '@nestjs/swagger';

export class AuthTokensResponse {
    @ApiProperty({
        description: 'JWT access token (short-lived)',
        example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
    })
    accessToken: string;

    @ApiProperty({
        description: 'JWT refresh token (long-lived)',
        example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
    })
    refreshToken: string;

    @ApiProperty({
        description: 'Access token expiration time in seconds',
        example: 900,
    })
    expiresIn: number;

    @ApiProperty({
        description: 'Token type',
        example: 'Bearer',
    })
    tokenType: string;
}

export class UserResponse {
    @ApiProperty({
        description: 'User ID',
        example: '550e8400-e29b-41d4-a716-446655440000',
    })
    id: string;

    @ApiProperty({
        description: 'User email',
        example: 'user@example.com',
    })
    email: string;

    @ApiProperty({
        description: 'User display name',
        example: 'John Doe',
        nullable: true,
    })
    name: string | null;

    @ApiProperty({
        description: 'User avatar URL',
        example: 'https://example.com/avatar.jpg',
        nullable: true,
    })
    avatarUrl: string | null;

    @ApiProperty({
        description: 'Whether email is verified',
        example: true,
    })
    isEmailVerified: boolean;

    @ApiProperty({
        description: 'Account creation date',
        example: '2024-01-15T10:30:00.000Z',
    })
    createdAt: Date;
}

export class LoginResponse {
    @ApiProperty({
        description: 'User information',
    })
    user: UserResponse;

    @ApiProperty({
        description: 'Authentication tokens',
    })
    tokens: AuthTokensResponse;

    @ApiProperty({
        description: 'Whether MFA verification is required',
        example: false,
    })
    mfaRequired: boolean;

    @ApiProperty({
        description: 'MFA pending token (if MFA required)',
        example: 'mfa_pending_token_123',
        nullable: true,
    })
    mfaPendingToken?: string;
}

export class RegisterResponse {
    @ApiProperty({
        description: 'User information',
    })
    user: UserResponse;

    @ApiProperty({
        description: 'Message about email verification',
        example: 'Registration successful. Please check your email to verify your account.',
    })
    message: string;
}

export class MessageResponse {
    @ApiProperty({
        description: 'Response message',
        example: 'Operation completed successfully',
    })
    message: string;
}
