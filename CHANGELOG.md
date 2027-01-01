# Changelog

What each version of `umpordez` brought. After installing one, run
`umpordez update` in existing projects.

## 1.35.0

- **The server never runs `npm install` again.** `umpordez build`
  installs the production dependencies on your machine, for Linux, when
  a lockfile changed, and commits `node_modules` with the build.
  `deploy.sh` only pulls, migrates, restarts and checks, and going back
  to a build brings its modules too. The first build of each project
  installs everything once, so that commit is large. **Run `umpordez
  update` and `umpordez build` before the next deploy:** the new
  `deploy.sh` refuses a build without `node_modules`, and that includes
  going back to an old one.
- **Apple, Google and purchases are left out for real.** What you did
  not pick leaves no file, route, package or test.
  `create --without apple,google,iap` says it with no questions, and
  `umpordez add iap` (or `apple`, `google`) brings it later. With
  purchases off, whoever signs in has the backup.
- **`shared/` at the root has the types of what the API answers**, for
  the server and the admin. An import has the name of its folder now:
  `#apps/`, `#console/`, `#i18n/` and `#shared/`. What was `#shared/` is
  `#apps-shared/`, for `server/apps/shared/`. `update` changes your
  files too, and lists the ones to change by hand. `BaseModel` is in
  `server/core/models/base-model.ts`.
- **The backup of the app no longer loses data.** It is restored once per
  login and merged with what is on the device, where each new token
  replaced it. The export works again.
- **The onboarding of the app asks one thing** and ends with the first
  item saved. Two new skills: `onboarding` and `sync-data`.
- **Logs follow a request.** Each line has its `r=<id>`, which the answer
  has in `X-Request-Id`. Each MCP tool and each call the server makes
  outside has a line, with how it ended and how long it took.
- An MCP tool whose input had a transform always failed: fixed. Every
  tool must say `changes` now, `true` or `false`: one that forgot it was
  open to who can only read.
- A purchase cancelled in the store counts as a cancel, not as an error.
- Two projects that build at the same time no longer mix their `.env`.
- The admin and the site have tests (`npm test`), and the server has
  more: accounts, files, backup, purchases and the logins. `server/knex.sh`
  is gone: use `npm run migrate:*`.
- On Mac and Linux one command downloads the executable: see the README.
  There is a `CONTRIBUTING.md`, and the license is a file.

## 1.34.0

- **`scripts/` has a folder for each subject:** `app/`, `release/`,
  `store/`, `shots/` and `deploy/`. `umpordez run` lists them by folder
  and still runs one by its name. `umpordez update` and `umpordez
  adopt` move the files. **On the server the deploy is now
  `./scripts/deploy/deploy.sh`**: a cron or a CI with an old path needs
  the new one, and so does a script of yours that calls another.
- **Four scripts are gone.** `brand.sh` was `umpordez brand`,
  `release.sh` was the preflight with a list of commands,
  `appstore-resize.sh` had no use since `shots.sh`, and
  `server/tests/test.sh` was `node --test`. `update` keeps one you
  edited.
- Inside, the CLI is `commands/`, `core/` and `brand/`.

## 1.33.0

- **A new skill for any project, `write-test`.** It says what a test must
  prove, which one of the project to copy, and when no test is better.
- **Five skills learned from pstack, of poteto.** `fix-bug`: after two
  fixes that failed, test what both took for granted. `finish-change`:
  name the fact that makes a change safe, and prove it by running.
  `simple-code`: two writers get a place each before they get a lock.
  `server-feature` and `production`: a task or a step of a script can
  run twice and stop in the middle.

## 1.32.1

- The executables are made in a simpler way. They work the same.

## 1.32.0

- **`umpordez` runs without Node.js.** Each release on GitHub now has an
  executable for Windows, Mac (Apple and Intel) and Linux (x64 and
  ARM), with everything inside. It is the package of npm plus the
  official Node.js: the first run unpacks it in the cache folder of the
  person. The projects it creates still need Node.js to run.

## 1.31.1

- **Skills live only in `.agents/skills/`.** `create` and `update` no
  longer make links in `.claude/skills/`: Claude Code reaches them by
  the table in `AGENTS.md`, like every other agent. A skill you write
  needs its row there. In a project that 1.31.0 made or updated, the
  links still work and `update` leaves them: delete them when you like.

## 1.31.0

- **Every project has skills for coding agents, in `.agents/skills/`.**
  Seven are for any project: `code-style` (early returns, flat
  functions, names, conditions, async), `simple-code` (what already
  exists, where new code goes, what to undo), `project-structure`
  (where a file lives and what it may import), `fix-bug`, `finish-change`,
  `release-version` and `keep-a-lesson`, which also says how to write
  one. The others come with their piece: `server-feature`,
  `admin-page`, `site-page`, `mobile-screen`, `mcp-tool`, `production`
  and, in `local-web`, `local-web-feature` and `worker-task`.
- **`AGENTS.md` is shorter.** An agent loads it in every task, and it
  carried the rules of every piece, the style and the structure. Those
  are skills now, opened only when the task needs it, and `AGENTS.md` has a table
  that says which one to read before what.
- **Claude Code finds them too.** It reads only `.claude/skills/`, so
  `create` and `update` put a link there for each skill, the ones you
  write included. A folder or a link of yours with the same name stays.
- **Lint keeps more of the code style,** in every package: no `else`
  after a `return`, no ternary inside another, no fourth level of
  nesting, no endless loop, no regex with `g` kept by the module, a
  function with a body is a declaration, `&&` inside `||` in
  parentheses, single quotes, no trailing commas and types in
  PascalCase. The template follows all of it. After an `update`, your
  own code may fail these: `npm run lint -- --fix` corrects the format,
  and the rest is by hand, or a line turned off in your `eslint.config`.
- `umpordez update` brings the skills to an existing project. An
  `AGENTS.md` you edited is asked about, as always: if you keep yours,
  add the table of skills to it by hand.

