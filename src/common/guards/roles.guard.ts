import {
    Injectable,
    CanActivate,
    ExecutionContext,
    ForbiddenException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { OrganizationRole } from '@prisma/client';
import { ROLES_KEY } from '../decorators/roles.decorator';

@Injectable()
export class RolesGuard implements CanActivate {
    constructor(private reflector: Reflector) { }

    canActivate(context: ExecutionContext): boolean {
        const requiredRoles = this.reflector.getAllAndOverride<OrganizationRole[]>(
            ROLES_KEY,
            [context.getHandler(), context.getClass()],
        );

        if (!requiredRoles || requiredRoles.length === 0) {
            return true;
        }

        const request = context.switchToHttp().getRequest();
        const userRole = request.userRole as OrganizationRole;

        if (!userRole) {
            throw new ForbiddenException('Role information not found');
        }

        // Role hierarchy: OWNER > ADMIN > MEMBER
        const roleHierarchy: Record<OrganizationRole, number> = {
            OWNER: 3,
            ADMIN: 2,
            MEMBER: 1,
        };

        const userRoleLevel = roleHierarchy[userRole];
        const hasRequiredRole = requiredRoles.some(
            (role) => userRoleLevel >= roleHierarchy[role],
        );

        if (!hasRequiredRole) {
            throw new ForbiddenException('Insufficient permissions');
        }

        return true;
    }
}
