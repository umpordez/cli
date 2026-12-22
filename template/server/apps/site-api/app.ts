import '#core/env.js';

import { loadConfig } from '#core/config.js';
import { serve } from '#shared/http.js';
import createApp from './create-app.js';

// loadConfig() stops here, with the reason, when .env is wrong.
serve(createApp(), 'Site API', loadConfig().siteApiPort);
