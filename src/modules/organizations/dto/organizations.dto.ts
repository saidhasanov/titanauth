import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
    IsString,
    IsNotEmpty,
    IsOptional,
    IsEmail,
    IsEnum,
    MaxLength,
    Matches,
    IsUUID,
} from 'class-validator';
import { OrganizationRole } from '@prisma/client';

export class CreateOrganizationDto {
    @ApiProperty({
        description: 'Organization name',
        example: 'Acme Inc.',
    })
    @IsString()
    @IsNotEmpty()
    @MaxLength(100)
    name: string;

    @ApiPropertyOptional({
        description: 'Organization slug (URL-friendly identifier)',
        example: 'acme-inc',
    })
    @IsString()
    @IsOptional()
    @MaxLength(50)
    @Matches(/^[a-z0-9-]+$/, {
        message: 'Slug must contain only lowercase letters, numbers, and hyphens',
    })
    slug?: string;
}

export class UpdateOrganizationDto {
    @ApiPropertyOptional({
        description: 'Organization name',
        example: 'Acme Corporation',
    })
    @IsString()
    @IsOptional()
    @MaxLength(100)
    name?: string;
}

export class InviteMemberDto {
    @ApiProperty({
        description: 'Email of the user to invite',
        example: 'newmember@example.com',
    })
    @IsEmail()
    @IsNotEmpty()
    email: string;

    @ApiPropertyOptional({
        description: 'Role to assign',
        enum: OrganizationRole,
        default: 'MEMBER',
    })
    @IsEnum(OrganizationRole)
    @IsOptional()
    role?: OrganizationRole = OrganizationRole.MEMBER;
}

export class UpdateMemberRoleDto {
    @ApiProperty({
        description: 'New role for the member',
        enum: OrganizationRole,
    })
    @IsEnum(OrganizationRole)
    @IsNotEmpty()
    role: OrganizationRole;
}

// Response DTOs

export class OrganizationResponse {
    @ApiProperty()
    id: string;

    @ApiProperty()
    name: string;

    @ApiProperty()
    slug: string;

    @ApiProperty()
    ownerId: string;

    @ApiProperty()
    createdAt: Date;

    @ApiProperty()
    memberCount?: number;
}

export class OrganizationMemberResponse {
    @ApiProperty()
    id: string;

    @ApiProperty()
    userId: string;

    @ApiProperty()
    email: string;

    @ApiProperty()
    name: string | null;

    @ApiProperty({ enum: OrganizationRole })
    role: OrganizationRole;

    @ApiProperty()
    createdAt: Date;
}
