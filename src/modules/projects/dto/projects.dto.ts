import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
    IsString,
    IsNotEmpty,
    IsOptional,
    IsArray,
    IsBoolean,
    IsObject,
    MaxLength,
    Matches,
    IsUUID,
} from 'class-validator';

export class CreateProjectDto {
    @ApiProperty({
        description: 'Organization ID',
        example: '550e8400-e29b-41d4-a716-446655440000',
    })
    @IsUUID()
    @IsNotEmpty()
    organizationId: string;

    @ApiProperty({
        description: 'Project name',
        example: 'My Web App',
    })
    @IsString()
    @IsNotEmpty()
    @MaxLength(100)
    name: string;

    @ApiPropertyOptional({
        description: 'Project slug (URL-friendly identifier)',
        example: 'my-web-app',
    })
    @IsString()
    @IsOptional()
    @MaxLength(50)
    @Matches(/^[a-z0-9-]+$/, {
        message: 'Slug must contain only lowercase letters, numbers, and hyphens',
    })
    slug?: string;

    @ApiPropertyOptional({
        description: 'Project description',
        example: 'My awesome web application',
    })
    @IsString()
    @IsOptional()
    @MaxLength(500)
    description?: string;

    @ApiPropertyOptional({
        description: 'Allowed CORS origins',
        example: ['https://myapp.com', 'https://staging.myapp.com'],
    })
    @IsArray()
    @IsString({ each: true })
    @IsOptional()
    allowedOrigins?: string[];
}

export class UpdateProjectDto {
    @ApiPropertyOptional({
        description: 'Project name',
        example: 'My Updated App',
    })
    @IsString()
    @IsOptional()
    @MaxLength(100)
    name?: string;

    @ApiPropertyOptional({
        description: 'Project description',
    })
    @IsString()
    @IsOptional()
    @MaxLength(500)
    description?: string;

    @ApiPropertyOptional({
        description: 'Allowed CORS origins',
        example: ['https://myapp.com'],
    })
    @IsArray()
    @IsString({ each: true })
    @IsOptional()
    allowedOrigins?: string[];

    @ApiPropertyOptional({
        description: 'Password policy configuration',
        example: { minLength: 10, requireSpecialChars: true },
    })
    @IsObject()
    @IsOptional()
    passwordPolicy?: Record<string, any>;

    @ApiPropertyOptional({
        description: 'Session configuration',
        example: { accessTokenTtl: 900, refreshTokenTtl: 604800 },
    })
    @IsObject()
    @IsOptional()
    sessionConfig?: Record<string, any>;

    @ApiPropertyOptional({
        description: 'Whether MFA is required for all users',
    })
    @IsBoolean()
    @IsOptional()
    mfaRequired?: boolean;

    @ApiPropertyOptional({
        description: 'Whether the project is active',
    })
    @IsBoolean()
    @IsOptional()
    isActive?: boolean;
}

// Response DTOs

export class ProjectResponse {
    @ApiProperty()
    id: string;

    @ApiProperty()
    organizationId: string;

    @ApiProperty()
    name: string;

    @ApiProperty()
    slug: string;

    @ApiProperty({ nullable: true })
    description: string | null;

    @ApiProperty()
    allowedOrigins: string[];

    @ApiProperty()
    passwordPolicy: Record<string, any>;

    @ApiProperty()
    sessionConfig: Record<string, any>;

    @ApiProperty()
    mfaRequired: boolean;

    @ApiProperty()
    isActive: boolean;

    @ApiProperty()
    createdAt: Date;
}
