import { createParamDecorator, ExecutionContext } from '@nestjs/common';

export interface CurrentUserPayload {
    sub: string;        // User ID
    email: string;
    projectId?: string;
    sessionId?: string;
    iat?: number;
    exp?: number;
}

export const CurrentUser = createParamDecorator(
    (data: keyof CurrentUserPayload | undefined, ctx: ExecutionContext): CurrentUserPayload | any => {
        const request = ctx.switchToHttp().getRequest();
        const user = request.user as CurrentUserPayload;

        if (data) {
            return user?.[data];
        }

        return user;
    },
);
