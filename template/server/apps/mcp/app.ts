import '#core/env.js';

import { loadConfig } from '#core/config.js';
import { serve } from '#apps-shared/http.js';
import createApp from './create-app.js';

const { mcpPort, listenHost = '127.0.0.1' } = loadConfig();

serve(createApp(), 'MCP', { port: mcpPort, host: listenHost });
