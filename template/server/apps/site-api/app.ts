import '#core/env.js';

import { loadConfig } from '#core/config.js';
import { serve } from '#apps-shared/http.js';
import createApp from './create-app.js';

const { siteApiPort, listenHost } = loadConfig();

serve(createApp(), 'Site API', { port: siteApiPort, host: listenHost });
