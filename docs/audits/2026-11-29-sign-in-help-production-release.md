# Production release, 2026-11-29 (sign-in help, site only)

- **Owner decision** — The owner typed “Yes, release it” in the coordinator’s chat. The coordinator first read it at
  20:21 UTC on 29 November 2026.
- **What changed for people** — The new page at `https://askrigor.com/sign-in-help` helps people restart sign-in and
  gives Gemini users the correct connector address, `https://mcp.askrigor.com/mcp/gemini`. The Gemini section of the
  Add page links to it. Caddy excludes the help route, including the error query, from access logs, sets `no-store`
  and `no-referrer`, and applies a strict Content Security Policy. The release was limited to the public site and
  its Caddy block. No server code changed.
- **Merge** — PR #565 merged at 20:40:20 UTC as `b5695c3f55d7cd25b181300e5c6a49b4d32f9729`.
- **Release attempts** — The first three attempts stopped before changing the live site or its active configuration.
  1. The quiet-window step read an unset variable.
  2. The container’s `wget` resolved `localhost` to IPv6 when reading Caddy’s admin endpoint. Caddy listened only on
     `127.0.0.1`.
  3. The kit tried to copy a test configuration into the Caddy container, whose root filesystem was read-only.

  Before the successful run, the kit also fixed its automatic rollback. The exit trap had read a local variable after
  its function returned, so it could not have rolled back a mid-release failure. The local rehearsal skipped the
  host-only branches. Future kits should exercise those branches on the host in read-only mode before the release.
- **Site** — Released at 22:34:12 UTC with `SITE_RELEASED`. All acceptance checks passed. The browser put the Gemini
  address first for a Gemini error, cleared the query from the URL, and made zero off-origin requests. The Add link
  worked, Caddy’s log exclusion was active, and the synthetic error marker was absent from the access logs. Public
  page, Atlas, and backend health checks also passed. Use `/sign-in-help` and `/add` without a trailing slash.
- **Rollback** — In the release kit, run
  `./run-site.sh b5695c3f55d7cd25b181300e5c6a49b4d32f9729 --rollback` to restore the 442b site files and Caddy block.
- **Still to do** — The owner needs to set Auth0’s **Default Error Page** to **Custom** and enter
  `https://askrigor.com/sign-in-help`.
