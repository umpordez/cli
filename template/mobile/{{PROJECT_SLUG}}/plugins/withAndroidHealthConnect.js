const { withAndroidManifest } = require('@expo/config-plugins');

module.exports = function withAndroidHealthConnect(config, props) {
    const requestedPermissions = (props?.permissions ?? []).map(
        p => `android.permission.health.${p}`
    );

    return withAndroidManifest(config, (config) => {
        const manifest = config.modResults.manifest;

        if (!manifest['uses-permission']) {
            manifest['uses-permission'] = [];
        }
        const perms = manifest['uses-permission'];
        for (const perm of requestedPermissions) {
            const exists = perms.find(p =>
                p.$?.['android:name'] === perm
            );
            if (!exists) {
                perms.push({ $: { 'android:name': perm } });
            }
        }

        if (!manifest['queries']) {
            manifest['queries'] = [{}];
        }
        const q = manifest['queries'][0];

        if (!q['package']) {
            q['package'] = [];
        }
        const HEALTHDATA_PKG = 'com.google.android.apps.healthdata';
        if (!q['package'].find(p =>
            p.$?.['android:name'] === HEALTHDATA_PKG
        )) {
            q['package'].push({
                $: { 'android:name': HEALTHDATA_PKG }
            });
        }

        if (!q['intent']) {
            q['intent'] = [];
        }
        const rationaleAction =
            'androidx.health.ACTION_SHOW_PERMISSIONS_RATIONALE';
        const hasRationale = q['intent'].find(i =>
            i['action']?.[0]?.['$']?.['android:name'] === rationaleAction
        );
        if (!hasRationale) {
            q['intent'].push({
                action: [{ $: { 'android:name': rationaleAction } }]
            });
        }

        return config;
    });
};