## 1.30.3

- **`umpordez run ios` works with Xcode 27.3 in a project on an older
  Expo.** That Xcode has DeviceHub in the place of Simulator.app, and an
  older Expo stops at "Can't determine id of Simulator app", even to
  install on an iPhone. When the Expo of the project does not know
  DeviceHub and there is no Simulator.app, `run-ios.sh` builds with
  Xcode, installs and opens the app itself. With a newer Expo, or with
  Simulator.app, nothing changes. `umpordez update` brings it to an
  existing project.
- **`shots.sh` opens DeviceHub** when there is no Simulator.app.

## 1.30.1

- **`umpordez build` takes a site that lives in `site/`.** It only knew
  `ui/site/`, so in a project adopted with the site at its root it built
  the server, skipped the site and said nothing. Now the site goes to
  the same place in the builds repository, `builds/site/`, with its
  `.env` and its `node_modules` kept, and `umpordez build-deps` installs
  it there. The folder counts when its `package.json` has `build` and
  `start`. A project with `ui/site/` is the same as before.

## 1.30.0

- **`umpordez release` is one family: `mobile`, `github`, `server` and
  each piece of the server.** Alone it sends nothing: it lists what this
  project can release. `release mobile` is the stores, as `release` was.
  `release github` publishes a version on GitHub. `release api` (or
  `site`, `admin`, `mcp`) builds only that piece into the builds
  repository, as `umpordez build` does, with its number, its tag and
  the push, and `release server` builds every piece. The server targets
  never connect to the server: they end with what is left to run there,
  `cd /apps/<slug>/app && git pull && ./scripts/deploy.sh --only api`,
  or the plain `./scripts/deploy.sh` after `release server`. They warn
  when the project has commits that are not pushed, since the server
  pulls the project too.
- **`umpordez release github` publishes a version on GitHub.** It pushes
  the tag, creating it when there is none, and creates the release with
  `gh`. The description is the section of that version in
  `CHANGELOG.md`, with a link that compares it to the tag before. With
  no argument it takes the newest version, with `1.2.3` that one, and
  `--all` goes through every version that has no release yet, oldest
  first. A release that is already there is skipped. `--dry` only shows
  what it would do, `--draft` and `--prerelease` mark it, `--update`
  rewrites one that exists, and `--notes <file>` and `--title <text>`
  take the place of the changelog and of the tag.
- **It works in any git repository with a `CHANGELOG.md`,** made here or
  not. It reads both heading forms, `## 1.2.3` and
  `## [1.2.3] - 2026-01-31`. What it needs is yours: `gh` installed and
  logged in (`gh auth login`), `origin` on GitHub, and the commit of the
  version already pushed. It never pushes a branch. A new tag goes on
  the commit named `<version>: ...` or `release <version>`, or on
  `--at <commit>`.
- **`umpordez release mobile` ends on GitHub.** After the tag it pushes
  it and creates the release, when `gh` is there and the commit is on
  the remote. When it cannot, the plan says why before it asks, the
  stores go on as before, and `umpordez release github` does it later.
  A failure on GitHub never fails the release. `--no-github` keeps the
  tag on your machine, as it was.
- **`umpordez push [ios|android]` takes the place of three commands.**
  `push ios` sends the iOS archive, `push android` the Android build,
  and `push` with no store sends both, iOS first.
- **`umpordez push builds` sends the last build again.** `umpordez build`
  already pushes what it builds. This is the push alone, with no new
  build and no new number: for a build that did not reach the remote,
  with no network or before the builds repository had one.
- **One piece of the server can be deployed alone.**
  `umpordez build --only <piece>` is the build of that piece and nothing
  else. On the server, `./scripts/deploy.sh --only <piece>` pulls the
  builds, installs the dependencies of that piece when its lockfile
  changed, restarts only its units and fetches only its addresses. The
  migrations run only for `api`, whose units are the two APIs. `admin`
  has no unit: it is static files. `--only` does not go with
  `--build <n>`: going back takes every piece. Without `--only` the
  deploy is the full one, as before. `umpordez update` brings the new
  `deploy.sh` to the projects you have.
- **The help is in groups:** Project, Release, Mobile, Server and Brand.
- **Renamed.** No old name is kept, so a script of yours that calls one
  needs the new one. The files in `scripts/` keep their names, and
  `umpordez run <script>` still runs any of them.
  - `umpordez release` is `umpordez release mobile`
  - `umpordez github-release` is `umpordez release github`
  - `umpordez push-ios` is `umpordez push ios`
  - `umpordez push-android` is `umpordez push android`
  - `umpordez push-stores` is `umpordez push`
- **`umpordez adopt` brings the script,** `scripts/github-release.mjs`,
  and every new project has it. `umpordez update` brings it to the ones
  you have.
- **The versions of `umpordez` have tags and releases on GitHub,** each
  with its section of this file.

## 1.29.2

- **The App Store header and search images go too.** Since iOS 27 a
  product page has an image on top, and another one for the search
  results. With `header/<locale>.png` and `search/<locale>.png` in
  `screenshots/store/`, `store-listing` and `pre-release` send them, and
  skip what is there already. `node scripts/store-creatives.mjs --check`
  says what the open version has. Drawing them is yours: `STORE.md` has
  the sizes and the safe areas.
- **`node scripts/play-listing.mjs --graphic`** sends only the feature
  graphic to Google Play, and leaves texts and screenshots alone.

## 1.29.1

- **`umpordez release` has nothing to set up for the App Store.** 1.29.0
  asked for an App Store Connect API key. Now it uses the Apple login of
  `eas`, the one that already sends the store page. The key is optional,
  for a CI or to never log in, and belongs to the project: in `eas.json`,
  or in a `.env`. `eas metadata:push` takes the same key.
- **The mobile app has a `.env.sample`** with what the release commands
  read. The `.env` of the app comes before the ones of `server/` and of
  the root, also for the Google Play key.

## 1.29.0

