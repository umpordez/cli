import { before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PRESETS, resolveDetails } from '../core/details.mjs';
import { addToProject } from '../commands/add.mjs';
import { setInProject } from '../commands/set.mjs';
import { changeDetail } from '../core/change-details.mjs';
import { syncProject } from '../core/sync/sync-project.mjs';
import { assertHas, assertLacks } from './assert-text.mjs';
import { root, scaffold as scaffoldApp } from './project.mjs';

const DOMAIN = 'meuapp.com.br';
const scaffold = (preset, id, answers = {}) => scaffoldApp(
    preset, id, { domain: DOMAIN, ...answers }
);
const withSite = preset => ({
    components: { ...PRESETS[preset].details.components, site: true }
});

const available = command =>
    spawnSync('sh', ['-c', `command -v ${command}`]).status === 0;

const SITE = 'misc/systemd/meu-app-site.service';
const API = 'misc/systemd/meu-app-api.service';
const SITE_API = 'misc/systemd/meu-app-site-api.service';
const MCP = 'misc/systemd/meu-app-mcp.service';
const withMcp = preset => ({
    components: { ...PRESETS[preset].details.components, mcp: true }
});
const KINDS = {
    'site only': {
        make: id => scaffold('local', id, withSite('local')),
        units: [SITE],
        hosts: [DOMAIN]
    },
    'server only': {
        make: id => scaffold('mobile-api', id),
        units: [API, SITE_API],
        hosts: [`api.${DOMAIN}`, `api-site.${DOMAIN}`]
    },
    'server and site': {
        make: id => scaffold('mobile-api', id, withSite('mobile-api')),
        units: [API, SITE_API, SITE],
        hosts: [DOMAIN, `api.${DOMAIN}`, `api-site.${DOMAIN}`]
    },
    'server, admin and site': {
        make: id => scaffold('web', id),
        units: [API, SITE_API, SITE],
        hosts: [DOMAIN, `app.${DOMAIN}`, `api.${DOMAIN}`,
            `api-site.${DOMAIN}`]
    },
    everything: {
        make: id => scaffold('saas', id),
        units: [API, SITE_API, SITE],
        hosts: [DOMAIN, `app.${DOMAIN}`, `api.${DOMAIN}`,
            `api-site.${DOMAIN}`]
    },
    'mcp only': {
        make: id => scaffold('mcp', id),
        units: [MCP],
        hosts: [`mcp.${DOMAIN}`]
    },
    'server, admin, site and mcp': {
        make: id => scaffold('web', id, withMcp('web')),
        units: [API, SITE_API, SITE, MCP],
        hosts: [DOMAIN, `app.${DOMAIN}`, `api.${DOMAIN}`,
            `api-site.${DOMAIN}`, `mcp.${DOMAIN}`]
    },
    'server and mcp': {
        make: id => scaffold('mobile-api', id, withMcp('mobile-api')),
        units: [API, SITE_API, MCP],
        hosts: [`api.${DOMAIN}`, `api-site.${DOMAIN}`, `mcp.${DOMAIN}`]
    },
    'site and mcp': {
        make: id => scaffold('local', id, {
            components: {
                ...withSite('local').components, mcp: true
            }
        }),
        units: [SITE, MCP],
        hosts: [DOMAIN, `mcp.${DOMAIN}`]
    }
};
const SHARED = ['misc/logrotate.conf', 'misc/nginx-http.conf',
    'misc/nginx.conf'];
const SCRIPTS = ['cert', 'deploy', 'nginx', 'setup']
    .map(name => `scripts/deploy/${name}.sh`);

function service(text) {
    const out = {};
    const [, body] = text.match(/\[Service\]\n([^]*?)\n\[/);
    for (const line of body.split('\n').filter(Boolean)) {
        assert.match(line, /^([A-Za-z]+=.+|CapabilityBoundingSet=)$/, line);
        const [key, ...value] = line.split('=');
        (out[key] ??= []).push(value.join('='));
    }
    return out;
}

const environment = unit => Object.fromEntries(
    service(unit).Environment.map(pair => pair.split(/=(.*)/).slice(0, 2))
);

const envSample = text => Object.fromEntries(
    [...text.matchAll(/^([A-Z_]+)=(.*)$/gm)].map(m => [m[1], m[2]])
);

function nginxTest(file, certs, work) {
    fs.mkdirSync(work, { recursive: true });
    const site = path.join(work, 'site.conf');
    fs.writeFileSync(site, fs.readFileSync(file, 'utf8')
        .replaceAll('/etc/letsencrypt', certs)
        .replace(/^(\s*listen .*?)(80|443)\b/gm,
            (_, before, port) => `${before}${8000 + Number(port)}`));
    const main = path.join(work, 'nginx.conf');
    const temporary = ['client_body', 'proxy', 'fastcgi', 'uwsgi', 'scgi']
        .map(kind => `${kind}_temp_path ${work}/${kind};`).join(' ');
    fs.writeFileSync(main, `pid ${work}/nginx.pid;\n`
        + `error_log ${work}/error.log;\nevents {}\n`
        + `http { access_log off; ${temporary} include ${site}; }\n`);
    return spawnSync('nginx', ['-t', '-p', work, '-c', main], {
        encoding: 'utf8'
    });
}

function fakeCertificate(dir, name) {
    const live = path.join(dir, 'live', name);
    fs.mkdirSync(live, { recursive: true });
    execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048',
        '-nodes', '-days', '2', '-subj', `/CN=${name}`,
        '-keyout', path.join(live, 'privkey.pem'),
        '-out', path.join(live, 'fullchain.pem')], { stdio: 'ignore' });
    fs.writeFileSync(path.join(dir, 'options-ssl-nginx.conf'), '');
    execFileSync('openssl', ['dhparam', '-dsaparam', '-out',
        path.join(dir, 'ssl-dhparams.pem'), '2048'], { stdio: 'ignore' });
}

