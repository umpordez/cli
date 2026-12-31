import '#core/env.js';

import { loadConfig } from '#core/config.js';
import { checkSeedAdminPassword } from '#core/startup-checks.js';
import { serve } from '#apps-shared/http.js';
import createApp from './create-app.js';

const { port, listenHost } = loadConfig();

serve(createApp(), 'Admin API', {
    port,
    host: listenHost,
    onListening: () => {
        void checkSeedAdminPassword();
    }
});