- **`umpordez release` sends the version for review, in both stores.** It
  comes after `pre-release` and `push-stores`. It first checks that
  everything is committed, that each store has this version with its
  build, and that the release notes there are the ones here. With one
  problem nothing is sent. Then it updates the notes that differ, attaches
  the build, sends to review on the App Store and puts the versionCode in
  production on Google Play. `--dry` only checks, `--rollout 10` starts
  with 10% of the people, and a second run skips what was sent.
- **It tags the release.** `v1.2.3`, or `<app>-v1.2.3` with more than one
  app, on the commit the builds came from. The push is yours.
- The App Store part needs an App Store Connect API key, which no other
  command needed. Without one it says how to make it.

## 1.28.7

- **An app that iOS 27 would close is not sent.** Built with Xcode 27 and
  without the scene life cycle, an app closes as soon as it opens. Apple
  takes the upload all the same, and it only shows on the phone. The
  preflight now fails before the build, and `push-ios` and `archive` look
  at the built app again. Expo has the scenes from SDK 58; an older app
  needs `UIApplicationSceneManifest` and a `SceneDelegate`.

## 1.28.6

- **Android builds of several apps in a row no longer run out of memory.**
  Gradle keeps its process alive, and the next app got one with the memory
  of the last still in it: "Gradle build failed with unknown error". The
  build now has twice the metaspace, and the process leaves after a minute
  with nothing to do.

## 1.28.5

- **`check-store` stops on "beta" inside a word.** eas refuses an App
  Store name, subtitle, description or keyword with those four letters in
  a row, and the Dutch "betalen" (to pay) has them. It only showed up in
  the middle of a send. The check now names the word before it.

## 1.28.4

- **`push-stores` stops at the first store that fails.** It went on to
  Android after a failed iOS archive. The end now says which was sent,
  which failed and which did not start, with the command to go on.
- **`push-android` asks Google Play instead of guessing.** Before the
  build it stops if that versionCode is there already. When the submit
  ends in an error it looks again: a build that arrived is not reported
  as lost, and it gets its release notes.
- **A false alarm of Xcode does not end the archive.** When the only error
  is "failed with exit code 0", of a step that ended well, it archives
  once more. Any other error still stops at once.

## 1.28.3

- **The store check stops on a letter the App Store refuses.** An accented
  letter of ancient Greek or an emoji in a text made `eas metadata:push`
  fail halfway, with a second error about a new language that had nothing
  to do with it. Now the pre-release names the text and the letter before
  anything is sent.

## 1.28.2

- **Sending to Google Play says what it is doing.** It printed one line
  per language, at the end of each, and looked stuck for minutes. Now
  every step has a line before it, with the image, its number and its
  size, and a slow answer says how long it has been waiting.
- **No request to Google waits forever.** Each one has a time limit, and
  is repeated only when that is safe. An upload whose answer was lost is
  looked up before it goes again, so no image is there twice, and saving
  the edit is never sent twice.
- **`pre-release` and the App Store pull name their quiet steps too:** the
  checks, `pod install`, the login of eas and the wait when Apple is busy.

## 1.28.1

- **The Google Play page goes in a project that came with `adopt`.** The
  icon asked for `scripts/shots/texts.json`, which only a project made
  here has, and nothing was sent.
- **Two apps of one project can be cut at the same time.** The second
  `pre-release` wrote `CHANGELOG.md` as it was when it started, and the
  section of the first one was lost.

## 1.28.0

- **`pre-release` sends the page of both stores.** It sent the App Store
  one and left the Google Play one for later. It asks first: Play keeps
  no page per version, so it goes public when Google approves it, or
  when you publish it, with Managed publishing on in the Play Console.
- **An image that is already on Google Play is not sent again.** Every
  image was deleted and uploaded each time. Now only a set that changed
  is replaced, and the end says which.

## 1.27.1

- **The App Store pull waits when Apple says it is too much**, and tries
  again. A country that still does not answer is named and skipped: it
  threw away what the others had brought.
- **The Google Play key can be in the `.env` of the root**, for a project
  with no `server/`.

## 1.27.0

- **`umpordez adopt`.** The release commands in a project that did not
  come from here, or that came long ago: it writes the scripts and the
  manifest, and nothing else. The app can be in `mobile/` or in
  `mobile/<name>/`.
- **More than one app in a project.** The release commands and `run` take
  `--app <name>` or `--app all`, or the app of the folder you are in. Each
  app can have its own part of `CHANGELOG.md`, under a `# Heading`.
- **`umpordez store-listing --pull`.** The other way: what the stores have
  now, written over the files here. Texts, images, contact and the notes
  of the version in production. The App Store part works without a login
  from the public page, all but the keywords and the promo text. With
  `--missing` it writes only what the files here do not have.
- **With several apps, a release script run by hand asks which one.** It
  took the first, so it could send the wrong app.
- **"TODO DIA" is not a starter text.** The word in capitals in a
  Portuguese or Spanish text no longer stops a release.
- **Google Play gets the first 8 screenshots of each kind**, its limit.
- **The preflight skips a script the app does not have** (typecheck, lint
  or test) and says so. A language with no listing is a warning, no
  longer an error.
- **`bump-version.sh` fixes a build number with dots**, as `2.0.65`, in
  the Xcode project. It left the end of it there. The version of
  `package-lock.json` moves too.
- **`pre-release` checks the listings and the Expo versions first**,
  before it writes anything. `--dry` says what would stop it.
- **`bump-version.sh` takes an iOS build of its own**, third: `1.0.6 7 6`.
- **`check-store.mjs` asks for `apple.copyright`**: a push without it
  erases the one in App Store Connect. Keywords and review details that
  are not in the file are a warning: a push leaves those alone.

## 1.26.1

- **`umpordez push-stores`** sends the build to both stores in one
  command: `push-ios` first, then `push-android`. When one fails the
  other still goes, the end says which one was sent, and the command
  fails if either did. It takes no flag: for one store with its flags,
  use its own command.

## 1.26.0

