import '#core/env.js';

import { loadConfig } from '#core/config.js';
import { checkSeedAdminPassword } from '#core/startup-checks.js';
import { serve } from '#shared/http.js';
import createApp from './create-app.js';

serve(createApp(), 'Admin API', loadConfig().port, () => {
    void checkSeedAdminPassword();
});
