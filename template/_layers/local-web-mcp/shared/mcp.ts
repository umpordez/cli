// How the person's own AI app gets to this one, for the web app to show.

/** One thing an AI app can do here. */
export interface McpTool {
    /** It has a text under `mcp.tools` in i18n. */
    name: string;
    /** It changes something; the others only read. */
    changes: boolean;
}

export interface McpInfo {
    /** Where `{{PROJECT_SLUG}} mcp --http` listens. */
    port: number;
    /** It is running now. */
    up: boolean;
    tools: McpTool[];
}
