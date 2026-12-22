# {{PROJECT_NAME}} docs

Everything written about the project outside the code lives in this
folder. Next to the code there is only each app's `AGENTS.md` and
`README.md`.

## Start here

| I want to… | Read |
|---|---|
| Run it on my machine | [README.md](../README.md#run-it) |
| Know what we are building, and what we are not | [product.md](./product.md) |
| Follow the code style | [code.md](../code.md) |
| Work with Claude or another coding agent | [AGENTS.md](../AGENTS.md) |

## Build

| Doc | What is in it |
|---|---|
<!-- if server -->
| [architecture.md](./architecture.md) | How the code is organized; a feature added step by step |
| [api.md](./api.md) | Every endpoint, with request and response. `npm test` checks it against the routes |
<!-- end -->
<!-- if mobile -->
| [mobile.md](./mobile.md) | The app: first build, look, native code, what needs setup |
| [scripts.md](./scripts.md) | Every script: run on a device, icons, versions, database |
<!-- end -->

## Ship

| Doc | What is in it |
|---|---|
<!-- if deploy -->
| [deploy.md](./deploy.md) | First deploy and every one after: `setup.sh`, `deploy.sh`, going back to a build, and what to do when it does not come up |
<!-- end -->
<!-- if storeKit -->
| [store.md](./store.md) | Store listings: where the texts are, how they go to each store, pricing, category, ASO, what only the consoles do |
| [store-copy.md](./store-copy.md) | A sheet to draft the listing texts per language, with the limits |
| [screenshots.md](./screenshots.md) | Store screenshots in every language, one command |
| [releases/](./releases/README.md) | The order of a release, the store texts of each one, and one `<version>.md` with its go/no-go. The first one is ready: [0.1.0.md](./releases/0.1.0.md) |
<!-- end -->
<!-- if mobile !storeKit -->
| `umpordez add store` | Brings the store listing, screenshots and release docs when you are ready to publish |
<!-- end -->

## Adding a doc

One file per subject, named for what it answers, linked from this
page. Folders that tend to show up as a project grows:

| Folder | For |
|---|---|
| `design/` | A decision before it becomes code: the problem, the options, what was chosen and why |
| `research/` | What was learned from users, competitors and the market, condensed |
| `legal/` | Terms, privacy and consent drafts, each marked reviewed or not |

Write what the code can't say: why, for whom, what was ruled out. When
a doc and the code disagree, fix the doc in the same change.