- **`umpordez push-ios` and `umpordez push-android`** are the new names
  of `release-ios` and `release-android`. They send a build to App Store
  Connect and to the Play testing track; releasing it is still your
  click. The scripts of the project keep their names.

## 1.25.0

- **`umpordez pre-release`.** A version ready for the stores, all but
  the binary: the number, the changelog, the release notes of both
  stores in every language, the preflight, the commit and the App Store
  texts. The notes come from `[Unreleased]`, written by the `claude`
  command when you have it, and you read them before anything goes. A
  version that was cut and never got to the App Store is taken up, not
  skipped, and one that is open in App Store Connect is updated. On
  Google Play the version starts as a draft on the testing track, with
  its notes, before there is a build.
- **The Apple team and provider are chosen once.** `appleAccount` in the
  `package.json` of the app, with `teamId` and `providerId`: eas stops
  asking on each login.
- **`umpordez release-ios`.** The iOS archive from the terminal, with the
  version checked before and after, sent to App Store Connect without
  opening Xcode. `umpordez archive` stops before sending and opens it in
  the Organizer.
- **`umpordez store-listing`.** Texts and images of the store pages, to
  both stores or one (`--ios`, `--android`). It shows what goes and
  asks. `--check` prints what Google Play has now.
- **`umpordez release-android`** is a command too, from any folder.
- **A wrong flag never sends.** `play-listing.mjs` took one it did not
  know as "send the listing". Now it stops.
- `build-android.sh --install` without `--apk` fails before the build,
  not after it, and `release-android.sh --path ""` no longer builds.

## 1.24.0

- **The builds repository is saved in the project.** `umpordez builds
  <git url>` keeps its address in `.umpordez/manifest.json`, next to the
  domain, the ports and the user. Then `umpordez build` needs no path,
  `umpordez builds` alone brings the builds to another computer, and
  `setup.sh` knows what to clone. An address with a password or token in
  it is never saved. `umpordez set builds-dir` is for a folder other than
  `../builds`.
- **The nginx site is a link to the clone.** `git pull` and `deploy.sh`
  bring a new one: it is tested, then nginx reloads. When it does not
  pass, the last one that did takes its place, so no other site of the
  server is stuck (`scripts/nginx.sh`).
- **`scripts/cert.sh`, for the certificate.** It asks for it, and
  `--check` looks at the one nginx really serves for each host, when it
  ends and what renews it. `deploy.sh` ends with that, because Let's
  Encrypt sends no email anymore and its certificates get shorter: 64
  days in February 2027, 45 in 2028. `--renew-test` rehearses a renewal.
- **A new project on a server that has others.** The clone goes to
  `/apps/<slug>/app`, next to `builds/` and `log/`. `setup.sh` stops
  before any change when another unit has one of its ports, and prints
  the `umpordez set` with a free one. The services run as who runs it,
  not as `ubuntu` just because that user exists.
- **Ubuntu and AWS.** `setup.sh` installs git, nginx and certbot when
  they are missing. On EC2 it says when a host points at another address,
  and names the security group when certbot fails.

In an existing project: `umpordez update`, `umpordez builds` (it saves the
address), commit and push. On the server, `git pull` and
`./scripts/setup.sh` once: it replaces the units and the nginx site by the
ones of the kit, and keeps the old ones in `backup/`.

## 1.23.0

- **The MCP server is always in `server/`.** Without the APIs a project
  used to get a package of its own, `mcp/`, with its own log, redaction,
  errors and lint. It is `server/` now, with `core/` and `apps/mcp/` and
  no database: the same log, redaction and request line as every other
  app. It still speaks stdio and HTTP and can be published.
  `umpordez update` moves the files, those you edited and the `.env`
  included; a tool of yours moves by hand to `server/apps/mcp/tools/`.
  Then, in `server/`: `npm install`, `npm run build` and `npm link`. An
  AI app that runs the file by its path needs the new one. In
  production: `umpordez build`, then `setup.sh` (it takes the token
  along) and `deploy.sh`.
- **A local web app has the same shape.** Its server is `server/core/`
  and `server/apps/`, with `api`, `shared` and, when the project has
  them, `mcp` and `worker`, and lint keeps the borders. The log, the
  redaction, the request line and the version are the files of the other
  servers. It is still one package and the commands are the same. Each
  line of its log now has the level in it, and keys and tokens are
  hidden. `umpordez update` moves the files; a route or a model of yours
  moves by hand, and `npm run typecheck` lists the imports to change in
  what you wrote or edited.
- `<PREFIX>_MCP_LOG_LEVEL` is gone: `DEBUG=1` shows more, as in the rest
  of the server.
- The log of the server also hides API, access and private keys.

## 1.22.0

- **With a server, the MCP server is an app of it.** `--mcp` and
  `umpordez add mcp` now give `server/apps/mcp/`, next to `apps/api` and
  `apps/site-api`: the same build, `.env`, log, errors and models. A tool
  is a file in `tools/` and gets the same `Context` a route has. Three
  come as examples: `list_accounts`, `list_members` and
  `rename_account`. Without a server the project still gets the `mcp/`
  package, as it was, and a local web app keeps its own piece.
- **A token for each person, in place of one for everybody.** A tool
  runs as the person who made the token, in the accounts and with the
  role they have. A token is kept hashed, shows once, expires in 30, 90
  or 365 days, only reads unless asked otherwise, and ends when the
  password changes. It is made in the profile page of the admin, through
  `/api/user/mcp-tokens`, or with
  `npm run console -- --task=mcp-token --email=...`.
- **Light, dark and system in every app, and the language of the
  browser.** The site had no dark theme, its app landing no light one,
  and neither followed the browser's language. The admin's login had no
  theme control. A new project starts on the theme of the system. In the
  mobile app a forced theme reaches the keyboard and the dialogs too,
  and the names of the skins are translated.
- **Colors that can be read.** The project's color and the red of errors
  change their lightness until they pass 4.5:1 in both themes of the
  admin.
