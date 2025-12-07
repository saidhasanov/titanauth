import { ApiProperty } from '@nestjs/swagger';
import {
    IsEmail,
    IsNotEmpty,
    IsString,
    MinLength,
    MaxLength,
    Matches,
    IsOptional,
} from 'class-validator';

export class RegisterDto {
    @ApiProperty({
        description: 'User email address',
        example: 'user@example.com',
    })
    @IsEmail({}, { message: 'Please provide a valid email address' })
    @IsNotEmpty({ message: 'Email is required' })
    email: string;

    @ApiProperty({
        description: 'User password (min 8 chars, must include uppercase, lowercase, and number)',
        example: 'SecurePass123',
        minLength: 8,
        maxLength: 128,
    })
    @IsString()
    @IsNotEmpty({ message: 'Password is required' })
    @MinLength(8, { message: 'Password must be at least 8 characters long' })
    @MaxLength(128, { message: 'Password must not exceed 128 characters' })
    @Matches(
        /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/,
        {
            message: 'Password must contain at least one uppercase letter, one lowercase letter, and one number',
        },
    )
    password: string;

    @ApiProperty({
        description: 'User display name',
        example: 'John Doe',
        required: false,
    })
    @IsOptional()
    @IsString()
    @MaxLength(100)
    name?: string;
}

export class LoginDto {
    @ApiProperty({
        description: 'User email address',
        example: 'user@example.com',
    })
    @IsEmail({}, { message: 'Please provide a valid email address' })
    @IsNotEmpty({ message: 'Email is required' })
    email: string;

    @ApiProperty({
        description: 'User password',
        example: 'SecurePass123',
    })
    @IsString()
    @IsNotEmpty({ message: 'Password is required' })
    password: string;
}

export class RefreshTokenDto {
    @ApiProperty({
        description: 'Refresh token',
        example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
    })
    @IsString()
    @IsNotEmpty({ message: 'Refresh token is required' })
    refreshToken: string;
}

export class VerifyEmailDto {
    @ApiProperty({
        description: 'Email verification token',
        example: 'abc123def456',
    })
    @IsString()
    @IsNotEmpty({ message: 'Verification token is required' })
    token: string;
}

export class ForgotPasswordDto {
    @ApiProperty({
        description: 'User email address',
        example: 'user@example.com',
    })
    @IsEmail({}, { message: 'Please provide a valid email address' })
    @IsNotEmpty({ message: 'Email is required' })
    email: string;
}

export class ResetPasswordDto {
    @ApiProperty({
        description: 'Password reset token',
        example: 'abc123def456',
    })
    @IsString()
    @IsNotEmpty({ message: 'Reset token is required' })
    token: string;

    @ApiProperty({
        description: 'New password',
        example: 'NewSecurePass123',
        minLength: 8,
        maxLength: 128,
    })
    @IsString()
    @IsNotEmpty({ message: 'New password is required' })
    @MinLength(8, { message: 'Password must be at least 8 characters long' })
    @MaxLength(128, { message: 'Password must not exceed 128 characters' })
    @Matches(
        /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/,
        {
            message: 'Password must contain at least one uppercase letter, one lowercase letter, and one number',
        },
    )
    newPassword: string;
}

export class ChangePasswordDto {
    @ApiProperty({
        description: 'Current password',
        example: 'OldSecurePass123',
    })
    @IsString()
    @IsNotEmpty({ message: 'Current password is required' })
    currentPassword: string;

    @ApiProperty({
        description: 'New password',
        example: 'NewSecurePass123',
        minLength: 8,
        maxLength: 128,
    })
    @IsString()
    @IsNotEmpty({ message: 'New password is required' })
    @MinLength(8, { message: 'Password must be at least 8 characters long' })
    @MaxLength(128, { message: 'Password must not exceed 128 characters' })
    @Matches(
        /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/,
        {
            message: 'Password must contain at least one uppercase letter, one lowercase letter, and one number',
        },
    )
    newPassword: string;
}
