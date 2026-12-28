#!/usr/bin/env node

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import {
    APP, APP_PATH, PLAY_LISTING, STORE_CONFIG, easEnv, isStarter,
    playLocales, readJson
} from './lib.mjs';

const HELP = `store-listing: sends the store pages to the App Store and to
Google Play: texts, screenshots, icon and contact, in every language.

  node scripts/store/store-listing.mjs             both stores, asks first
  node scripts/store/store-listing.mjs --ios       only the App Store
  node scripts/store/store-listing.mjs --android   only Google Play
  node scripts/store/store-listing.mjs --dry       checks the files and says
                                                   what would be sent
  node scripts/store/store-listing.mjs --check     what Google Play has now,
                                                   next to the files here
  node scripts/store/store-listing.mjs --yes       does not ask
  node scripts/store/store-listing.mjs --pull      the other way: writes what
                                                   the stores have now over
                                                   the files here

With --missing the pull only fills in what the files here do not have:
your texts stay. --pull takes --ios or --android too, and --images to replace the images
that are here. For the App Store it runs \`eas metadata:pull\` in a
terminal, where you can log in, or with an App Store Connect API key.
With neither, or with --public, it reads the public page: everything but
the keywords and the promo text, which stay as they are here.

The files are in ${APP_PATH}/: store.config.json (App Store, sent with
\`eas metadata:push\`) and fastlane/metadata/android/<locale>/ (Google
Play, sent with play-listing.mjs). The header and the search image of
the App Store go with store-creatives.mjs. Images are made by
./scripts/shots/shots.sh. The limits are checked first (check-store.mjs), and
a text that still says TODO stops everything.

The pre-release sends both. This is for a page that changes with no new
version. The App Store keeps the texts in the version store.config.json
names. Google Play has no such thing: its page changes for everybody
once Google approves it, whatever version is out. To choose the day,
turn on Managed publishing in the Play Console (Publishing overview):
what is approved waits there until you publish it, with the build.

eas asks for the Apple team and provider on each login when your account
has more than one. To choose once, in ${APP_PATH}/package.json:

  "appleAccount": { "teamId": "ABCDE12345", "providerId": 123456789 }

--check reads only Google Play: eas has no way to read the App Store
without writing over store.config.json.`;

const FLAGS = [
    '--ios', '--android', '--dry', '--check', '--pull', '--missing',
    '--images', '--public', '--yes', '--help', '-h'
];
const EAS_WITH_SCREENSHOTS = 28;

const args = process.argv.slice(2);
const has = flag => args.includes(flag);

function stop(message) {
    console.error(`${message}\nNothing was sent.`);
    process.exit(1);
}

function script(name, ...rest) {
    return spawnSync(
        process.execPath, [join(import.meta.dirname, name), ...rest],
        { stdio: 'inherit' }
    ).status === 0;
}

function eas(...rest) {
    return spawnSync('eas', rest, { cwd: APP, encoding: 'utf8' });
}

function filesWithTodo(stores) {
    const files = [
        ...(stores.ios ? [STORE_CONFIG] : []),
        ...(stores.android ? playLocales().flatMap(locale =>
            ['title', 'short_description', 'full_description'].map(
                name => join(PLAY_LISTING, locale, `${name}.txt`)
            )) : [])
    ];
    return files.filter(file => existsSync(file)
        && isStarter(readFileSync(file, 'utf8')));
}

function checkApple() {
    console.log('\nChecking eas and its login');
    const version = eas('--version').stdout ?? '';
    const major = Number(/^eas-cli\/(\d+)\./.exec(version)?.[1] ?? 0);
    if (major < EAS_WITH_SCREENSHOTS) {
        stop(`${major ? `eas-cli ${major} is too old to send screenshots`
            : 'eas-cli not found'}: npm install -g eas-cli`);
    }
    if (eas('whoami').status !== 0) {
        stop('eas is not logged in: eas login');
    }
}