- **`umpordez brand` asks.** With no flags, on a terminal, it asks what
  to change: the style, the mark, the color or a logo of your own.
  `--logo <file>` checks and saves an SVG or PNG and keeps the one that
  was there, `--logo none` goes back to the drawn one, and `--color`
  changes the icon and the theme together. An unknown flag is refused.
- **English in all that is not a translation**: the sample catalog, the
  examples, and three errors of the purchases that came out in
  Portuguese in any language.
- Fixed: the admin in production called `api.app.<domain>`, a host that
  does not exist; it calls `api.<domain>`. A `local` app that grew a
  server did not typecheck.
- In production the APIs listen on `127.0.0.1` only, behind nginx
  (`LISTEN_HOST` in the units). A body with a charset or an encoding the
  server does not know is a 400, no longer a 500.
- After `umpordez update`:
  - In a project with a server and `mcp/`, the files you did not edit
    leave. Move your own tools to `server/apps/mcp/tools/`, run
    `npm install` and `npm run migrate:latest` in `server/`, and make a
    token for each person. The shared token, OAuth, stdio and the
    `<project>-mcp` command are gone there: an app that only takes OAuth
    gets in with `npm run mcp:tunnel`. On the server, run
    `scripts/setup.sh` before `scripts/deploy.sh`.
  - The site and the emails use `contact@` and `support@`, no longer
    `contato@` and `suporte@`: have the mailboxes, or keep your texts.
  - An app landing whose theme is `light` turns light: it was always
    dark. `umpordez set theme dark` keeps it.

## 1.21.0

- **The plain command starts what the project has, in plain sight.** In
  a local web app with a worker, it starts the site and the worker side
  by side, shows what both do in the same terminal and stops both on
  Ctrl+C. The site used to start the worker hidden, with its log in a
  file. With no worker there is one app, and it runs as it always did.
- `<project> site` runs only the site, as `<project> worker` runs only
  the worker. The systemd service of the site uses it now: copy it
  again, or the old one starts a worker of its own when yours is off.
- The worker logs each run and its result.
- A piece of yours in `server/extras.ts` that had `start` has `blocked`
  now: see `Extra` in `server/extra.ts`.

## 1.20.0

- **One line per request, in every HTTP interface.** A local web app and
  its worker, the site, the MCP server over HTTP and the tunnel now log
  each request with its status and time, also the ones refused by `Host`
  and the ones the client gave up on (`closed`). MCP and the tunnel log
  the path and never the query; over the tunnel of OpenAI, the method
  and the name of the tool, never its arguments.
- Health checks and the files of a page only show when they fail, or
  with `DEBUG=1`. In the `mcp/` package the lines follow
  `..._MCP_LOG_LEVEL`, and `debug` shows the health checks.
- The server already had its log. Now it also has the preflights that
  CORS answers and the requests the client gave up on.
- A local web app no longer writes in the terminal a piece of a body
  that is not JSON.
- After `umpordez update`: `makeApp()` of a local web app takes the name
  that shows in the log, `makeApp('api')`.

## 1.19.0

- **`tunnel`, for ChatGPT and claude.ai in the browser.** A local web
  app with `--mcp` (`<project> tunnel`) and the `mcp/` package
  (`<project>-mcp tunnel`) have a new command that lets them in, with
  nothing to install and no port to open. It asks which way the first
  time and keeps it: `--via openai` is OpenAI's Secure MCP Tunnel, with
  no public address; `--via you@server --url https://...` is `ssh` to a
  server of yours; `--via pinggy` and `--via localhost.run` are for
  trying; `--url` alone is for a tunnel you opened yourself.
- **A login on every public address.** The tunnel has its own OAuth 2.1
  (PKCE, dynamic registration, keys that change on each renewal and are
  kept hashed), and an app only gets in with the code that shows in the
  terminal, good for once. It gets the tools with no `changes: true`,
  unless the person checks the box. `--forget` disconnects every app.
- **`--read-only`**, with `tunnel` and with `mcp`: only the tools that
  change nothing.
- A database the app never ran with, or behind on its migrations, is
  refused by `tunnel` when it starts, not at the first call.
- HTTP with a token set now answers 401 to any request to `/mcp`
  without one, also to a `GET`, which used to get 405.
- After `umpordez update`: a tool of yours that writes and does not say
  `changes: true` would be given to an app that may only read. Look at
  them before the first `tunnel`.

## 1.18.0

- **`umpordez run ios`**: builds the app in Release, installs and opens
  it on your iPhone, and gives the terminal back. `run-ios.sh` used to
  stay waiting for logs that a Release build never sends. With one
  iPhone it no longer asks which; an iPhone over Wi-Fi is found too.
  `--debug` is the Debug build with Metro, on the iPhone.
- **`umpordez run <script>`** runs any script of the project's
  `scripts/`, from any folder in it, and passes the flags on. With no
  name it lists them. After `umpordez update`, existing projects have
  the new `run-ios.sh`.

## 1.17.1

- The banner and the end of `create` show `umpordez.com`, no longer the
  YouTube link.

## 1.17.0

- **MCP on version 2 of the official SDK.** `@modelcontextprotocol/sdk`
  left; `server`, `node` and `client` of `@modelcontextprotocol` came,
  in `mcp/` and in a local web app with `--mcp`. The same command and
  the same address now answer AI apps of the 2026-07-28 version of the
  protocol and the ones before it, and the tests connect as both. The
  token, OAuth, the `Host` and `Origin` checks and the body limit did
  not change. An app of the older versions gets its answer over HTTP as
  `text/event-stream`, which it already had to accept. After
  `umpordez update`, run `npm install`. A tool of your own reads
  the same; code that imports the old SDK has to change.
- **No em dash, no en dash.** They left every text of the CLI and of
  the template: messages, labels, script help, the docs. A new project
  refuses them in lint (`local/no-dashes`, next to
  `local/no-comments` in each `eslint.config`), and its `AGENTS.md`
  says so. The empty value in the app's profile and in the worker page
  is a plain `-`.
