const isLocalhost = location.hostname === 'localhost';

export const API_BASE_URL = isLocalhost
    ? 'http://localhost:{{API_PORT}}'
    : 'https://api.{{DOMAIN}}';
//: if mcpServer server

export const MCP_URL = isLocalhost
    ? 'http://localhost:{{MCP_PORT}}/mcp'
    : 'https://mcp.{{DOMAIN}}/mcp';
//: end
