import type http from 'node:http';
import { LOOPBACK, makeHttpServer, METADATA_PATH } from '../http.js';
import { makeServer, onlyReads, type McpDefinition } from '../server.js';
import { bearerOf } from '../token.js';
import { KNOWN_APP_ORIGINS } from './grants.js';
import { OAuthRoutes, scopesOf, type Share } from './oauth.js';

const MAX_CALL_BYTES = 1024 * 1024;

export function makeShareServer(
    definition: McpDefinition, share: Share
): http.Server {
    const { grants, canWrite } = share;
    const readOnly = onlyReads(definition);
    const login = new OAuthRoutes(share);

    return makeHttpServer(({ requestInfo }) => {
        const token = bearerOf(requestInfo?.headers.get('Authorization'));
        const isWriter = canWrite && grants.findGrant(token)?.write === true;
        return makeServer(isWriter ? definition : readOnly);
    }, {
        name: definition.name,
        area: 'tunnel',
        maxBodyBytes: MAX_CALL_BYTES,
        get hosts() {
            const outside = URL.parse(share.address)?.hostname;
            return outside ? [...LOOPBACK, outside] : LOOPBACK;
        },
        get origins() {
            return [share.address, ...KNOWN_APP_ORIGINS];
        },
        auth: {
            get challenge() {
                return `Bearer resource_metadata="${share.address}`
                    + `${METADATA_PATH}/mcp", `
                    + `scope="${scopesOf(share).join(' ')}"`;
            },
            get metadata() {
                return {
                    resource: `${share.address}/mcp`,
                    authorization_servers: [share.address],
                    scopes_supported: scopesOf(share),
                    bearer_methods_supported: ['header'],
                    resource_name: share.app
                };
            },
            allows: async token => grants.findGrant(token) !== undefined
        },
        extraRoute: (req, res, url) => login.answerRequest(req, res, url)
    });
}