- **Shorter docs.** This README and the project's `README.md`,
  `AGENTS.md`, `STORE.md` and `ROADMAP.md` lost what repeated and the
  bold at the start of every bullet. A project's docs no longer say
  it was generated by `umpordez`: the "Template updates" section and
  the "Make it yours" table of the full `README.md` are gone.
- **A brand, not a letter on a color.** A new project comes with its
  icons, logo and site images drawn in one of four styles (`monogram`,
  `tile`, `wordmark`, `serif`), from the initials of the name or one of
  thirteen glyphs (`--brand`, `--mark` at create; `umpordez set brand`,
  `set mark`). The mobile set is the iOS and store icons with no alpha,
  the Android adaptive icon in three layers (the foreground inside the
  safe zone, a background, the monochrome one for themed icons), a
  notification icon, the splash and a Play feature graphic. The site
  gets `favicon.svg` and `.ico`, `img/logo.svg` in its header,
  `og.png`, the touch icon and `site.webmanifest` with its icons; the
  admin webapp its mark in the header and the tab. Letters are
  outlines that ship with the CLI (Outfit and Fraunces, OFL), so the
  result is the same on every machine and no SVG needs a font.
- **`umpordez brand`** draws them again (`scripts/brand.sh` in a
  project, in place of `generate-icons.sh`): `--style`, `--mark`,
  `--all`. With your logo in `brand/logo.svg` or `.png`, every file is
  made from it.
- **A replaced icon stays replaced.** The manifest lists what was
  drawn (`brand`), and only those files are drawn again. `update` used
  to record a hand-made icon as generated, so the next `set color`
  would have drawn over it. A project from before keeps every icon it
  has; with a hand-made Android foreground, the background that was
  missing is the flat color and the monochrome is cut from it.
  `umpordez brand --all` gives an older project the new look.
- The site's `views/icon.ejs` and its two routes left: the favicon is
  a file. `umpordez icons` takes `--style` and `--mark`, and an SVG in
  `--from`.
- **`template/README.md` and the other template docs read right on
  GitHub.** A condition between two rows used to cut a table in two.
  A line takes its condition at the end
  (`| row <!-- if site --> |`), and blocks hold whole paragraphs,
  tables or code. A project with no description no longer gets three
  blank lines under its title.
- The generated README says each thing once (release steps are 1 to
  7) and has a short Icon and logo section. `tests/docs.test.mjs`
  renders 159 combinations of pieces and checks every doc: tables,
  headings, steps, sentences.
- **Site: starter texts that promise nothing.** Out went LGPD, daily
  backup, AWS, "no ads" and the free price nobody checked, along with
  the trust strip, the hero badges and the "what it is not" block.
  Each text only you can write starts with `TODO:` and says what goes
  there, in pt-BR, en and es, and the site logs the ones still left
  when it starts. The footer no longer says "all rights reserved".
- Tests: no generated file carries a credit, a trademark notice or
  "all rights reserved", and every language marks the same starter
  texts.

## 1.16.0

A security and typing audit of the template. After `umpordez update`,
run the new migrations (`npm run migrate:latest` in `server/`).

- **Accounts cannot be taken over through an email.** Signup with an
  email in use is a 409 (it used to attach a new account to that user
  and say so). Signup sends a link that proves the email
  (`users.utc_email_verified_on`, `POST /api/verify-email/:token`, a
  `/verify/:token` page in the admin webapp). Adding a member no
  longer takes a password: an email without a user gets an invite
  link to choose one. A new email in the profile needs the current
  password and a new proof. A social login that finds an unproved
  user with its email clears that password and ends its sessions.
  Passwords are 8 to 72 characters, bcrypt cost 12.
- **Sessions.** The access token lasts an hour, is verified as HS256
  only and its payload parsed. A refresh token is consumed in one
  `DELETE … RETURNING`, so two requests with the same one cannot both
  pass. A browser gets the session as two httpOnly cookies and no
  token in JSON, and the admin webapp refreshes it on a 401; logout
  deletes the refresh token. Login takes the same time for an unknown
  email, forgot-password does not wait for the mail server, and the
  sample `smtp.example.com` no longer counts as configured. The last
  owner of an account cannot be demoted.

- **Content and files.** `POST /api/content/sign` signed a URL for
  any key of the bucket, with no login, behind an HMAC whose secret
  shipped inside the app. It now needs a login and a path under
  `content/`; `CONTENT_SECRET` and the app's `signing.ts` are gone.
  Uploads moved to `/api/account/:accountId/files/…`: keys are
  `uploads/<accountId>/…` and only members read them, the extension
  and content type come from the allowed type, never from the name
  sent, downloads are attachments with a clean file name. A backup
  over 20 MB is refused and deleted, 20 uploads an hour per user. The
  S3 client is created on the first use: empty `AWS_*` keys answer
  503 `filesNotConfigured` instead of stopping the boot, and
  `S3_BUCKET` has no default. The app's backup import refuses a
  column name that is not an identifier.

- **No secret in a committed file.** `.umpordez/manifest.json` no
  longer stores `jwtTokenSecret`, `contentSecret`, `dbPassword`,
  `adminPassword` or the absolute `outputDir`; an older manifest
  loses them on the next `update`, `add` or `set`.
  `server/.env.sample` has `JWT_TOKEN_SECRET=change-me`, which
  production refuses, and `./install.sh` writes a random one in
  `server/.env` (mode 600). The default admin password `admin123` is
  gone, and so are `--admin-password` and `--db-password`:
  `./seed.sh` makes a random password and prints it once, or takes
  `ADMIN_PASSWORD` from the environment, never from the command line.
  In production the server exits when the seed admin has a known
  default password, and refuses `DB_PASSWORD=postgres`.

