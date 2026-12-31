export interface McpToken<When = string> {
    id: string;
    name: string;
    can_write: boolean;
    expires_at: When;
    utc_last_used_on: When | null;
    utc_created_on: When;
}
