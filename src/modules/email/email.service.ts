import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import * as Handlebars from 'handlebars';
import * as fs from 'fs';
import * as path from 'path';

export interface EmailOptions {
    to: string;
    subject: string;
    template: string;
    context: Record<string, any>;
}

@Injectable()
export class EmailService {
    private readonly logger = new Logger(EmailService.name);
    private transporter: nodemailer.Transporter;
    private templates: Map<string, Handlebars.TemplateDelegate> = new Map();

    constructor(private configService: ConfigService) {
        this.initializeTransporter();
        this.loadTemplates();
    }

    private initializeTransporter() {
        const host = this.configService.get<string>('email.host');
        const port = this.configService.get<number>('email.port');
        const user = this.configService.get<string>('email.user');
        const pass = this.configService.get<string>('email.pass');

        if (host && user && pass) {
            this.transporter = nodemailer.createTransport({
                host,
                port,
                secure: port === 465,
                auth: { user, pass },
            });
            this.logger.log('Email transporter initialized with SMTP');
        } else {
            // Development: use ethereal.email or console logging
            this.logger.warn('Email SMTP not configured, using development mode');
            this.transporter = nodemailer.createTransport({
                host: 'smtp.ethereal.email',
                port: 587,
                auth: {
                    user: 'dev@ethereal.email',
                    pass: 'dev',
                },
            });
        }
    }

    private loadTemplates() {
        // Register Handlebars helpers
        Handlebars.registerHelper('year', () => new Date().getFullYear());
        Handlebars.registerHelper('formatDate', (date: Date) => {
            return new Date(date).toLocaleDateString('en-US', {
                year: 'numeric',
                month: 'long',
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
            });
        });

        // Pre-compile templates
        const templateNames = [
            'verify-email',
            'reset-password',
            'welcome',
            'login-alert',
            'mfa-enabled',
            'security-alert',
        ];

        for (const name of templateNames) {
            const templatePath = path.join(__dirname, 'templates', `${name}.hbs`);
            if (fs.existsSync(templatePath)) {
                const source = fs.readFileSync(templatePath, 'utf-8');
                this.templates.set(name, Handlebars.compile(source));
            }
        }
    }

    async sendEmail(options: EmailOptions): Promise<boolean> {
        try {
            const template = this.templates.get(options.template);
            const from = this.configService.get<string>('email.from') || 'noreply@authapi.com';

            let html: string;
            if (template) {
                html = template(options.context);
            } else {
                // Fallback to inline template
                html = this.getInlineTemplate(options.template, options.context);
            }

            const result = await this.transporter.sendMail({
                from: `Auth API <${from}>`,
                to: options.to,
                subject: options.subject,
                html,
            });

            this.logger.log(`Email sent to ${options.to}: ${options.subject}`);

            // In development, log the preview URL
            if (result.messageId && this.configService.get('nodeEnv') === 'development') {
                const previewUrl = nodemailer.getTestMessageUrl(result);
                if (previewUrl) {
                    this.logger.debug(`Preview URL: ${previewUrl}`);
                }
            }

            return true;
        } catch (error) {
            this.logger.error(`Failed to send email to ${options.to}`, error);
            return false;
        }
    }

    // ============================================
    // EMAIL METHODS
    // ============================================

    async sendVerificationEmail(email: string, name: string | null, token: string): Promise<boolean> {
        const verifyUrl = `${this.getBaseUrl()}/verify-email?token=${token}`;

        return this.sendEmail({
            to: email,
            subject: 'Verify your email address',
            template: 'verify-email',
            context: {
                name: name || 'User',
                verifyUrl,
                token,
                expiresIn: '24 hours',
            },
        });
    }

    async sendPasswordResetEmail(email: string, name: string | null, token: string): Promise<boolean> {
        const resetUrl = `${this.getBaseUrl()}/reset-password?token=${token}`;

        return this.sendEmail({
            to: email,
            subject: 'Reset your password',
            template: 'reset-password',
            context: {
                name: name || 'User',
                resetUrl,
                token,
                expiresIn: '1 hour',
            },
        });
    }

    async sendWelcomeEmail(email: string, name: string | null): Promise<boolean> {
        return this.sendEmail({
            to: email,
            subject: 'Welcome to Auth API',
            template: 'welcome',
            context: {
                name: name || 'User',
                loginUrl: `${this.getBaseUrl()}/login`,
            },
        });
    }

    async sendLoginAlertEmail(
        email: string,
        name: string | null,
        ipAddress: string,
        userAgent: string,
        location?: string,
    ): Promise<boolean> {
        return this.sendEmail({
            to: email,
            subject: 'New login to your account',
            template: 'login-alert',
            context: {
                name: name || 'User',
                ipAddress,
                userAgent,
                location: location || 'Unknown',
                time: new Date(),
                securityUrl: `${this.getBaseUrl()}/security`,
            },
        });
    }