- **Borders of the API.** JSON bodies stop at 100 kB (it was 10 MB,
  before any login); `health/sync` takes 1 MB after the login, and
  nginx allows 12 MB on the API and 1 MB on the public one (50 MB
  before). `express.urlencoded` is gone, and a write that carries an
  `Origin` outside the allowed ones is a 403, whatever its cookies.
  Every query and route parameter goes through zod (`pageQuery`,
  `uuidParam`, `tokenParam` in `apps/shared/schemas.ts`): a repeated
  `?search=` or an id that is not a UUID is a 400 where it was a 500.
  Names and emails stop at 255 characters. `GET /site/info`, which
  listed the names and ids of the tenants, left the starter.

- **Social logins.** Google sign-in for the app returned the tokens
  in a `myapp://auth?token=…` URL and trusted a state anyone could
  write. The app now sends a PKCE challenge, the state is signed, the
  callback returns a code that lives 60 seconds and works once, and
  `POST /api/auth/google/exchange` trades it for the tokens with the
  verifier. Apple sign-in needs a nonce from `POST
  /api/auth/apple/nonce` (one use) and a verified email. The keys of
  Google and Apple are read with a 5 second timeout, a status check
  and zod, read again once for an unknown `kid`, and an error is never
  cached. The app keeps its tokens in `expo-secure-store` (they are
  moved from AsyncStorage on the first run) and Android backups are
  off for the full app.

- **Deploy kit.** The units run with `ProtectSystem=strict` (only
  `log/` is writable), `ProtectHome=read-only`, no capability, no
  device, three address families and `UMask=0077`; `setup.sh` creates
  the log files as the service user with mode 640 and writes `.env`
  under `umask 077`. `setup.sh` and `deploy.sh` run with
  `set -euo pipefail`. nginx answers 404 to dotfiles (not
  `/.well-known/`), limits the login routes per address, keeps reset
  and verify links out of the access log and no longer holds API
  connections open for a websocket that is not there. The site and
  the admin webapp send a `Content-Security-Policy`; their inline
  scripts moved to files (`public/js/menus.js`, `public/theme.js`).
  The site lost two body parsers nothing used and has an error
  handler. Run `./scripts/setup.sh` again on the server after
  `umpordez update`.

- **Local web and the CLI.** A local-web app refuses a write (any
  request that is not a GET) that comes with the `Origin` of another
  site, so a page open in the browser cannot call `/run` or `/quit`
  of the worker. `umpordez build` calls git with an argument list,
  never through a shell, so a remote or a branch name is never read
  as a command; it commits only when something is staged, and uses
  `npm ci` when there is a lockfile instead of trying it and falling
  back in silence. The lint rule that keeps packages apart also
  refuses an absolute path and a `file:` address.

- **Stricter TypeScript and lint, in every package.** Each
  `tsconfig.json` turns on `noUncheckedIndexedAccess`,
  `exactOptionalPropertyTypes`, `noImplicitReturns`,
  `noImplicitOverride`, `noFallthroughCasesInSwitch`, `noUnusedLocals`
  and `noUnusedParameters`; lint reads types and refuses a promise
  nobody waits for, a promise where `void` is expected, `!`, `==`, an
  empty block, an import of a type without `import type` and a
  `switch` that forgets a case. The template was fixed to pass, with
  no `!` and no cast: about a hundred places. The app's `fetchApi`
  takes a zod schema and parses every answer; the stored user, the
  token claims and a downloaded backup are parsed too, as is the
  admin's user. After `umpordez update`, your own code will get the
  same findings: `npm run lint` and `npx tsc --noEmit` list them.
  The MCP package follows the same flags and rules, and its unit
  and nginx block the same hardening as the others.
- **MCP server, as a kind of project**: `--preset mcp`, `--mcp` next
  to any preset, `umpordez add mcp`: the project gets `mcp/`, a
  package on the official SDK (`@modelcontextprotocol/sdk`) with a
  folder per tool, a registry, a resource and a prompt, over stdio and
  Streamable HTTP. HTTP is closed until configured, with two ways in:
  a bearer token, or OAuth as a resource server (JWT access tokens
  checked against the issuer's JWKS, protected-resource metadata, the
  401 that points at it). Ready for `npm publish`, and hosted by the
  deploy kit: `mcp.<domain>` in nginx, a hardened systemd unit, a
  token written by `setup.sh`; `umpordez build` and `deploy.sh` know
  it, and `umpordez set prod-mcp-port` moves it.
- **MCP of a local web app runs on the SDK too**: the protocol
  written by hand is gone: `server/mcp/runtime/` is the same three
  files the kind has, and the package gains the SDK as a dependency.
  Over HTTP it no longer hands out a session id, and each request
  needs `Accept: application/json, text/event-stream`, as the
  specification asks.

## 1.15.0

Two rules, for the CLI and for every project it makes: no comments in
code, and six markdown files at most.

- **No comments.** The template and the CLI have none left: what one
  said is now a name, or was already in the code. Every generated
  `eslint.config` (server, admin, site, mobile, local web app) has a
  `local/no-comments` rule that fails on any comment; directives a
  tool reads (`eslint-disable`, `@ts-expect-error`) pass.
- **Scripts print their help from code.** Twelve scripts printed their
  own header comment as `--help`. Each now has the text in a `usage`
  function (or a constant, in the two `.mjs`).
- **Six markdown files.** A project has `README.md` (the
  documentation, in one file: run it, each app, the API table that a
  test compares to the routes, scripts, production, releasing the
  app), `CHANGELOG.md`, `ROADMAP.md`, `AGENTS.md`, `CLAUDE.md` and,
  with the store kit, `STORE.md`. Gone: `docs/`, `code.md`, the
  `AGENTS.md`, `CLAUDE.md` and `README.md` of each package, the
  READMEs of `assets/` and `native/`. Code style and the five
  structure rules are in `AGENTS.md`, which opens with the two rules.
- **`CHANGELOG.md` is at the root**, also for the mobile app:
  `release-preflight.sh` reads it there.
