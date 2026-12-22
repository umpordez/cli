import '#core/env.js';

import { loadConfig } from '#core/config.js';
import { serve } from '#shared/http.js';
import createApp from './create-app.js';

serve(createApp(), 'Site API', loadConfig().siteApiPort);
