import { Logger } from '@nestjs/common';
import { createApp } from './app.js';
import { config } from './config.js';

const app = await createApp();
await app.listen(config.port, config.host);
new Logger('Agro Dwar').log(`Running on http://localhost:${config.port}/v1`);
