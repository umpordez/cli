#!/usr/bin/env node

var NODE = [22, 12];

var have = process.versions.node.split('.').map(Number);
if (have[0] < NODE[0] || (have[0] === NODE[0] && have[1] < NODE[1])) {
    console.error(
        '{{PROJECT_SLUG}}-mcp needs Node.js ' + NODE.join('.')
        + ' or newer, and this is ' + process.versions.node + '.\n'
        + 'Get the current one at https://nodejs.org, or with nvm: '
        + 'nvm install ' + NODE[0]
    );
    process.exit(1);
}

import('../dist/apps/mcp/app.js').catch(function (err) {
    console.error(err);
    process.exit(1);
});
