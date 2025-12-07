import { Module } from '@nestjs/common';
import { ApiKeysController, ApiKeysSingleController } from './api-keys.controller';
import { ApiKeysService } from './api-keys.service';

@Module({
    controllers: [ApiKeysController, ApiKeysSingleController],
    providers: [ApiKeysService],
    exports: [ApiKeysService],
})
export class ApiKeysModule { }