describe('deploy kit', () => {
    for (const [kind, { make, units, hosts }] of Object.entries(KINDS)) {
        const id = `kit-${kind.replaceAll(/[ ,]+/g, '-')}`;

        it(`${kind}: the right files, nothing left to fill in`,
            async () => {
                const p = await make(id);
                assert.deepEqual(
                    p.list('misc'), [...SHARED, ...units].sort()
                );
                for (const rel of SCRIPTS) {
                    assert.ok(p.has(rel), rel);
                }
                assert.match(p.read('README.md'), /^## Production$/m);
                assert.equal(
                    p.has('scripts/app/bump-version.sh'), p.has('mobile')
                );
                if (!p.has('mobile')) {
                    assert.deepEqual(p.list('scripts'), [
                        ...SCRIPTS, 'scripts/github-release.mjs'
                    ].sort());
                }

                for (const rel of [...p.list('misc'), ...SCRIPTS,
                    'README.md']) {
                    const text = p.read(rel);
                    assert.doesNotMatch(text, /\{\{|\}\}/, rel);
                    assert.doesNotMatch(text, /__[A-Z]+__/, rel);
                    assert.doesNotMatch(text, /^\s*#: /m, rel);
                    assert.doesNotMatch(text, /<!-- (if|end)/, rel);
                    assert.doesNotMatch(
                        text.replace(/^# .+\n+/, ''), /\n{3,}/, rel
                    );
                }
                for (const rel of SCRIPTS) {
                    execFileSync('bash', ['-n', path.join(p.dir, rel)]);
                    assert.ok(fs.statSync(path.join(p.dir, rel)).mode
                        & 0o100, `${rel} runs`);
                    assertHas(execFileSync(
                        'bash', [path.join(p.dir, rel), '--help'],
                        { encoding: 'utf8' }
                    ), 'ON THE SERVER', rel);
                }
            });

        it(`${kind}: every unit is valid as it is`, async () => {
            const p = await make(id);
            for (const rel of units) {
                const s = service(p.read(rel));
                assert.match(s.User[0], /^[a-z_][a-z0-9_-]*$/, rel);
                assert.equal(s.Group[0], s.User[0], rel);
                assert.match(s.ExecStart[0],
                    /^\/[\w./-]+\/node \S+\.js( --http)?$/);
                assert.match(s.WorkingDirectory[0],
                    /^\/apps\/meu-app\/builds\/[\w/]+$/);
                assert.deepEqual(s.Restart, ['always']);
                assert.match(s.RestartSec[0], /^\d+$/);
                assert.match(s.MemoryMax[0], /^\d+M$/);
                assert.match(s.StandardOutput[0],
                    /^append:\/apps\/meu-app\/log\/[\w-]+\.log$/);
                assert.deepEqual(s.ProtectSystem, ['strict'], rel);
                assert.deepEqual(s.ReadWritePaths, ['/apps/meu-app/log']);
                assert.deepEqual(s.ProtectHome, ['read-only'], rel);
                assert.deepEqual(s.CapabilityBoundingSet, [''], rel);
                assert.deepEqual(s.UMask, ['0077'], rel);
                for (const key of ['NoNewPrivileges', 'PrivateTmp',
                    'PrivateDevices', 'ProtectKernelTunables',
                    'ProtectKernelModules', 'ProtectControlGroups',
                    'RestrictSUIDSGID', 'LockPersonality']) {
                    assert.deepEqual(s[key], ['true'], `${rel} ${key}`);
                }
                assert.deepEqual(s.RestrictAddressFamilies,
                    ['AF_INET AF_INET6 AF_UNIX'], rel);
                const env = environment(p.read(rel));
                assert.equal(env.NODE_ENV, 'production', rel);
                assert.doesNotMatch(Object.keys(env).join(' '),
                    /SECRET|PASSWORD|KEY|TOKEN/, rel);
                if (available('systemd-analyze')) {
                    const unit = path.join(p.dir, path.basename(rel));
                    fs.writeFileSync(unit, p.read(rel)
                        .replace('/usr/bin/node', process.execPath));
                    execFileSync('systemd-analyze', ['verify', unit]);
                }
            }
            const rotate = p.read('misc/logrotate.conf');
            assert.match(rotate, /^\/apps\/meu-app\/log\/\*\.log \{$/m);
            assert.match(rotate, /^ {4}copytruncate$/m);
            assert.match(rotate, /^ {4}su ubuntu ubuntu$/m);
        });

        it(`${kind}: nginx hides dotfiles, keeps no socket open and `
            + 'sends a policy with the pages', async () => {
            const p = await make(id);
            const full = p.read('misc/nginx.conf');
            const servers = full.split(/^server \{$/m).slice(1)
                .filter(block => /listen 443/.test(block));
            assert.ok(servers.length > 0);
            for (const block of servers) {
                assertHas(block, 'location ~ /\\.(?!well-known/) {');
            }
            assert.doesNotMatch(full, /Upgrade|86400/);
            if (p.has('ui/admin/index.html')) {
                assertHas(full, 'add_header Content-Security-Policy ');
                assert.match(full,
                    /\(recover\|verify\)\/ \{\n\s+access_log off;/);
                assertLacks(p.read('ui/admin/index.html'),
                    '<script>');
            }
            if (p.has('server/apps/api')) {
                assert.match(full, /^limit_req_zone /m);
                assertHas(full, 'limit_req zone=meu_app_auth ');
                assert.match(full,
                    /reset-password\|verify-email\)\/ \{\n\s+access_log off;/);
            }
            if (p.has('ui/site/create-app.ts')) {
                assertHas(p.read('ui/site/create-app.ts'),
                    'Content-Security-Policy');
                assertLacks(
                    p.read('ui/site/views/partials/head.ejs'), '<script>'
                );
                assert.ok(p.has('ui/site/public/js/menus.js'));
            }
        });

        it(`${kind}: nginx names its hosts, before and after the `
            + 'certificate', async () => {
            const p = await make(id);
            const names = text => [...text.matchAll(
                /^\s*server_name ([^;]+);/gm
            )].flatMap(m => m[1].split(' '));

            for (const rel of ['misc/nginx.conf',
                'misc/nginx-http.conf']) {
                const text = p.read(rel).replace(/^\s*#.*$/gm, '');
                assert.equal(
                    text.split('{').length, text.split('}').length, rel
                );
                assert.deepEqual(
                    [...new Set(names(text))].sort(), [...hosts].sort(),
                    rel
                );
                for (const [, name] of text
                    .replaceAll(`/etc/letsencrypt/live/${DOMAIN}/`, '')
                    .matchAll(/([\w.-]+\.com\.br)/g)) {
                    assert.ok(hosts.includes(name), `${rel}: ${name}`);
                }
            }
            const full = p.read('misc/nginx.conf');
            const http = p.read('misc/nginx-http.conf');
            assert.match(full, new RegExp(
                `ssl_certificate /etc/letsencrypt/live/${DOMAIN}/`
            ));
            assert.doesNotMatch(http, /^[^#\n]*(ssl|443|letsencrypt)/m);
            assertLacks(full, 'includeSubDomains;');
            assert.equal(names(full).length, hosts.length * 2);
            for (const [, name] of full.matchAll(/^upstream (\S+) /gm)) {
                assert.match(name, /^meu_app_/);
            }
            assert.doesNotMatch(full, /location[^{]*(robots|sitemap)/);

            const docs = p.read('README.md');
            assert.ok(docs.includes(
                `${ASKS} `
                + hosts.map(host => `-d ${host}`).join(' ') + '`'
            ));
            assertLacks(docs + full + http, '-d www.');
            assert.ok(p.read('scripts/deploy/setup.sh')
                .includes(`HOSTS="${hosts.join(' ')}"`));

            if (!available('nginx') || !available('openssl')) {
                return;
            }
            const work = path.join(root, `${id}-nginx`);
            const certs = path.join(work, 'letsencrypt');
            const run = (file, name) => nginxTest(
                path.join(p.dir, 'misc', file), certs,
                path.join(work, name)
            );
            assert.notEqual(run('nginx.conf', 'early').status, 0);
            const first = run('nginx-http.conf', 'http');
            assert.equal(first.status, 0, first.stderr);
            fakeCertificate(certs, DOMAIN);
            const result = run('nginx.conf', 'full');
            assert.equal(result.status, 0, result.stderr);
        });

        it(`${kind}: the port is the same in the unit, nginx and `
            + '.env.sample', async () => {
            const p = await make(id);
            const full = p.read('misc/nginx.conf');
            const http = p.read('misc/nginx-http.conf');
            const deploy = p.read('scripts/deploy/deploy.sh');
            const same = (unit, key, upstream, sample, fallback) => {
                const port = environment(p.read(unit))[key];
                assert.match(port, /^\d+$/, unit);
                assert.equal(envSample(p.read(sample))[key], port, sample);
                assert.match(full, new RegExp(
                    `upstream ${upstream} \\{\\n`
                    + ` {4}server 127\\.0\\.0\\.1:${port};`
                ), upstream);
                assert.ok(http.includes(
                    `proxy_pass http://127.0.0.1:${port};`
                ), `http ${port}`);
                assert.ok(deploy.includes(`${fallback}:-${port}}`), port);
            };
            if (units.includes(SITE)) {
                same(SITE, 'PORT', 'meu_app_site',
                    'ui/site/.env.sample', 'SITE_PORT');
                assert.equal(environment(p.read(SITE)).SITE_URL,
                    `https://${DOMAIN}`);
            }
            if (units.includes(API)) {
                same(API, 'PORT', 'meu_app_api',
                    'server/.env.sample', 'API_PORT');
                same(SITE_API, 'SITE_API_PORT', 'meu_app_site_api',
                    'server/.env.sample', 'SITE_API_PORT');
            }
            if (units.includes(MCP)) {
                const isApp = units.includes(API);
                const unit = p.read(MCP);
                const env = environment(unit);
                const key = isApp ? 'MCP_PORT' : 'MEU_APP_MCP_PORT';
                const port = env[key];
                assert.match(port, /^\d+$/);
                assert.equal(envSample(p.read(
                    'server/.env.sample'
                ))[key], port);
                assert.match(full, new RegExp(
                    'upstream meu_app_mcp \\{\\n'
                    + ` {4}server 127\\.0\\.0\\.1:${port};`
                ));
                assert.ok(!http.includes(`127.0.0.1:${port}`));
                assert.ok(deploy.includes(`MCP_PORT:-${port}}`));
                assert.ok(deploy.includes(`MCP_PORT_KEY="${key}"`));
                const s = service(unit);
                if (isApp) {
                    assert.equal(p.has('mcp'), false);
                    assertLacks(unit, 'MEU_APP_MCP');
                    assert.doesNotMatch(
                        deploy + p.read('scripts/deploy/setup.sh')
                            + p.read('install.sh'),
                        /MEU_APP_MCP|MCP_ENV|dist\/apps|cd mcp/
                    );
                    assert.match(s.ExecStart[0], / apps\/mcp\/app\.js$/);
                    const own = text => text.split('\n').filter(line =>
                        !/^(Description|ExecStart|Standard|Syslog)/
                            .test(line) && !/_PORT=/.test(line));
                    assert.deepEqual(own(unit).filter(
                        line => line !== 'RestrictNamespaces=true'
                    ).sort(), own(p.read(SITE_API)).sort());
                } else {
                    assert.equal(env.MEU_APP_MCP_HOST, '127.0.0.1');
                    assert.equal(
                        env.MEU_APP_MCP_ALLOWED_HOSTS, `mcp.${DOMAIN}`
                    );
                    assert.equal(env.MEU_APP_MCP_API_URL, undefined);
                    assert.match(s.ExecStart[0], / dist\/apps\/mcp\/app\.js --http$/);
                    assertLacks(unit, 'postgresql');
                }
                const [block] = full.split(/^server \{$/m).filter(text =>
                    /server_name mcp\./.test(text) && /443/.test(text));
                assertHas(block, 'client_max_body_size 1M;');
                for (const header of ['Host $host',
                    'X-Forwarded-For $proxy_add_x_forwarded_for',
                    'X-Forwarded-Proto $scheme']) {
                    assert.ok(block.includes(
                        `proxy_set_header ${header};`
                    ), header);
                }

                const dev = p.read('dev.sh');
                assert.match(dev, / server dev:mcp$/m);
                assert.equal(/ server dev:site-api$/m.test(dev), isApp);
                assert.equal(
                    /cd server && npm run build/.test(p.read('install.sh')),
                    !isApp
                );
                for (const rel of ['dev.sh', 'install.sh']) {
                    execFileSync('bash', ['-n', path.join(p.dir, rel)]);
                }
            }
            assert.equal(
                [...full.matchAll(/^upstream /gm)].length, units.length
            );
        });
    }

    it('a project with nothing to serve has no kit', async () => {
        for (const [preset, answers] of [
            ['local', {}], ['local-web', {}], ['local-web', { worker: true }]
        ]) {
            const p = await scaffold(
                preset, `no-kit-${preset}-${Object.keys(answers)}`, answers
            );
            for (const rel of [...SHARED, ...SCRIPTS]) {
                assert.ok(!p.has(rel), `${preset}: ${rel}`);
            }
            assert.doesNotMatch(
                p.read('README.md'), /^## Production$|setup\.sh/m, preset
            );
            for (const rel of p.list('misc')) {
                const text = p.read(rel);
                assert.doesNotMatch(text, /\{\{|__[A-Z]+__/, rel);
                const s = service(text);
                assert.equal(s.User, undefined, rel);
                assert.match(s.ExecStart[0], /^\/usr\/bin\/env meu-app /);
                assert.deepEqual(s.Restart, ['always']);
            }
        }
    });
});

describe('deploy kit: details', () => {
    it('user, node and builds repository go where they are used',
        async () => {
            const p = await scaffold('web', 'kit-details', {
                serverUser: 'ligeiro',
                nodePath: '/usr/local/bin/node',
                buildsRepo: 'git@github.com:me/meu-app-builds.git'
            });
            for (const rel of [API, SITE_API, SITE]) {
                const s = service(p.read(rel));
                assert.deepEqual(s.User, ['ligeiro']);
                assert.match(s.ExecStart[0], /^\/usr\/local\/bin\/node /);
            }
            assertHas(p.read('misc/logrotate.conf'),
                'su ligeiro ligeiro');
            const setup = p.read('scripts/deploy/setup.sh');
            assert.ok(setup.includes('UNIT_USER="ligeiro"'));
            assert.ok(setup.includes('UNIT_NODE="/usr/local/bin/node"'));
            assert.equal(
                JSON.parse(p.read('.umpordez/manifest.json'))
                    .details.buildsRepo,
                'git@github.com:me/meu-app-builds.git'
            );
        });

    it('set moves a port, the user and the domain in every file',
        async () => {
            const p = await scaffold('web', 'kit-set');
            for (const [key, value] of [['site-port', '9020'],
                ['server-user', 'deploy'],
                ['node-path', '/opt/node/bin/node'],
                ['domain', 'outro.com.br']]) {
                await setInProject(key, value, p.dir, { yes: true });
            }
            assert.equal(environment(p.read(SITE)).PORT, '9020');
            assert.equal(environment(p.read(SITE)).SITE_URL,
                'https://outro.com.br');
            assert.equal(
                envSample(p.read('ui/site/.env.sample')).PORT, '9020'
            );
            assertHas(p.read('misc/nginx.conf'),
                'server 127.0.0.1:9020;');
            assertHas(p.read('misc/nginx-http.conf'),
                'proxy_pass http://127.0.0.1:9020;');
            assert.deepEqual(service(p.read(API)).User, ['deploy']);
            assert.match(service(p.read(API)).ExecStart[0],
                /^\/opt\/node\/bin\/node /);
            assertLacks(
                p.list('misc').map(p.read).join(''), 'meuapp.com.br'
            );
        });

    it('refuses a user or a path that would break a unit', () => {
        const details = resolveDetails({
            ...PRESETS.web.details, name: 'Meu App'
        });
        for (const [key, value] of [['server-user', 'Deploy User'],
            ['server-user', ''], ['node-path', 'node'],
            ['node-path', '/usr/bin/nodejs'],
            ['builds-repo', 'git@x.com:a b.git'],
            ['builds-repo', 'https://me:token@x.com/a.git'],
            ['builds-dir', '/home/me/builds'], ['builds-dir', '']]) {
            assert.ok(changeDetail(details, key, value).error, `${key}=${value}`);
        }
        assert.equal(changeDetail(details, 'builds-repo', '').buildsRepo, '');
    });
});

describe('deploy kit: add and update', () => {
    it('add site brings it to an app, add server completes it',
        async () => {
            const p = await scaffold('local', 'kit-add');
            assert.ok(!p.has('misc'));
            await addToProject('site', p.dir, { yes: true });
            assert.deepEqual(p.list('misc'), [...SHARED, SITE].sort());
            assert.ok(p.has('scripts/deploy/setup.sh'));
            assert.match(p.read('README.md'), /^## Production$/m);
            assert.doesNotMatch(p.read('README.md'), /knex|PostgreSQL/);

            await addToProject('server', p.dir, { yes: true });
            assert.deepEqual(
                p.list('misc'), [...SHARED, API, SITE_API, SITE].sort()
            );
            assertHas(p.read('misc/nginx.conf'), 'api.meuapp.com.br');
            assertHas(p.read('scripts/deploy/deploy.sh'), 'knex.sh');
            assertHas(p.read('README.md'), 'knex.sh');
        });

    it('a production port changes the kit and leaves development alone',
        async () => {
            const p = await scaffold('local', 'kit-prod-port');
            await addToProject('site', p.dir, { yes: true });
            const before = p.read('ui/site/.env.sample');
            await setInProject('prod-site-port', '9020', p.dir, { yes: true });
            assert.equal(p.read('ui/site/.env.sample'), before);
            assert.match(
                p.read('misc/systemd/meu-app-site.service'),
                /^Environment=PORT=9020$/m
            );
            assertHas(p.read('misc/nginx.conf'), '127.0.0.1:9020;');
            assertHas(
                p.read('misc/nginx-http.conf'), '127.0.0.1:9020;'
            );
            assertHas(p.read('scripts/deploy/deploy.sh'), 'SITE_PORT:-9020');
        });

    it('the manifest holds no secret, password or absolute path',
        async () => {
            const p = await scaffold('saas', 'kit-secrets', {
                jwtTokenSecret: 'f00d'.repeat(16),
                adminPassword: 'admin123'
            });
            const file = '.umpordez/manifest.json';
            const forbidden = /secret|password|outputDir/i;
            const keys = () => Object.keys(JSON.parse(p.read(file)).details);

            assert.deepEqual(keys().filter(key => forbidden.test(key)), []);
            assert.ok(!p.read(file).includes(p.dir));
            assert.ok(!p.read(file).includes('f00d'.repeat(16)));

            const sample = p.read('server/.env.sample');
            assert.match(sample, /^JWT_TOKEN_SECRET=change-me$/m);
            assert.doesNotMatch(sample, /=[0-9a-f]{32,}$/m);
            assert.doesNotMatch(p.read('seed.sh'), /--password|admin123/);
            assertHas(
                p.read('install.sh'),
                'JWT_TOKEN_SECRET=$(openssl rand -hex 32)'
            );
        });

    it('an older manifest loses its secrets, and the files stay',
        async () => {
            const p = await scaffold('saas', 'kit-old-secrets');
            const file = '.umpordez/manifest.json';
            const old = JSON.parse(p.read(file));
            Object.assign(old.details, {
                jwtTokenSecret: 'f00d'.repeat(16),
                contentSecret: 'beef'.repeat(16),
                dbPassword: 'postgres',
                adminPassword: 'admin123',
                outputDir: p.dir
            });
            p.write(file, JSON.stringify(old, null, 2));
            const before = p.read('server/.env.sample');

            await syncProject(p.dir, { yes: true });

            const { details } = JSON.parse(p.read(file));
            for (const key of ['jwtTokenSecret', 'contentSecret',
                'dbPassword', 'adminPassword', 'outputDir']) {
                assert.equal(details[key], undefined, key);
            }
            assert.equal(p.read('server/.env.sample'), before);
            assertLacks(p.read('seed.sh'), 'admin123');
        });

    async function asBefore(p, files) {
        const file = '.umpordez/manifest.json';
        const manifest = JSON.parse(p.read(file));
        for (const key of ['serverUser', 'nodePath', 'buildsRepo']) {
            delete manifest.details[key];
        }
        for (const rel of Object.keys(manifest.files)) {
            if (/^(misc\/|scripts\/deploy\/)/.test(rel)) {
                fs.rmSync(path.join(p.dir, rel));
                delete manifest.files[rel];
            }
        }
        for (const [rel, text] of Object.entries(files)) {
            p.write(rel, text);
        }
        p.write(file, JSON.stringify(manifest));
    }

    it('update brings the kit to a project that had none', async () => {
        const p = await scaffold('local', 'kit-update', withSite('local'));
        const fresh = Object.fromEntries(
            [...p.list('misc'), ...SCRIPTS]
                .map(rel => [rel, p.read(rel)])
        );
        await asBefore(p, {});
        await syncProject(p.dir, { yes: true });
        for (const [rel, text] of Object.entries(fresh)) {
            assert.equal(p.read(rel), text, rel);
        }
        assert.ok(fs.statSync(path.join(p.dir, 'scripts/deploy/setup.sh')).mode
            & 0o100);
    });

    it('update keeps the files someone wrote by hand in their place',
        async () => {
            const p = await scaffold('local', 'kit-mine', withSite('local'));
            const mine = {
                'misc/nginx.conf': '# mine\n',
                [SITE]: '[Service]\nUser=ligeiro\n',
                'scripts/deploy/setup.sh': '#!/bin/bash\n# mine\n'
            };
            await asBefore(p, mine);
            const { kept } = await syncProject(p.dir, { yes: true });
            assert.deepEqual(kept.sort(), Object.keys(mine).sort());
            for (const [rel, text] of Object.entries(mine)) {
                assert.equal(p.read(rel), text, rel);
            }
            for (const rel of ['misc/nginx-http.conf',
                'misc/logrotate.conf', 'scripts/deploy/deploy.sh']) {
                assert.ok(p.has(rel), rel);
            }
            const again = await syncProject(p.dir, { yes: true });
            assert.deepEqual(again.kept, []);
            assert.equal(p.read('misc/nginx.conf'), '# mine\n');
        });

    it('update replaces the untouched files of an older template',
        async () => {
            const p = await scaffold('web', 'kit-older');
            const file = '.umpordez/manifest.json';
            const manifest = JSON.parse(p.read(file));
            const old = '# as 1.14.0 wrote it\nUser=ubuntu\n';
            p.write(API, old);
            manifest.files[API] = crypto.createHash('sha256')
                .update(old).digest('hex');
            const www = 'misc/old.conf';
            p.write(www, old);
            manifest.files[www] = manifest.files[API];
            p.write(file, JSON.stringify(manifest));

            await syncProject(p.dir, { yes: true });
            assertHas(p.read(API), 'Environment=PORT=4000');
            assertHas(p.read(API), 'Environment=LISTEN_HOST=127.0.0.1');
            assert.ok(!p.has(www));
        });
});

const FAKES = {
    sudo: `
        if [ "$1" = "-u" ]; then shift 2; fi
        exec env "$@"`,
    chown: 'exit 0',
    nginx: `
        echo "nginx $*" >> "$SANDBOX/calls"
        for site in "$SANDBOX"/etc/nginx/sites-enabled/*; do
            [ -e "$site" ] || continue
            if grep -q "REFUSED" "$site"; then
                echo "nginx: [emerg] unknown directive" >&2; exit 1
            fi
            for cert in $(grep -o '/etc/letsencrypt/[^;]*' "$site"); do
                if [ ! -f "$SANDBOX$cert" ]; then
                    echo "nginx: [emerg] cannot load $SANDBOX$cert" >&2
                    exit 1
                fi
            done
        done`,
    certbot: `
        echo "certbot $*" >> "$SANDBOX/calls"
        cp "$SANDBOX/etc/nginx/sites-enabled/"* "$SANDBOX/site-at-certbot"
        if [ -n "$CERTBOT_FAILS" ]; then exit 1; fi
        le="$SANDBOX/etc/letsencrypt"; names=""
        while [ $# -gt 0 ]; do
            case "$1" in
                --cert-name) name="$2"; shift ;;
                -d) names="$names DNS:$2,"; shift ;;
            esac
            shift
        done
        mkdir -p "$le/live/$name"
        echo "$names" > "$le/live/$name/fullchain.pem"
        touch "$le/live/$name/privkey.pem" \\
            "$le/options-ssl-nginx.conf" "$le/ssl-dhparams.pem"`,
    openssl: `
        case "$1 $*" in
            s_client*) echo "openssl $*" >> "$SANDBOX/calls"
                [ -n "$NOT_SERVED" ] || echo PEM ;;
            x509*-checkhost*) [ -z "$OTHER_NAME" ] \\
                && echo "Hostname does match certificate" \\
                || echo "Hostname does NOT match certificate" ;;
            x509*-enddate*) echo "notAfter=Mar 23 12:00:00 2027 GMT" ;;
            x509*-checkend*) [ -z "$ENDING" ] ;;
            x509*-in*) cat "$3" ;;
            x509*) cat ;;
            *) echo 0123abcd ;;
        esac`,
    getent: `
        case " $NO_DNS " in *" $2 "*) exit 2 ;; esac
        echo "203.0.113.7 STREAM $2"`,
    systemctl: `
        echo "systemctl $*" >> "$SANDBOX/calls"
        case "$*" in is-active*.timer)
            [ "\${*: -1}" = "\${TIMER-certbot.timer}" ] ;;
        esac`,
    mkdir: `
        case "$*" in "-p /var/www/html") exit 0 ;; esac
        exec /bin/mkdir "$@"`,
    'apt-get': `
        echo "apt-get $*" >> "$SANDBOX/calls"
        [ -f "$SANDBOX/certbot" ] && mv "$SANDBOX/certbot" "$SANDBOX/bin/"
        exit 0`,
    npm: `
        echo "npm $* in $(basename "$PWD")" >> "$SANDBOX/calls"
        mkdir -p node_modules`,
    curl: `
        url=""; code=""
        for arg in "$@"; do
            case "$arg" in http*) url="$arg" ;; %*) code=1 ;; esac
        done
        case "$url" in
            */api/token) echo token; exit 0 ;;
            */public-ipv4) echo "$EC2_IP"; exit 0 ;;
        esac
        echo "curl $url" >> "$SANDBOX/calls"
        status=200
        case "$url" in *"$DOWN"*) [ -n "$DOWN" ] && status=502 ;; esac
        if [ -n "$code" ]; then printf '%s' "$status"; exit 0; fi
        case "$url" in */sitemap.xml)
            echo "<loc>$SITEMAP/</loc>" ;;
        esac`
};

function server(p, name) {
    const sandbox = path.join(root, name);
    const bin = path.join(sandbox, 'bin');
    for (const dir of ['bin', 'etc/nginx/sites-available',
        'etc/nginx/sites-enabled', 'etc/systemd/system', 'etc/logrotate.d',
        'apps']) {
        fs.mkdirSync(path.join(sandbox, dir), { recursive: true });
    }
    for (const [command, body] of Object.entries(FAKES)) {
        fs.writeFileSync(path.join(bin, command),
            `#!/bin/bash\n${body}\n`, { mode: 0o755 });
    }
    const repo = path.join(sandbox, 'project');
    fs.cpSync(p.dir, repo, { recursive: true });
    for (const script of SCRIPTS) {
        const file = path.join(repo, script);
        fs.writeFileSync(file, fs.readFileSync(file, 'utf8')
            .replaceAll(/(["' =])\/(etc|apps|sys)\//g, `$1${sandbox}/$2/`));
    }
    const at = rel => path.join(sandbox, rel);
    return {
        sandbox,
        at,
        read: rel => fs.readFileSync(at(rel), 'utf8'),
        has: rel => fs.existsSync(at(rel)),
        calls: () => fs.existsSync(at('calls'))
            ? fs.readFileSync(at('calls'), 'utf8').split('\n')
                .filter(Boolean)
            : [],
        forget: () => fs.rmSync(at('calls'), { force: true }),
        run: (script, args = [], env = {}) => spawnSync(
            'bash', [path.join(repo, 'scripts/deploy', script), ...args], {
                encoding: 'utf8',
                env: {
                    ...process.env,
                    PATH: `${bin}:${path.dirname(process.execPath)}:`
                        + process.env.PATH,
                    SANDBOX: sandbox,
                    SITEMAP: `https://${DOMAIN}`,
                    ...env
                }
            }
        )
    };
}

function installModules(dir, text) {
    fs.mkdirSync(path.join(dir, 'node_modules/ejs'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'package.json'), '{}');
    fs.writeFileSync(path.join(dir, 'node_modules/ejs/index.js'), text);
}

function builds(dir, to, {
    server: withServer = false, mcp = false, admin = false, from = 1,
    modules = true
} = {}) {
    const git = (...args) => execFileSync('git', args, {
        cwd: dir, stdio: 'ignore'
    });
    if (from === 1) {
        fs.mkdirSync(path.join(dir, 'ui/site'), { recursive: true });
        git('init', '-q', '-b', 'main');
        git('config', 'user.email', 'test@example.com');
        git('config', 'user.name', 'Test');
        fs.writeFileSync(path.join(dir, '.gitignore'),
            '.env\n.deployed-lock-sha\n');
    }
    for (let n = from; n <= to; n++) {
        fs.writeFileSync(path.join(dir, 'build-number'), String(n));
        fs.writeFileSync(path.join(dir, 'ui/site/app.js'), `// ${n}`);
        fs.writeFileSync(path.join(dir, 'ui/site/package.json'), '{}');
        if (modules) {
            installModules(path.join(dir, 'ui/site'), `// ${n}`);
        }
        if (withServer) {
            const api = path.join(dir, 'server/apps/api');
            fs.mkdirSync(api, { recursive: true });
            fs.writeFileSync(path.join(api, 'app.js'), `// ${n}`);
            installModules(path.join(dir, 'server'), `// ${n}`);
            fs.writeFileSync(path.join(dir, 'server/knex.sh'),
                '#!/bin/bash\necho "knex $*" >> "$SANDBOX/calls"\n'
                + '[ -z "$MIGRATION_FAILS" ]\n', { mode: 0o755 });
        }
        if (mcp) {
            const app = path.join(dir, 'server/apps/mcp');
            fs.mkdirSync(app, { recursive: true });
            fs.writeFileSync(path.join(app, 'app.js'), `// ${n}`);
        }
        if (admin) {
            const app = path.join(dir, 'ui/admin');
            fs.mkdirSync(app, { recursive: true });
            fs.writeFileSync(path.join(app, 'index.html'), `<p>${n}</p>`);
        }
        git('add', '-A');
        git('commit', '-q', '-m', `build: #${n}`);
        git('tag', String(n));
    }
    return dir;
}

const ASKS = 'certbot certonly --webroot -w /var/www/html '
    + `--installer nginx --cert-name ${DOMAIN}`;
const SITE_FILE = `etc/nginx/sites-available/${DOMAIN}`;
const GOOD_FILE = `apps/meu-app/backup/${DOMAIN}.good`;
const SITE_LINK = `etc/nginx/sites-enabled/${DOMAIN}`;
const UNIT_FILE = 'etc/systemd/system/meu-app-site.service';
const isHttpOnly = text => !/ssl_certificate/.test(text);

describe('setup.sh, on a fake server', () => {
    let p;
    let origin;
    before(async () => {
        p = await scaffold('local', 'setup-project', withSite('local'));
        origin = builds(path.join(root, 'setup-origin'), 1);
    });
    const fresh = name => server(p, name);
    const setup = (box, env = {}) => box.run('setup.sh', [], {
        BUILDS_REPO: origin, ...env
    });

    it('goes port 80, certificate, three files, real site', () => {
        const box = fresh('box-first');
        const result = setup(box);
        assert.equal(result.status, 0, result.stderr + result.stdout);

        assert.ok(isHttpOnly(box.read('site-at-certbot')));
        const calls = box.calls();
        const certbot = calls.filter(call => call.startsWith('certbot'));
        assert.deepEqual(certbot, [
            `${ASKS} --expand `
            + `-d ${DOMAIN}`
        ]);
        assert.equal(
            calls.find(call => !call.includes('is-active')), 'nginx -t'
        );
        calls.forEach((call, i) => {
            if (call === 'systemctl reload-or-restart nginx') {
                assert.equal(calls[i - 1], 'nginx -t', `reload ${i}`);
            }
        });
        assert.equal(
            calls.filter(call => call === 'systemctl reload-or-restart nginx').length,
            2
        );

        assert.equal(box.read(SITE_FILE), p.read('misc/nginx.conf'));
        assert.equal(fs.readlinkSync(box.at(SITE_LINK)), box.at(SITE_FILE));
        assert.ok(box.has('apps/meu-app/builds/build-number'));
        assert.ok(box.has('apps/meu-app/log'));
        assert.equal(
            fs.statSync(box.at('apps/meu-app/log/site.log')).mode & 0o777,
            0o640
        );
        assert.ok(box.has('etc/logrotate.d/meu-app'));
        assert.ok(calls.includes('systemctl enable meu-app-site'));
        assert.ok(!calls.some(call => / (re)?start /.test(call)));
    });

    it('writes this server\'s user and node only where the unit '
        + 'has others', () => {
        const box = fresh('box-unit');
        const me = os.userInfo().username;
        assert.equal(setup(box).status, 0);
        const unit = box.read(UNIT_FILE);
        const source = p.read(SITE);
        assert.deepEqual(service(unit).User, [me]);
        assert.match(service(unit).ExecStart[0], new RegExp(
            `^${process.execPath.replaceAll('.', '\\.')} app\\.js$`
        ));
        const differ = unit.split('\n').filter(
            (line, i) => line !== source.split('\n')[i]
        );
        assert.deepEqual(differ.map(line => line.split('=')[0]),
            ['User', 'Group', 'ExecStart']);
        assert.match(box.read('etc/logrotate.d/meu-app'),
            new RegExp(`^ {4}su ${me} `, 'm'));

        const same = fresh('box-unit-same');
        const group = execFileSync('id', ['-gn'], { encoding: 'utf8' })
            .trim();
        const repoUnit = path.join(same.sandbox, 'project', SITE);
        fs.writeFileSync(repoUnit, source
            .replace('User=ubuntu', `User=${me}`)
            .replace('Group=ubuntu', `Group=${group}`)
            .replace('/usr/bin/node', process.execPath));
        fs.writeFileSync(
            path.join(same.sandbox, 'project/scripts/deploy/setup.sh'),
            fs.readFileSync(path.join(same.sandbox,
                'project/scripts/deploy/setup.sh'), 'utf8')
                .replace('UNIT_USER="ubuntu"', `UNIT_USER="${me}"`)
                .replace('UNIT_NODE="/usr/bin/node"',
                    `UNIT_NODE="${process.execPath}"`)
        );
        const result = setup(same);
        assert.equal(result.status, 0, result.stderr);
        assertHas(result.stdout, 'installed as it is in misc/systemd');
        assert.equal(same.read(UNIT_FILE),
            fs.readFileSync(repoUnit, 'utf8'));
    });

    it('run again, it changes nothing and asks for no certificate',
        () => {
            const box = fresh('box-again');
            assert.equal(setup(box).status, 0);
            const files = [SITE_FILE, UNIT_FILE, 'etc/logrotate.d/meu-app']
                .map(box.read);
            box.forget();
            const result = setup(box, { BUILDS_REPO: '' });
            assert.equal(result.status, 0, result.stderr);
            assert.deepEqual(
                [SITE_FILE, UNIT_FILE, 'etc/logrotate.d/meu-app']
                    .map(box.read), files
            );
            assert.ok(!box.calls().some(call => /certbot|reload-or-restart/.test(call)));
            assertHas(result.stdout, 'nginx.conf: unchanged');
            assertHas(result.stdout, 'meu-app-site: unchanged');

            fs.appendFileSync(box.at(UNIT_FILE), '# edited\n');
            box.forget();
            assert.equal(setup(box).status, 0);
            assert.equal(box.read(UNIT_FILE), files[1]);
            assert.ok(box.calls().includes(
                'systemctl restart meu-app-site'
            ));
            assert.ok(fs.readdirSync(box.at('apps/meu-app/backup'))
                .some(name => name.startsWith('meu-app-site.service.')));
        });

    it('a certbot that fails leaves the port 80 site, and nginx '
        + 'reloading', () => {
        const box = fresh('box-certbot');
        const result = setup(box, { CERTBOT_FAILS: '1' });
        assert.notEqual(result.status, 0);
        assert.ok(isHttpOnly(box.read(SITE_FILE)));
        assert.equal(spawnSync(path.join(box.sandbox, 'bin/nginx'), ['-t'], {
            env: { ...process.env, SANDBOX: box.sandbox }
        }).status, 0);
        assert.equal(setup(box).status, 0);
        assert.equal(box.read(SITE_FILE), p.read('misc/nginx.conf'));
    });

    it('a real site nginx refuses gives the place back', () => {
        const box = fresh('box-refused');
        assert.equal(setup(box).status, 0);
        const good = box.read(SITE_FILE);
        fs.appendFileSync(
            path.join(box.sandbox, 'project/misc/nginx.conf'), '# REFUSED\n'
        );
        box.forget();
        const result = setup(box);
        assert.notEqual(result.status, 0);
        assertHas(result.stderr, 'What was there before is back');
        assert.equal(box.read(SITE_FILE), good);
        assert.ok(!box.calls().includes('systemctl reload-or-restart nginx'));
        assert.ok(fs.readdirSync(box.at('apps/meu-app/backup'))
            .some(name => name.startsWith(DOMAIN)));

        const empty = fresh('box-refused-first');
        fs.appendFileSync(path.join(empty.sandbox,
            'project/misc/nginx-http.conf'), '# REFUSED\n');
        assert.notEqual(setup(empty).status, 0);
        assert.ok(!empty.has(SITE_FILE) && !empty.has(SITE_LINK));
    });

    it('stops before touching nginx when it already fails, or a name '
        + 'has no DNS', () => {
        const broken = fresh('box-broken');
        fs.copyFileSync(path.join(p.dir, 'misc/nginx.conf'),
            broken.at(SITE_FILE));
        fs.symlinkSync(broken.at(SITE_FILE), broken.at(SITE_LINK));
        const result = setup(broken);
        assert.notEqual(result.status, 0);
        assertHas(result.stderr, 'went in before it');
        assert.match(result.stderr, /sudo rm .*sites-enabled/);
        assert.ok(!broken.has('apps/meu-app'));
        fs.rmSync(broken.at(SITE_LINK));
        assert.equal(setup(broken).status, 0);

        const noDns = fresh('box-dns');
        const refused = setup(noDns, { NO_DNS: DOMAIN });
        assert.notEqual(refused.status, 0);
        assertHas(refused.stderr, 'has no DNS record yet');
        assert.ok(!noDns.has(SITE_FILE));
        assert.ok(!noDns.calls().some(call => call.startsWith('certbot')));
    });

    it('refuses a port of another project, and offers a free one', () => {
        const box = fresh('box-ports');
        const other = (name, port) => fs.writeFileSync(
            box.at(`etc/systemd/system/${name}.service`),
            `[Service]\nEnvironment=PORT=${port}\n`
        );
        other('falatheo-site', 3000);
        other('traste-site', 3001);
        const taken = setup(box);
        assert.notEqual(taken.status, 0);
        assertHas(taken.stderr,
            'port 3000 of meu-app-site is the one of falatheo-site');
        assert.match(taken.stderr, /umpordez set prod-site-port 3002$/m);
        assert.ok(!box.has('apps/meu-app'));
        assert.ok(!box.calls().some(call => /certbot|nginx/.test(call)));
        other('falatheo-site', 3009);
        const free = setup(box);
        assert.equal(free.status, 0, free.stderr);
        assert.equal(setup(box).status, 0);
    });

    it('runs the services as who runs it, even with a user ubuntu, and '
        + 'keeps the one installed', () => {
        const box = fresh('box-user');
        const me = os.userInfo().username;
        fs.writeFileSync(box.at('bin/id'), `#!/bin/bash
            case "$*" in
                "-u ubuntu"|"-u deploy") echo 1000 ;;
                "-gn ubuntu"|"-gn deploy") echo staff ;;
                *) exec /usr/bin/id "$@" ;;
            esac\n`, { mode: 0o755 });
        const user = () => service(box.read(UNIT_FILE)).User;
        assert.equal(setup(box).status, 0);
        assert.deepEqual(user(), [me]);

        fs.writeFileSync(box.at(UNIT_FILE), box.read(UNIT_FILE)
            .replace(`User=${me}`, 'User=ubuntu'));
        assert.equal(setup(box).status, 0);
        assert.deepEqual(user(), ['ubuntu']);

        const script = box.at('project/scripts/deploy/setup.sh');
        fs.writeFileSync(script, fs.readFileSync(script, 'utf8')
            .replace('UNIT_USER="ubuntu"', 'UNIT_USER="deploy"'));
        assert.equal(setup(box).status, 0);
        assert.deepEqual(user(), ['deploy']);
    });

    it('clones the builds repository the project has saved', () => {
        const box = fresh('box-saved-repo');
        const file = box.at('project/.umpordez/manifest.json');
        const manifest = JSON.parse(fs.readFileSync(file, 'utf8'));
        manifest.details.buildsRepo = origin;
        fs.writeFileSync(file, JSON.stringify(manifest));
        const result = setup(box, { BUILDS_REPO: '' });
        assert.equal(result.status, 0, result.stderr);
        assert.ok(box.has('apps/meu-app/builds/build-number'));
    });

    it('asks which builds repository when the project has none', () => {
        const box = fresh('box-no-repo');
        const result = setup(box, { BUILDS_REPO: '' });
        assert.notEqual(result.status, 0);
        assertHas(result.stderr, 'umpordez set builds-repo');
    });

    it('a server gets its .env once, and a host added later joins the '
        + 'certificate', async () => {
        const app = await scaffold(
            'mobile-api', 'setup-server', { authGoogle: true }
        );
        const box = server(app, 'box-server');
        const first = box.run('setup.sh', [], { BUILDS_REPO: origin });
        assert.equal(first.status, 0, first.stderr);
        const file = 'apps/meu-app/builds/server/.env';
        const env = envSample(box.read(file));
        assert.equal(env.NODE_ENV, 'production');
        assert.equal(env.BASE_API_URL, `https://api.${DOMAIN}`);
        assert.equal(env.COOKIE_DOMAIN, undefined);
        assert.equal(env.DB_PASSWORD, '');
        assert.equal(env.JWT_TOKEN_SECRET, '0123abcd');
        assert.equal(fs.statSync(box.at(file)).mode & 0o777, 0o600);
        assert.match(first.stdout, /Fill in .*server\/\.env/);
        for (const key of ['DOMAIN', 'SITE_DOMAIN', 'BASE_UI_URL',
            'BASE_API_URL', 'BASE_SITE_API_URL', 'GOOGLE_REDIRECT_URI']) {
            assert.match(env[key], /^https:\/\//, key);
        }

        fs.appendFileSync(box.at(file), 'MINE=1\n');
        await addToProject('site', app.dir, { yes: true });
        const grown = server(app, 'box-server-grown');
        fs.cpSync(path.join(grown.sandbox, 'project'),
            path.join(box.sandbox, 'project'), { recursive: true });
        for (const script of SCRIPTS) {
            const target = path.join(box.sandbox, 'project', script);
            fs.writeFileSync(target, fs.readFileSync(target, 'utf8')
                .replaceAll(grown.sandbox, box.sandbox));
        }
        box.forget();
        const second = box.run('setup.sh', [], { BUILDS_REPO: origin });
        assert.equal(second.status, 0, second.stderr);
        assertHas(box.read(file), 'MINE=1');
        assert.deepEqual(
            box.calls().filter(call => call.startsWith('certbot')),
            [`${ASKS} --expand `
                + `-d ${DOMAIN} -d api.${DOMAIN} -d api-site.${DOMAIN}`]
        );
        assert.ok(!isHttpOnly(box.read('site-at-certbot')));
        assertHas(box.read(SITE_FILE), 'upstream meu_app_site ');
    });
});

describe('nginx.sh, on a fake server', () => {
    let p;
    let origin;
    before(async () => {
        p = await scaffold('local', 'nginx-project', withSite('local'));
        origin = builds(path.join(root, 'nginx-origin'), 1);
    });
    const ready = name => {
        const box = server(p, name);
        const { status, stderr } = box.run('setup.sh', [], {
            BUILDS_REPO: origin
        });
        assert.equal(status, 0, stderr);
        box.forget();
        return box;
    };
    const CONF = 'project/misc/nginx.conf';
    const reloads = box => box.calls()
        .filter(call => /reload-or-restart/.test(call)).length;

    it('the site is a link to the clone, and a deploy reloads what a '
        + 'pull brought', () => {
        const box = ready('nginx-link');
        assert.equal(fs.readlinkSync(box.at(SITE_FILE)), box.at(CONF));
        assert.equal(box.run('deploy.sh').status, 0);
        assert.equal(reloads(box), 0);
        fs.appendFileSync(box.at(CONF), '# pulled\n');
        const { status, stderr } = box.run('deploy.sh');
        assert.equal(status, 0, stderr);
        assert.equal(reloads(box), 1);
        assertHas(box.read(GOOD_FILE), '# pulled');
    });

    it('a pull that nginx refuses gives way to the last good one, until '
        + 'it is fixed', () => {
        const box = ready('nginx-bad-pull');
        const good = box.read(CONF);
        fs.appendFileSync(box.at(CONF), '# REFUSED\n');
        for (let i = 0; i < 2; i++) {
            const bad = box.run('nginx.sh');
            assert.notEqual(bad.status, 0);
            assertHas(bad.stderr, 'What was there before is back');
            assert.ok(!fs.lstatSync(box.at(SITE_FILE)).isSymbolicLink());
            assert.equal(box.read(SITE_FILE), good);
            assertHas(box.read(CONF), 'REFUSED');
        }
        assert.equal(reloads(box), 0);
        fs.writeFileSync(box.at(CONF), `${good}# fixed\n`);
        assert.equal(box.run('nginx.sh').status, 0);
        assert.equal(fs.readlinkSync(box.at(SITE_FILE)), box.at(CONF));
        assert.equal(reloads(box), 1);
    });

    it('a copy from an older version becomes a link, and is kept', () => {
        const box = ready('nginx-copy');
        fs.rmSync(box.at(SITE_FILE));
        fs.rmSync(box.at(GOOD_FILE));
        fs.writeFileSync(box.at(SITE_FILE), '# by hand\n');
        assert.equal(box.run('nginx.sh').status, 0);
        assert.equal(fs.readlinkSync(box.at(SITE_FILE)), box.at(CONF));
        const kept = fs.readdirSync(box.at('apps/meu-app/backup'))
            .find(name => name.startsWith(`${DOMAIN}.2`));
        assert.equal(box.read(`apps/meu-app/backup/${kept}`), '# by hand\n');
    });

    it('on Ubuntu, setup installs what is missing', () => {
        const box = server(p, 'nginx-apt');
        fs.renameSync(box.at('bin/certbot'), box.at('certbot'));
        fs.writeFileSync(box.at('etc/os-release'), 'ID=ubuntu\n');
        const { status, stderr } = box.run('setup.sh', [], {
            BUILDS_REPO: origin,
            PATH: [box.at('bin'), path.dirname(process.execPath),
                '/usr/bin', '/bin', '/usr/sbin'].join(':')
        });
        assert.equal(status, 0, stderr);
        assert.ok(box.calls().includes(
            'apt-get install -y -q certbot python3-certbot-nginx'
        ));
    });
});

describe('cert.sh, on a fake server', () => {
    let p;
    before(async () => {
        p = await scaffold('mobile-api', 'cert-project');
    });
    const hosts = [`api.${DOMAIN}`, `api-site.${DOMAIN}`];
    const certbots = box => box.calls()
        .filter(call => call.startsWith('certbot'));

    it('asks once, for every host, and only when one is missing', () => {
        const box = server(p, 'cert-ask');
        fs.writeFileSync(box.at(SITE_LINK), '');
        const first = box.run('cert.sh');
        assert.equal(first.status, 0, first.stderr);
        assert.deepEqual(certbots(box), [
            `${ASKS} --expand `
            + hosts.map(host => `-d ${host}`).join(' ')
        ]);
        box.forget();
        const again = box.run('cert.sh');
        assert.equal(again.status, 0, again.stderr);
        assertHas(again.stdout, 'has every host');
        assert.deepEqual(box.calls(), []);
    });

    it('--dns only looks, and names the host with no record', () => {
        const box = server(p, 'cert-dns');
        assert.equal(box.run('cert.sh', ['--dns']).status, 0);
        const missing = box.run('cert.sh', ['--dns'], { NO_DNS: hosts[1] });
        assert.notEqual(missing.status, 0);
        assert.match(missing.stderr, /api-site\.\S+ has no DNS record yet/);
        assert.deepEqual(box.calls(), []);
    });

    it('on EC2 it names a host that points elsewhere, and the security '
        + 'group', () => {
        const box = server(p, 'cert-ec2');
        const vendor = 'sys/devices/virtual/dmi/id/sys_vendor';
        fs.mkdirSync(path.dirname(box.at(vendor)), { recursive: true });
        fs.writeFileSync(box.at(vendor), 'Amazon EC2\n');
        const right = box.run('cert.sh', ['--dns'], { EC2_IP: '203.0.113.7' });
        assert.equal(right.status, 0, right.stderr);
        assert.equal(right.stderr, '');
        const other = box.run('cert.sh', ['--dns'], { EC2_IP: '203.0.113.9' });
        assert.equal(other.status, 0, other.stderr);
        assertHas(other.stderr, 'does not point at this EC2 instance');
        fs.writeFileSync(box.at(SITE_LINK), '');
        const closed = box.run('cert.sh', [], { CERTBOT_FAILS: '1' });
        assert.notEqual(closed.status, 0);
        assertHas(closed.stderr, 'security group');
    });

    it('--renew-test rehearses the renewal of this certificate', () => {
        const box = server(p, 'cert-renew');
        fs.writeFileSync(box.at(SITE_LINK), '');
        assert.equal(box.run('cert.sh', ['--renew-test']).status, 0);
        assert.deepEqual(certbots(box),
            [`certbot renew --cert-name ${DOMAIN} --dry-run`]);
    });

    it('--check asks nginx for each host and refuses what is wrong', () => {
        const box = server(p, 'cert-check');
        const check = env => box.run('cert.sh', ['--check'], env);
        const good = check({});
        assert.equal(good.status, 0, good.stderr);
        assertHas(good.stdout, 'until Mar 23 12:00:00 2027 GMT');
        assertHas(good.stdout, 'renewed by certbot.timer');
        for (const host of hosts) {
            assert.ok(box.calls().some(call =>
                call.endsWith(`-servername ${host}`)), host);
        }
        const snap = check({ TIMER: 'snap.certbot.renew.timer' });
        assertHas(snap.stdout, 'renewed by snap.certbot');
        for (const [env, says] of [
            [{ NOT_SERVED: '1' }, /serves no certificate/],
            [{ OTHER_NAME: '1' }, /certificate of another name/],
            [{ ENDING: '1' }, /ends in less than 10 days/],
            [{ TIMER: '' }, /nothing renews it/]
        ]) {
            const bad = check(env);
            assert.notEqual(bad.status, 0, String(says));
            assert.match(bad.stderr, says);
        }
        assert.deepEqual(certbots(box), []);
    });

    it('a deploy warns about the certificate and still succeeds', () => {
        const box = server(p, 'cert-deploy');
        const full = builds(path.join(root, 'cert-deploy-origin'), 1,
            { server: true });
        assert.equal(box.run('setup.sh', [], { BUILDS_REPO: full }).status, 0);
        const good = box.run('deploy.sh');
        assert.equal(good.status, 0, good.stderr);
        assertLacks(good.stderr, 'NOTE');
        const old = box.run('deploy.sh', [], { ENDING: '1' });
        assert.equal(old.status, 0, old.stderr);
        assertHas(old.stderr, 'NOTE: this deploy is fine');
        assertHas(old.stdout, 'Deploy complete');
        box.forget();
        assert.equal(box.run('deploy.sh', ['--local']).status, 0);
        assert.ok(!box.calls().some(call => call.startsWith('openssl')));
    });
});

describe('an MCP server, on a fake server', () => {
    function mcpBuilds(dir) {
        const git = (...args) => execFileSync('git', args, {
            cwd: dir, stdio: 'ignore'
        });
        fs.mkdirSync(path.join(dir, 'server/dist/apps/mcp'), { recursive: true });
        git('init', '-q', '-b', 'main');
        git('config', 'user.email', 'test@example.com');
        git('config', 'user.name', 'Test');
        fs.writeFileSync(path.join(dir, '.gitignore'),
            '.env\n.deployed-lock-sha\n');
        fs.writeFileSync(path.join(dir, 'build-number'), '1');
        fs.writeFileSync(path.join(dir, 'server/dist/apps/mcp/app.js'), '');
        installModules(path.join(dir, 'server'), '');
        git('add', '-A');
        git('commit', '-q', '-m', 'build: #1');
        git('tag', '1');
        return dir;
    }

    it('setup writes its token once, deploy restarts and '
        + 'asks its health', async () => {
        const p = await scaffold('mcp', 'mcp-box-project');
        const origin = mcpBuilds(path.join(root, 'mcp-box-origin'));
        const box = server(p, 'mcp-box');
        const env = 'apps/meu-app/builds/server/.env';

        const first = box.run('setup.sh', [], { BUILDS_REPO: origin });
        assert.equal(first.status, 0, first.stderr + first.stdout);
        assertHas(first.stdout, 'Authorization: Bearer <token>');
        assert.match(box.read(env), /^MEU_APP_MCP_TOKEN=0123abcd$/m);
        assert.match(box.read(env), /^MEU_APP_MCP_OAUTH_ISSUER=$/m);
        assert.equal(fs.statSync(box.at(env)).mode & 0o777, 0o600);
        assert.ok(box.calls().includes(
            `${ASKS} --expand `
            + `-d mcp.${DOMAIN}`
        ));
        assert.ok(box.calls().includes('systemctl enable meu-app-mcp'));
        assert.match(
            box.read('etc/systemd/system/meu-app-mcp.service'),
            / dist\/apps\/mcp\/app\.js --http$/m
        );
        assertHas(box.read(SITE_FILE), 'server_name mcp.meuapp.com.br;');

        fs.appendFileSync(box.at(env), 'MINE=1\n');
        const again = box.run('setup.sh', [], { BUILDS_REPO: origin });
        assert.equal(again.status, 0, again.stderr);
        assertHas(box.read(env), 'MINE=1');
        assertLacks(again.stdout, 'Authorization: Bearer');

        box.forget();
        const deploy = box.run('deploy.sh');
        assert.equal(deploy.status, 0, deploy.stderr + deploy.stdout);
        assert.match(deploy.stdout, /MCP: {2}https:\/\/mcp\.meuapp\.com\.br\/mcp/);
        const calls = box.calls();
        assert.ok(!calls.some(call => call.startsWith('npm')));
        assert.ok(calls.includes('systemctl restart meu-app-mcp'));
        assert.ok(calls.includes('curl http://127.0.0.1:5860/health'));
        assert.ok(calls.includes(`curl https://mcp.${DOMAIN}/health`));

        fs.rmSync(box.at(env));
        const bare = box.run('deploy.sh');
        assert.notEqual(bare.status, 0);
        assertHas(bare.stderr, 'setup.sh writes it');
    });

    const UNIT = 'etc/systemd/system/meu-app-mcp.service';

    it('setup takes the token of the old mcp/ folder along', async () => {
        const p = await scaffold('mcp', 'mcp-env-project');
        const origin = mcpBuilds(path.join(root, 'mcp-env-origin'));
        const box = server(p, 'mcp-env');
        const checkout = 'apps/meu-app/builds';
        fs.mkdirSync(box.at('apps/meu-app'), { recursive: true });
        execFileSync('git', ['clone', '-q', origin, box.at(checkout)]);
        fs.mkdirSync(box.at(`${checkout}/mcp`));
        const token = 'MEU_APP_MCP_TOKEN=old\n';
        fs.writeFileSync(box.at(`${checkout}/mcp/.env`), token);

        const setup = box.run('setup.sh', [], { BUILDS_REPO: origin });
        assert.equal(setup.status, 0, setup.stderr + setup.stdout);
        assert.equal(box.read(`${checkout}/server/.env`), token);
        assertLacks(setup.stdout, 'Authorization: Bearer');
    });
    const RESTART_ALL = 'systemctl restart meu-app-api '
        + 'meu-app-site-api meu-app-mcp';

    it('as an app of the server: the .env of the server and '
        + 'its health', async () => {
        const p = await scaffold(
            'mobile-api', 'mcp-app-project', withMcp('mobile-api')
        );
        const origin = builds(path.join(root, 'mcp-app-origin'), 1, {
            server: true, mcp: true
        });
        const box = server(p, 'mcp-app');
        const first = box.run('setup.sh', [], { BUILDS_REPO: origin });
        assert.equal(first.status, 0, first.stderr + first.stdout);
        assert.doesNotMatch(first.stdout, /token/i);
        assert.ok(!box.has('apps/meu-app/builds/mcp'));
        const env = envSample(
            box.read('apps/meu-app/builds/server/.env')
        );
        assert.equal(env.TRUST_PROXY, '1');
        assert.match(env.MCP_PORT, /^\d+$/);
        assert.match(box.read(UNIT), / apps\/mcp\/app\.js$/m);
        assert.ok(box.has('apps/meu-app/log/mcp.log'));

        box.forget();
        const deploy = box.run('deploy.sh');
        assert.equal(deploy.status, 0, deploy.stderr + deploy.stdout);
        const calls = box.calls();
        assert.ok(!calls.some(call => call.startsWith('npm')));
        const at = call => calls.indexOf(call);
        assert.ok(at(RESTART_ALL) > at('knex migrate:latest'));
        assert.ok(at('knex migrate:latest') >= 0);
        assert.ok(calls.includes('curl http://127.0.0.1:5860/health'));
        assert.ok(calls.includes(`curl https://mcp.${DOMAIN}/health`));

        fs.writeFileSync(box.at(UNIT), box.read(UNIT)
            .replace('MCP_PORT=5860', 'MCP_PORT=9060'));
        box.forget();
        assert.equal(box.run('deploy.sh').status, 0);
        assert.ok(box.calls().includes(
            'curl http://127.0.0.1:9060/health'
        ));

        const sick = box.run('deploy.sh', [], { DOWN: '9060/health' });
        assert.notEqual(sick.status, 0);
        assertHas(sick.stderr, 'did not answer as expected');
    });

    it('a server that ran the package moves to the app: setup, then '
        + 'deploy', async () => {
        const p = await scaffold(
            'mobile-api', 'mcp-move-project', withMcp('mobile-api')
        );
        const old = await scaffold('mcp', 'mcp-move-old');
        const dir = path.join(root, 'mcp-move-origin');
        const origin = builds(dir, 1, { server: true });
        const box = server(p, 'mcp-move');
        const oldUnit = old.read(MCP);
        fs.writeFileSync(box.at(UNIT), oldUnit);
        const checkout = 'apps/meu-app/builds';
        fs.mkdirSync(box.at('apps/meu-app'), { recursive: true });
        execFileSync('git', ['clone', '-q', origin, box.at(checkout)]);
        fs.mkdirSync(box.at(`${checkout}/mcp`));
        const oldEnv = `${checkout}/mcp/.env`;
        fs.writeFileSync(box.at(oldEnv), 'MEU_APP_MCP_TOKEN=old\n');
        for (const unit of [API, SITE_API]) {
            fs.copyFileSync(path.join(p.dir, unit), box.at(
                `etc/systemd/system/${path.basename(unit)}`
            ));
        }

        const early = box.run('deploy.sh');
        assert.notEqual(early.status, 0);
        assertHas(early.stderr, 'still runs the MCP server from');
        assertHas(early.stderr, 'Run scripts/deploy/setup.sh');
        assert.ok(!box.calls().some(call => /restart/.test(call)));

        const setup = box.run('setup.sh', [], { BUILDS_REPO: origin });
        assert.equal(setup.status, 0, setup.stderr + setup.stdout);
        assert.match(box.read(UNIT), / apps\/mcp\/app\.js$/m);
        const backup = fs.readdirSync(box.at('apps/meu-app/backup'))
            .find(name => name.startsWith('meu-app-mcp.service.'));
        assert.equal(box.read(`apps/meu-app/backup/${backup}`), oldUnit);
        assertHas(setup.stdout, 'meu-app-mcp: not restarted');
        assertHas(setup.stdout, 'server/apps/mcp/app.js yet');
        assertHas(setup.stdout, 'mcp/.env opens nothing');
        assert.ok(box.calls().includes('systemctl restart meu-app-api'));
        assert.ok(!box.calls().includes('systemctl restart meu-app-mcp'));

        box.forget();
        const unbuilt = box.run('deploy.sh');
        assert.notEqual(unbuilt.status, 0);
        assertHas(unbuilt.stderr, 'no build with the');
        assert.ok(!box.calls().some(call => /restart/.test(call)));

        builds(dir, 2, { server: true, mcp: true, from: 2 });
        box.forget();
        const moved = box.run('deploy.sh');
        assert.equal(moved.status, 0, moved.stderr + moved.stdout);
        assert.ok(box.calls().includes(RESTART_ALL));
        assert.equal(box.read(oldEnv), 'MEU_APP_MCP_TOKEN=old\n');

        box.forget();
        const back = box.run('deploy.sh', ['--build', '1']);
        assert.notEqual(back.status, 0);
        assertHas(back.stderr, 'build 1 is from before the MCP server');
        assert.ok(box.calls().includes(RESTART_ALL));
        assert.ok(box.calls().includes(
            'curl http://127.0.0.1:4000/api/status'
        ));
    });
});

describe('deploy.sh, on a fake server', () => {
    async function ready(name, preset, count) {
        const withServer = preset !== 'local';
        const p = await scaffold(preset, `${name}-project`,
            withSite(preset));
        const origin = builds(path.join(root, `${name}-origin`), count, {
            server: withServer
        });
        const box = server(p, name);
        const setup = box.run('setup.sh', [], { BUILDS_REPO: origin });
        assert.equal(setup.status, 0, setup.stderr);
        box.forget();
        return { box, origin };
    }
    const count = (box, pattern) =>
        box.calls().filter(call => pattern.test(call)).length;

    it('site: takes the modules of the build, restarts, checks both '
        + 'ways', async () => {
        const modules = 'apps/meu-app/builds/ui/site/node_modules';
        const { box, origin } = await ready('deploy-site', 'local', 1);
        const first = box.run('deploy.sh');
        assert.equal(first.status, 0, first.stderr + first.stdout);
        assertHas(first.stdout, 'Deploy complete (build #1)');
        assert.ok(box.calls().includes('systemctl restart meu-app-site'));
        for (const page of ['/robots.txt', '/sitemap.xml', '/privacy']) {
            for (const base of ['http://127.0.0.1:3000',
                `https://${DOMAIN}`]) {
                assert.ok(box.calls().includes(`curl ${base}${page}`),
                    base + page);
            }
        }

        builds(origin, 2, { from: 2 });
        const second = box.run('deploy.sh');
        assertHas(second.stdout, 'Deploy complete (build #2)');
        assert.equal(box.read(`${modules}/ejs/index.js`), '// 2');

        const back = box.run('deploy.sh', ['--build', '1']);
        assert.equal(back.status, 0, back.stderr);
        assertHas(back.stdout, 'Deploy complete (build #1)');
        assert.equal(box.read('apps/meu-app/builds/ui/site/app.js'), '// 1');
        assert.equal(box.read(`${modules}/ejs/index.js`), '// 1');
        const forward = box.run('deploy.sh');
        assertHas(forward.stdout, 'Deploy complete (build #2)');
        const unknown = box.run('deploy.sh', ['--build', '9']);
        assert.notEqual(unknown.status, 0);
        assertHas(unknown.stderr, 'there is no build 9');
        assert.equal(count(box, /^npm/), 0);
    });

    it('a server that installed by itself takes the modules of the next '
        + 'build', async () => {
        const p = await scaffold('local', 'deploy-moves-project',
            withSite('local'));
        const origin = builds(path.join(root, 'deploy-moves-origin'), 1, {
            modules: false
        });
        const box = server(p, 'deploy-moves');
        const setup = box.run('setup.sh', [], { BUILDS_REPO: origin });
        assert.equal(setup.status, 0, setup.stderr);
        const site = 'apps/meu-app/builds/ui/site';
        const installHere = () => {
            installModules(box.at(site), '// installed here');
            fs.writeFileSync(box.at(`${site}/.deployed-lock-sha`), 'x');
        };
        const moduleText = () => box.read(`${site}/node_modules/ejs/index.js`);

        installHere();
        box.forget();
        const early = box.run('deploy.sh');
        assert.notEqual(early.status, 0);
        assertHas(early.stderr, 'this build has no ui/site/node_modules');
        assert.equal(count(box, /^systemctl restart/), 0);
        assert.equal(moduleText(), '// installed here');

        builds(origin, 2, { from: 2 });
        const moved = box.run('deploy.sh');
        assert.equal(moved.status, 0, moved.stderr + moved.stdout);
        assert.equal(moduleText(), '// 2');
        assert.ok(!box.has(`${site}/.deployed-lock-sha`));

        installHere();
        builds(origin, 3, { from: 3 });
        const over = box.run('deploy.sh');
        assert.equal(over.status, 0, over.stderr + over.stdout);
        assert.equal(moduleText(), '// 3');

        const back = box.run('deploy.sh', ['--build', '1']);
        assert.notEqual(back.status, 0);
        assertHas(back.stderr, 'Nothing was changed');
        assert.equal(moduleText(), '// 3');
        assert.equal(count(box, /^npm/), 0);
    });

    it('site: fails loudly on a 502, a wrong address or no setup',
        async () => {
            const { box } = await ready('deploy-fails', 'local', 1);
            const down = box.run('deploy.sh', [], {
                DOWN: `${DOMAIN}/sitemap.xml`
            });
            assert.notEqual(down.status, 0);
            assertHas(down.stderr, 'public addresses do not');
            assert.equal(box.run('deploy.sh', ['--local'], {
                DOWN: `${DOMAIN}/sitemap.xml`
            }).status, 0);

            const wrong = box.run('deploy.sh', [], {
                SITEMAP: 'http://localhost:3000'
            });
            assert.notEqual(wrong.status, 0);
            assertHas(wrong.stderr, 'SITE_URL comes from the unit');

            const unit = box.at(UNIT_FILE);
            fs.writeFileSync(unit, fs.readFileSync(unit, 'utf8')
                .replace('PORT=3000', 'PORT=9020'));
            box.forget();
            assert.equal(box.run('deploy.sh').status, 0);
            assert.ok(box.calls().includes(
                'curl http://127.0.0.1:9020/robots.txt'
            ));

            fs.rmSync(unit);
            const none = box.run('deploy.sh');
            assert.notEqual(none.status, 0);
            assertHas(none.stderr, 'Run scripts/deploy/setup.sh');
        });

    it('server: migrates before the restart, and not when going back',
        async () => {
            const { box } = await ready('deploy-server', 'mobile-api', 2);
            const first = box.run('deploy.sh');
            assert.equal(first.status, 0, first.stderr + first.stdout);
            const calls = box.calls();
            const at = pattern => calls.findIndex(call => pattern.test(call));
            assert.equal(at(/^npm/), -1);
            assert.ok(at(/^knex migrate:latest/) >= 0);
            assert.ok(at(/^systemctl restart meu-app-api meu-app-site-api/)
                > at(/^knex/));
            for (const url of ['http://127.0.0.1:4000/api/status',
                'http://127.0.0.1:4001/site/health',
                `https://api.${DOMAIN}/api/status`,
                `https://api-site.${DOMAIN}/site/health`,
                `https://${DOMAIN}/robots.txt`]) {
                assert.ok(calls.includes(`curl ${url}`), url);
            }

            box.forget();
            assert.equal(box.run('deploy.sh', ['--build', '1']).status, 0);
            assert.equal(count(box, /^knex/), 0);

            box.forget();
            const failed = box.run('deploy.sh', [], {
                MIGRATION_FAILS: '1'
            });
            assert.notEqual(failed.status, 0);
            assertHas(failed.stderr, 'Nothing was restarted');
            assert.equal(count(box, /^systemctl restart/), 0);

            fs.rmSync(box.at('apps/meu-app/builds/server/.env'));
            const noEnv = box.run('deploy.sh');
            assert.notEqual(noEnv.status, 0);
            assertHas(noEnv.stderr, '.env is missing');
        });
});

describe('deploy.sh --only, on a fake server', () => {
    const EVERY = { server: true, mcp: true, admin: true };
    const CHECKOUT = 'apps/meu-app/builds';
    const LOCAL = {
        api: ['http://127.0.0.1:4000', 'http://127.0.0.1:4001'],
        site: ['http://127.0.0.1:3000'],
        admin: [],
        mcp: ['http://127.0.0.1:5860']
    };
    const PUBLIC = {
        api: [`https://api.${DOMAIN}`, `https://api-site.${DOMAIN}`],
        site: [`https://${DOMAIN}`],
        admin: [`https://app.${DOMAIN}`],
        mcp: [`https://mcp.${DOMAIN}`]
    };
    const PIECES = {
        api: {
            restarts: ['systemctl restart meu-app-api meu-app-site-api'],
            says: /^API: {2}https:\/\/api\./m
        },
        site: {
            restarts: ['systemctl restart meu-app-site'],
            says: /^Site: https:\/\/meuapp\./m
        },
        admin: {
            restarts: [],
            says: /^App: {2}https:\/\/app\./m
        },
        mcp: {
            restarts: ['systemctl restart meu-app-mcp'],
            says: /^MCP: {2}https:\/\/mcp\./m
        }
    };
    const every = table => Object.values(table).flat().sort();
    const started = (box, word) => box.calls()
        .filter(call => call.startsWith(`${word} `));
    const fetched = box => [...new Set(started(box, 'curl')
        .map(call => new URL(call.slice(5)).origin))].sort();
    let p;
    let box;
    let origin;

    before(async () => {
        p = await scaffold('web', 'only-project', withMcp('web'));
        origin = builds(path.join(root, 'only-origin'), 1, EVERY);
        box = server(p, 'only');
        const setup = box.run('setup.sh', [], { BUILDS_REPO: origin });
        assert.equal(setup.status, 0, setup.stderr + setup.stdout);
    });

    for (const [piece, { restarts, says }]
        of Object.entries(PIECES)) {
        it(`${piece}: its units and its addresses, no other`,
            () => {
                box.forget();
                const alone = box.run('deploy.sh', ['--only', piece]);
                assert.equal(alone.status, 0, alone.stderr + alone.stdout);
                assert.deepEqual(started(box, 'npm'), []);
                assert.deepEqual(started(box, 'systemctl restart'), restarts);
                assert.equal(started(box, 'knex').length,
                    piece === 'api' ? 1 : 0);
                assert.deepEqual(fetched(box),
                    [...LOCAL[piece], ...PUBLIC[piece]].sort());
                assert.ok(alone.stdout.includes(
                    `=== Deploy complete: only ${piece} (build #1) ===`
                ));
                for (const [other, { says: line }]
                    of Object.entries(PIECES)) {
                    assert.equal(line.test(alone.stdout), other === piece,
                        `${piece} names ${other}`);
                }
                assert.match(alone.stdout, says);
                assertHas(alone.stdout,
                    'neither restarted nor checked');

                box.forget();
                const local = box.run('deploy.sh',
                    ['--local', '--only', piece]);
                assert.equal(local.status, 0, local.stderr);
                assert.deepEqual(fetched(box), [...LOCAL[piece]].sort());
                assert.deepEqual(started(box, 'systemctl restart'), restarts);
                assert.ok(!box.calls().some(
                    call => call.startsWith('openssl')
                ));
            });
    }

    it('admin: says that nothing restarts', () => {
        const alone = box.run('deploy.sh', ['--only', 'admin']);
        assertHas(alone.stdout, 'Restarting: nothing');
    });

    it('a piece that does not answer fails, another one does not see it',
        () => {
            const down = { DOWN: `mcp.${DOMAIN}/health` };
            const sick = box.run('deploy.sh', ['--only', 'mcp'], down);
            assert.notEqual(sick.status, 0);
            assertHas(sick.stderr, 'public addresses do not');
            assert.equal(
                box.run('deploy.sh', ['--only', 'site'], down).status, 0
            );
        });

    it('without --only: every unit and address, as before', () => {
        box.forget();
        const all = box.run('deploy.sh');
        assert.equal(all.status, 0, all.stderr + all.stdout);
        assert.deepEqual(started(box, 'npm'), []);
        assert.deepEqual(started(box, 'systemctl restart'), [
            'systemctl restart meu-app-api meu-app-site-api '
            + 'meu-app-site meu-app-mcp'
        ]);
        assert.equal(started(box, 'knex').length, 1);
        assert.deepEqual(fetched(box),
            [...every(LOCAL), ...every(PUBLIC)].sort());
        assert.match(all.stdout, /^=== Deploy complete \(build #1\) ===$/m);
        assert.doesNotMatch(all.stdout, /only|neither restarted/);
        for (const { says } of Object.values(PIECES)) {
            assert.match(all.stdout, says);
        }
    });

    it('refuses a piece it does not know, no piece and --build, before '
        + 'anything runs', () => {
        box.forget();
        const refused = (args, says) => {
            const result = box.run('deploy.sh', args);
            assert.notEqual(result.status, 0, args.join(' '));
            assert.match(result.stderr, says);
            assert.equal(result.stdout, '');
            assert.deepEqual(box.calls(), []);
        };
        refused(['--only', 'worker'], new RegExp(
            'worker is not a piece of this project\\.\n'
            + ' +--only takes one of: api site mcp admin\n'
        ));
        refused(['--only', 'meu-app-site'], /is not a piece/);
        refused(['--only', '--local'], /--local is not a piece/);
        refused(['--only'], /--only needs a piece/);
        refused(['--only', 'api', '--build', '1'],
            /--only does not go with --build/);
        refused(['--build', '1', '--only', 'admin'],
            /deploy\.sh --build 1\n/);
        refused(['--sole', 'api'], new RegExp('Usage: .*deploy\\.sh '
            + '\\[--build <n> \\| --only <piece>\\] \\[--local\\]'));
    });

    it('the pull brings every piece, and the others wait for their own '
        + 'deploy', () => {
        builds(origin, 2, { ...EVERY, from: 2 });
        box.forget();
        const alone = box.run('deploy.sh', ['--only', 'api']);
        assert.equal(alone.status, 0, alone.stderr + alone.stdout);
        assertHas(alone.stdout, 'only api (build #2)');
        assert.equal(box.read(`${CHECKOUT}/ui/site/app.js`), '// 2');
        assert.deepEqual(started(box, 'systemctl restart'),
            PIECES.api.restarts);

        box.forget();
        const site = box.run('deploy.sh', ['--only', 'site']);
        assert.equal(site.status, 0, site.stderr + site.stdout);
        assert.deepEqual(started(box, 'systemctl restart'),
            PIECES.site.restarts);
    });

    it('a project names its own pieces: no api in a site, no site in an '
        + 'MCP server', async () => {
        for (const [name, make, piece, pieces] of [
            ['only-site', () => scaffold('local', 'only-site-project',
                withSite('local')), 'api', 'site'],
            ['only-mcp', () => scaffold('mcp', 'only-mcp-project'),
                'site', 'mcp'],
            ['only-apis', () => scaffold('mobile-api',
                'only-apis-project'), 'admin', 'api']
        ]) {
            const other = server(await make(), name);
            const result = other.run('deploy.sh', ['--only', piece]);
            assert.notEqual(result.status, 0, name);
            assert.ok(result.stderr.includes(
                `ERROR: ${piece} is not a piece of this project.\n`
                + `       --only takes one of: ${pieces}\n`
            ), result.stderr);
            assert.equal(result.stdout, '');
            assert.deepEqual(other.calls(), []);
            const help = other.run('deploy.sh', ['--help']).stdout;
            assert.match(help, new RegExp(`^ {2}${pieces} {2,}\\S`, 'm'));
            assert.doesNotMatch(help,
                new RegExp(`^ {2}${piece} {2,}\\S`, 'm'));
        }
    });
});

describe('the admin in production', () => {
    it('calls hosts that nginx serves and its own policy allows',
        async () => {
            const p = await scaffold('web', 'admin-hosts', withMcp('web'));
            const nginx = p.read('misc/nginx.conf');
            const urls = [...p.read('ui/admin/src/lib/config.ts')
                .matchAll(/https:\/\/([\w.$]+)/g)].map(([, host]) => host);
            assert.deepEqual(urls, [`api.${DOMAIN}`, `mcp.${DOMAIN}`]);
            for (const host of urls) {
                assert.ok(nginx.includes(`server_name ${host};`), host);
            }
            assert.match(nginx, new RegExp(
                `connect-src 'self' https://api\\.${DOMAIN}[ ;]`
            ));
        });
});