function checkPlay() {
    const { serviceAccountKeyPath = './google-play-key.json' } =
        readJson(join(APP, 'eas.json')).submit?.production?.android ?? {};
    if (!existsSync(resolve(APP, serviceAccountKeyPath))) {
        stop(`No Google Play key at ${APP_PATH}/${serviceAccountKeyPath}.`);
    }
}

function showApple() {
    const { apple } = readJson(STORE_CONFIG);
    console.log(`\nApp Store, version ${apple.version}`);
    for (const [locale, info] of Object.entries(apple.info)) {
        const shots = Object.values(info.screenshots ?? {}).flat().length;
        console.log(`  ${locale}: "${info.title}", ${shots} screenshots`);
    }
}

async function confirm(stores) {
    if (has('--yes')) {
        return true;
    }
    if (!process.stdin.isTTY) {
        stop('No terminal to ask in: run it again with --yes.');
    }
    const where = [
        stores.ios && 'the App Store', stores.android && 'Google Play'
    ].filter(Boolean).join(' and ');
    const ask = createInterface({
        input: process.stdin, output: process.stdout
    });
    const answer = await ask.question(`\nSend this to ${where}? [y/N] `);
    ask.close();
    return /^[ys]/i.test(answer.trim());
}

function pull(stores) {
    const images = ['--images', '--missing'].filter(has);
    const how = has('--public') ? ['--public'] : [];
    const done = [
        !stores.android || script('play-listing.mjs', '--pull', ...images),
        !stores.ios || script('app-store-pull.mjs', ...how, ...images)
    ];
    process.exitCode = done.every(Boolean) ? 0 : 1;
}

async function main() {
    const strange = args.find(arg => !FLAGS.includes(arg));
    if (strange) {
        stop(`Unknown argument: ${strange}. See --help.`);
    }
    if (has('--help') || has('-h')) {
        console.log(HELP);
        return;
    }
    if (has('--check')) {
        process.exitCode = script('play-listing.mjs', '--check') ? 0 : 1;
        return;
    }

    const isBoth = has('--ios') === has('--android');
    const stores = {
        ios: isBoth || has('--ios'), android: isBoth || has('--android')
    };
    if (has('--pull')) {
        pull(stores);
        return;
    }
    if (!script('check-store.mjs')) {
        stop('Fix the listings above.');
    }
    if (stores.ios) {
        showApple();
    }
    if (stores.android) {
        console.log('\nGoogle Play');
        if (!script('play-listing.mjs', '--dry')) {
            stop('The Google Play listing could not be read.');
        }
    }
    const todo = filesWithTodo(stores);
    if (todo.length) {
        stop(`Still says TODO:\n  ${todo.join('\n  ')}`);
    }
    if (has('--dry')) {
        return;
    }

    if (stores.ios) {
        checkApple();
    }
    if (stores.android) {
        checkPlay();
    }
    if (!await confirm(stores)) {
        console.log('Nothing was sent.');
        return;
    }
    if (stores.ios) {
        console.log('\n==> App Store (eas metadata:push)\n  eas sends '
            + 'every screenshot too: it can take some minutes');
        const { status } = spawnSync(
            'eas', ['metadata:push'],
            { cwd: APP, env: easEnv(), stdio: 'inherit' }
        );
        if (status !== 0) {
            console.error('The App Store push failed: look at App Store '
                + 'Connect, part of it may be there.'
                + (stores.android ? ' Google Play got nothing.' : ''));
            process.exitCode = 1;
            return;
        }
        console.log('\n==> App Store, header and search images');
        if (!script('store-creatives.mjs', '--yes')) {
            console.error('The header and search images did not go: the '
                + 'reason is above. The rest of the page did.');
            process.exitCode = 1;
        }
    }
    if (stores.android) {
        console.log('\n==> Google Play (play-listing.mjs)');
        if (!script('play-listing.mjs')) {
            console.error('Google Play did not finish: the reason is above.'
                + (stores.ios ? ' The App Store listing was sent.' : ''));
            process.exitCode = 1;
        }
    }
}

await main();
