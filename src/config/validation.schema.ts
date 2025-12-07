import * as Joi from 'joi';

export const validationSchema = Joi.object({
    // Application
    NODE_ENV: Joi.string()
        .valid('development', 'production', 'test')
        .default('development'),
    PORT: Joi.number().default(3000),
    API_PREFIX: Joi.string().default('api/v1'),

    // Database
    DATABASE_URL: Joi.string().required(),

    // JWT
    JWT_ACCESS_SECRET: Joi.string().min(32).required(),
    JWT_ACCESS_EXPIRES_IN: Joi.string().default('15m'),
    JWT_REFRESH_SECRET: Joi.string().min(32).required(),
    JWT_REFRESH_EXPIRES_IN: Joi.string().default('7d'),

    // Argon2
    ARGON_MEMORY_COST: Joi.number().default(65536),
    ARGON_TIME_COST: Joi.number().default(3),
    ARGON_PARALLELISM: Joi.number().default(4),

    // Rate Limiting
    THROTTLE_TTL: Joi.number().default(60000),
    THROTTLE_LIMIT: Joi.number().default(100),
    AUTH_THROTTLE_TTL: Joi.number().default(60000),
    AUTH_THROTTLE_LIMIT: Joi.number().default(5),

    // CORS
    CORS_ORIGINS: Joi.string().default('http://localhost:3000'),

    // MFA
    MFA_APP_NAME: Joi.string().default('Auth API Service'),
    MFA_BACKUP_CODES_COUNT: Joi.number().default(10),
});
