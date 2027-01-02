#!/usr/bin/env node

var MIN_NODE = [22, 12];

var have = process.versions.node.split('.').map(Number);
if (have[0] < MIN_NODE[0]
    || (have[0] === MIN_NODE[0] && have[1] < MIN_NODE[1])) {
    console.error(
        '{{PROJECT_SLUG}} needs Node.js ' + MIN_NODE.join('.')
        + ' or newer, and this is ' + process.versions.node + '.\n'
        + 'Get the current one at https://nodejs.org, or with nvm: '
        + 'nvm install ' + MIN_NODE[0]
    );
    process.exit(1);
}

import('../dist/cli.js').catch(function (err) {
    console.error(err);
    process.exit(1);
});