    async sendMfaEnabledEmail(email: string, name: string | null): Promise<boolean> {
        return this.sendEmail({
            to: email,
            subject: 'Two-factor authentication enabled',
            template: 'mfa-enabled',
            context: {
                name: name || 'User',
                time: new Date(),
            },
        });
    }

    async sendSecurityAlertEmail(
        email: string,
        name: string | null,
        alertType: string,
        details: string,
    ): Promise<boolean> {
        return this.sendEmail({
            to: email,
            subject: `Security Alert: ${alertType}`,
            template: 'security-alert',
            context: {
                name: name || 'User',
                alertType,
                details,
                time: new Date(),
                securityUrl: `${this.getBaseUrl()}/security`,
            },
        });
    }

    // ============================================
    // HELPER METHODS
    // ============================================

    private getBaseUrl(): string {
        return this.configService.get<string>('APP_URL') || 'http://localhost:3000';
    }

    private getInlineTemplate(template: string, context: Record<string, any>): string {
        const styles = `
      <style>
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; line-height: 1.6; color: #333; }
        .container { max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 30px; text-align: center; border-radius: 8px 8px 0 0; }
        .content { background: #fff; padding: 30px; border: 1px solid #e1e1e1; border-top: none; }
        .button { display: inline-block; background: #667eea; color: white; padding: 12px 30px; text-decoration: none; border-radius: 5px; margin: 20px 0; }
        .footer { text-align: center; padding: 20px; color: #666; font-size: 12px; }
        .code { background: #f4f4f4; padding: 10px 20px; font-family: monospace; font-size: 18px; border-radius: 4px; display: inline-block; }
      </style>
    `;

        const templates: Record<string, string> = {
            'verify-email': `
        ${styles}
        <div class="container">
          <div class="header">
            <h1>Verify Your Email</h1>
          </div>
          <div class="content">
            <p>Hello ${context.name},</p>
            <p>Thank you for registering! Please verify your email address by clicking the button below:</p>
            <p style="text-align: center;">
              <a href="${context.verifyUrl}" class="button">Verify Email</a>
            </p>
            <p>Or use this verification code:</p>
            <p style="text-align: center;"><span class="code">${context.token}</span></p>
            <p>This link will expire in ${context.expiresIn}.</p>
          </div>
          <div class="footer">
            <p>© ${new Date().getFullYear()} Auth API. All rights reserved.</p>
          </div>
        </div>
      `,
            'reset-password': `
        ${styles}
        <div class="container">
          <div class="header">
            <h1>Reset Your Password</h1>
          </div>
          <div class="content">
            <p>Hello ${context.name},</p>
            <p>We received a request to reset your password. Click the button below to create a new password:</p>
            <p style="text-align: center;">
              <a href="${context.resetUrl}" class="button">Reset Password</a>
            </p>
            <p>This link will expire in ${context.expiresIn}.</p>
            <p>If you didn't request this, you can safely ignore this email.</p>
          </div>
          <div class="footer">
            <p>© ${new Date().getFullYear()} Auth API. All rights reserved.</p>
          </div>
        </div>
      `,
            'login-alert': `
        ${styles}
        <div class="container">
          <div class="header" style="background: linear-gradient(135deg, #f093fb 0%, #f5576c 100%);">
            <h1>New Login Detected</h1>
          </div>
          <div class="content">
            <p>Hello ${context.name},</p>
            <p>We detected a new login to your account:</p>
            <ul>
              <li><strong>IP Address:</strong> ${context.ipAddress}</li>
              <li><strong>Device:</strong> ${context.userAgent}</li>
              <li><strong>Location:</strong> ${context.location}</li>
              <li><strong>Time:</strong> ${new Date(context.time).toLocaleString()}</li>
            </ul>
            <p>If this wasn't you, please secure your account immediately.</p>
            <p style="text-align: center;">
              <a href="${context.securityUrl}" class="button" style="background: #f5576c;">Review Security</a>
            </p>
          </div>
          <div class="footer">
            <p>© ${new Date().getFullYear()} Auth API. All rights reserved.</p>
          </div>
        </div>
      `,
            'security-alert': `
        ${styles}
        <div class="container">
          <div class="header" style="background: linear-gradient(135deg, #ff6b6b 0%, #c92a2a 100%);">
            <h1>⚠️ Security Alert</h1>
          </div>
          <div class="content">
            <p>Hello ${context.name},</p>
            <p><strong>${context.alertType}</strong></p>
            <p>${context.details}</p>
            <p>Time: ${new Date(context.time).toLocaleString()}</p>
            <p style="text-align: center;">
              <a href="${context.securityUrl}" class="button" style="background: #c92a2a;">Review Account Security</a>
            </p>
          </div>
          <div class="footer">
            <p>© ${new Date().getFullYear()} Auth API. All rights reserved.</p>
          </div>
        </div>
      `,
        };

        return templates[template] || `<p>${JSON.stringify(context)}</p>`;
    }
}
