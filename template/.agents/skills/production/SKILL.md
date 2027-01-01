---
name: production
description: The rules of nginx, systemd, certificates and deploys. Use before changing misc/ or the setup, nginx, cert and deploy scripts, when adding a port, a host, a process or a production variable, and when a deploy or the server fails.
---

# Work on production

Open only the part you need of the README:
[Production](../../../README.md#production) for hosts and folders,
[The first deploy](../../../README.md#the-first-deploy),
[Every deploy after](../../../README.md#every-deploy-after),
[Go back to a build](../../../README.md#go-back-to-a-build) and
[When it does not come up](../../../README.md#when-it-does-not-come-up).

## Three rules

1. The certificate comes before the file that names it:
   `misc/nginx-http.conf` first, `misc/nginx.conf` after.
2. A unit in `misc/systemd/` is valid as it is. No placeholder in it.
3. What production sets (`NODE_ENV`, the port, the public address) goes
   in the unit. A secret goes in `.env` on the server, never in git.

## What moves together

A port, a host or a process is written in several files. Change all in
the same commit:

- the unit in `misc/systemd/` and the `upstream` or `server_name` in
  `misc/nginx.conf`;
- the names in `misc/nginx-http.conf` and in `scripts/deploy/cert.sh`;
- the checks of `scripts/deploy/deploy.sh`;
- `.env.sample` and the tables of Production in the README.

`umpordez set` changes the ones it knows in every file: run it with no
argument to see the list, before editing by hand.

A step you add to a script can run again after stopping at any line: it
looks at what is there and does only what is missing. A file that
something reads is written beside it and then renamed.

## On the server

- The server compiles and installs nothing: the build carries its
  `node_modules`. It pulls and restarts. Never run `npm` there, and never edit a file there.
- A listening address is `127.0.0.1`. Only nginx is reached from
  outside.
- Reading is free: `systemctl status`, the files in `log/`, `nginx -t`.
  Deploying, restarting and anything on the production database is the
  owner's to run or to ask for, one by one.
- To get people working again, go back to the last build first and look
  for the cause after.
