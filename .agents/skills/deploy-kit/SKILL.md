---
name: deploy-kit
description: The rules of nginx, systemd, certificates and deploys in the template. Use before changing template/misc, setup.sh, nginx.sh, cert.sh, deploy.sh, a host, a port or a unit.
---

# Change the deploy kit

`template/misc/` (nginx before and after the certificate, systemd units,
logrotate), and in `template/scripts/deploy/`: `setup.sh`, `nginx.sh`
(links the site, keeps the last one that passed), `cert.sh` (the
certificate: asks for it, checks what nginx serves) and `deploy.sh`, and
"Production" in `template/README.md`; the `deploy-kit` layer ships what
each piece needs to every project with something to serve
(`hasDeploy()`). `.conf`, `.service`, `.sh` and `.sample` files take
the same blocks as the docs, written `#: if site !server` and
`#: end`. Hosts
and units come from one list each (`hostsFor()`, `unitsFor()` in
`core/components.mjs`): nginx, certbot and the checks of
`deploy.sh` must name the same ones. `deploy.sh --only <piece>` is
the deploy of one piece (`api`, `site`, `admin`, `mcp`), the half on
the server of `umpordez release <piece>`: a piece is its units and its
hosts, and the migrations run only for `api`; it refuses `--build`.
`deploy.sh` never runs npm: `umpordez build` installs the production
dependencies (`core/builds/dependencies.mjs`) and commits them, so the
tag of a build is all of it, and going back needs no install.
Three rules hold, and
`tests/deploy.test.mjs` keeps them: `misc/nginx.conf` never goes in
before its certificate, and `nginx.sh` leaves `nginx -t` passing
whatever fails; a unit has no placeholder (user and node are the
`serverUser` and `nodePath` details) and `setup.sh` only writes the
server's own over them; the unit carries `NODE_ENV`, the port and the
public address, never a secret. The tests run the scripts on a fake
server (a folder for `/`, small scripts for sudo, nginx, certbot,
systemctl, curl): a new step needs its fake there.
