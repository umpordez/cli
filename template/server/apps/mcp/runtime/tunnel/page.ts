import { createHash } from 'node:crypto';

const STYLE = `
:root { color-scheme: light dark; font: 16px/1.5 system-ui, sans-serif }
body { max-width: 26rem; margin: 12vh auto; padding: 0 1.25rem }
h1 { font-size: 1.4rem }
input:not([type=checkbox]) { font: 1.4rem ui-monospace, monospace;
    letter-spacing: .1em; width: 100%; box-sizing: border-box;
    padding: .6rem; text-transform: uppercase }
label { display: block; margin: 1rem 0 }
button { font: inherit; padding: .6rem 1.2rem }
.wrong { color: #d33 }
`;

const STYLE_HASH = createHash('sha256').update(STYLE).digest('base64');

const ESCAPES: Record<string, string> = {
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
};

const escapeHtml = (text: string) =>
    text.replace(/[&<>"']/g, letter => ESCAPES[letter] ?? '');

export function policyFor(redirect: string): string {
    return `default-src 'none'; style-src 'sha256-${STYLE_HASH}'; `
        + `form-action 'self' ${new URL(redirect).origin}; `
        + "base-uri 'none'; frame-ancestors 'none'";
}

export function renderLoginPage({ app, client, redirect, canWrite, isWrong }: {
    app: string;
    client: string;
    redirect: string;
    canWrite: boolean;
    isWrong: boolean;
}): string {
    return `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<title>${escapeHtml(app)}</title>
<style>${STYLE}</style>
<h1>Connect ${escapeHtml(client)} to ${escapeHtml(app)}?</h1>
<p>It will read what ${escapeHtml(app)} keeps. The access goes to
<strong>${escapeHtml(new URL(redirect).host)}</strong>.</p>
<p>Go on only if you started this yourself, just now.</p>
<form method="post">
<label>The code in the terminal of ${escapeHtml(app)}
<input name="code" required autofocus autocomplete="off"
    spellcheck="false" maxlength="20"></label>
${isWrong ? '<p class="wrong">That is not the code.</p>' : ''}
${canWrite ? `<label><input type="checkbox" name="write">
Let it change things too</label>` : ''}
<button>Connect</button>
</form>
</html>
`;
}