- **`umpordez update` and the old docs.** `docs/store.md`,
  `docs/product.md` and the app's `CHANGELOG.md` move to `STORE.md`,
  `ROADMAP.md` and `CHANGELOG.md`, with what you wrote in them. Those
  three are the project's: created when missing, updated only while
  untouched, never overwritten or asked about after that, `--yes`
  included. Any other doc the template stopped shipping is removed
  when nobody edited it, with a line that says so; an edited one
  stays where it is, leaves the manifest and is listed at the end.
  Nothing a person wrote is deleted.
- **This repository** follows the same rules: the "What's new"
  sections of the README are this file now.

What did not change: the CLI itself has no lint, so `npm test` keeps
its files free of comments. An edited `README.md` or `AGENTS.md` is
asked about as before, or kept with `--yes`: take the new one to get
the merged documentation.

## 1.14.1

Brought back from putting sayk's site on a real server, where the
hand-written nginx, unit and scripts failed in three ways.

- **A deploy kit for every project that serves something**, not only
  the ones with a server: `misc/` (nginx, systemd, logrotate),
  `scripts/setup.sh`, `scripts/deploy.sh` and `docs/deploy.md`. An app
  with a landing page gets the site's part; `umpordez add site` and
  `add server` bring theirs.
- **nginx in two files**: `misc/nginx-http.conf` goes in first, the
  certificate is asked with `certbot certonly`, and only then
  `misc/nginx.conf`. Installed before its certificate, the old single
  file made `nginx -t` fail for every site of the server. Site files
  are named after the domain, upstreams after the project, there is
  no `www.` unless you add it, and no location of its own for
  `/robots.txt` or `/sitemap.xml`.
- **Units with no placeholder**: the user and the path of node are
  details (`--server-user`, `--node-path`, `umpordez set`), so a unit
  copied by hand no longer ends in `status=217/USER`.
- **Units carry the production values**: `NODE_ENV`, `PORT` and
  `SITE_URL`: a site with no `.env` no longer comes up on the
  development port. They also log to `/apps/<slug>/log/`, restart
  always and have memory limits for a small shared server.
- **`scripts/setup.sh`** can run again, checks DNS before asking for
  a certificate, adds a host to it when the project grows, keeps a
  copy of what it replaces and never leaves nginx unable to reload.
- **`scripts/deploy.sh`** pulls the builds, installs dependencies
  only when a lockfile changed, runs the compiled migrations,
  restarts and fetches every address, on the port and through nginx.
  `--build <n>` goes back to a build. It is what `umpordez build` now
  points at; `build-deps` stays for servers set up by hand.
- **`--builds-repo`** saves the git URL of the builds repository in
  the project, for `setup.sh` to clone.
- **`--prod-site-port`, `--prod-api-port`, `--prod-site-api-port`**
  give production its own ports, for a server shared with other
  projects (3000 and 4000 are everyone's). Empty, the default, means
  the development port. Development files do not change.
- **The manifest** no longer keeps the two generated secrets in a
  project with no server, where nothing uses them; `add server`
  mints them then.
- **Five structure rules** in `code.md`, for new code: one folder
  per feature, import borders kept by lint, code that says what it
  does, sides that never import each other, names that carry a
  file's constraints. Each package's `eslint.config` now has
  `no-restricted-imports`: nothing from another package, no screen
  or page imported by shared code, `core/` never from `apps/`, no
  `knex` in a route; in a local web app, `server/` and `web/` meet
  only in `shared/`; and no `../../` where there is an alias, which
  is everywhere but the `server/` of a local web app (node runs what
  `tsc` compiles there). The starter passes them all: its mobile
  screens now import with `@/`. A feature's files are covered at any
  depth, and `npm test` here applies each generated config to planted
  imports. What did not change: the starter is still split by kind
  (`pages/<area>/`, `services/`, one text file per language), so "one
  folder per feature" is where new code goes, not what you get.
- **Commits**: `AGENTS.md` says how: a short lowercase first line,
  a blank line, a body that tells what was wrong, what changed and
  what was left out.

Run `umpordez update` in existing projects. A `misc/` file or a
script the project wrote by hand is kept (`--yes`) or asked about:
delete it before the update to take the new one. On a server set up
with the old `misc/nginx.conf`, `./scripts/setup.sh` renames the site
file after the domain and installs the rest.

## 1.14.0

Brought back from shipping sayk to the stores and from pitjob.

- **Store kit**: the listings are files of the app:
  `store.config.json` (with `apple.version` and the screenshots of
  each language) goes with `eas metadata:push`, and
  `scripts/play-listing.mjs` sends the Play listing through its API:
  texts, icon, phone and tablet screenshots, feature graphic,
  contact. `--dry` to look first, `--check` to read back what Play
  has, `--notes` for the release notes. No fastlane.
- **`scripts/release.sh`**: the preflight, then the next step for
  each store. Nothing is sent without a flag.
- **`bump-version.sh` no longer bumps the Pods project** instead of
  the app's, and keeps the App Store version of `store.config.json`
  in step. The preflight checks both, the screenshots on disk, the
  Play key and the notes of the build.
- **Release docs in the real order**: bump, `pod install`, archive
  from the workspace, metadata from the app folder, what only the
  consoles do, with a column for your answers.
- **MCP for local tools**: `--mcp` or `umpordez add mcp`: the
  project gets `<name> mcp` (stdio, or `--http` on 127.0.0.1), a
  tool contract with examples, a page that shows what to paste in
  your AI app, tests. No dependency. Lives with or without the
  worker.
- **`umpordez builds <builds> [git url]`** starts the builds
  repository: git, the remote, a first commit. `umpordez build`
  starts it too, pushes branch and tag in one go and checks the
  remote, says when dependencies changed, records the commit it was
  built from and refuses a build that would delete `node_modules`.
- **`.gitignore`**: keys, signing files, built apps and local data
  stay out of every project; `node_modules` as a link too.

Run `umpordez update` in existing projects. A `store.config.json` or
a script the project already wrote is kept: delete it first to take
the new one.

