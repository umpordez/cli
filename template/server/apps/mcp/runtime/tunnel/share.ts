import type http from 'node:http';
import { LOOPBACK, makeHttpServer, METADATA_PATH } from '../http.js';
import { makeServer, onlyReads, type Parts } from '../server.js';
import { bearerOf } from '../token.js';
import { APPS } from './grants.js';
import { OAuthRoutes, scopesOf, type Share } from './oauth.js';

const LONGEST_CALL = 1024 * 1024;

export function makeShareServer(parts: Parts, share: Share): http.Server {
    const { grants, canWrite } = share;
    const reads = onlyReads(parts);
    const login = new OAuthRoutes(share);

    return makeHttpServer(({ requestInfo }) => {
        const token = bearerOf(requestInfo?.headers.get('Authorization'));
        const isWriter = canWrite && grants.allowed(token)?.write === true;
        return makeServer(isWriter ? parts : reads);
    }, {
        name: parts.name,
        area: 'tunnel',
        maxBodyBytes: LONGEST_CALL,
        get hosts() {
            const outside = URL.parse(share.address)?.hostname;
            return outside ? [...LOOPBACK, outside] : LOOPBACK;
        },
        get origins() {
            return [share.address, ...APPS];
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
            allows: async token => grants.allowed(token) !== undefined
        },
        extraRoute: (req, res, url) => login.answerRequest(req, res, url)
    });
}
