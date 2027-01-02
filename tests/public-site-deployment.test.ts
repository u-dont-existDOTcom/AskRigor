import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { chmod, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";

const root = resolve(fileURLToPath(new URL("../", import.meta.url)));
const archiveScript = resolve(root, "scripts/create-public-site-archive.sh");
const installerScript = resolve(root, "ops/public-site/install-public-site.sh");
const bootstrapScript = resolve(root, "ops/public-site/bootstrap-apex-tls.sh");
const accountCompletion = "https://mcp.askrigor.com/infoaccess/oauth/link/account-complete";
const consentOrigin = "https://askrigor.com";

const bash = (script: string) => spawnSync("bash", ["-c", script], {
  cwd: root,
  encoding: "utf8"
});

/** The Caddyfile's `handle @atlas { ... }` block, through its matching closing brace. */
function atlasHandle(caddyfile: string): string {
  const start = caddyfile.indexOf("handle @atlas {");
  if (start < 0) throw new Error("no /atlas handle");
  let depth = 0;
  for (let at = start; at < caddyfile.length; at += 1) {
    if (caddyfile[at] === "{") depth += 1;
    if (caddyfile[at] === "}" && --depth === 0) return caddyfile.slice(start, at + 1);
  }
  throw new Error("unclosed /atlas handle");
}

let caddy: string;
let compose: string;
let installer: string;
let bootstrap: string;
let archiveCreator: string;

beforeAll(async () => {
  caddy = await readFile(resolve(root, "ops/public-site/Caddyfile.site"), "utf8");
  compose = await readFile(resolve(root, "ops/public-site/compose.site.yaml"), "utf8");
  installer = await readFile(resolve(root, "ops/public-site/install-public-site.sh"), "utf8");
  bootstrap = await readFile(bootstrapScript, "utf8");
  archiveCreator = await readFile(resolve(root, "scripts/create-public-site-archive.sh"), "utf8");
});

describe("public-site deployment packet", () => {
  it("serves only the apex site with the required hardening and route boundary", () => {
    expect(caddy).toContain("askrigor.com {");
    expect(caddy).toContain("root * /srv/askrigor-site");
    expect(caddy).toContain("Content-Security-Policy");
    expect(caddy).toContain("default-src 'none'");
    expect(caddy).toContain("style-src 'self'");
    expect(caddy).toContain("X-Frame-Options DENY");
    expect(caddy).toContain("X-Content-Type-Options nosniff");
    expect(caddy).toContain("Referrer-Policy strict-origin-when-cross-origin");
    expect(caddy).toContain('Strict-Transport-Security "max-age=31536000"');
    expect(caddy).toContain("Permissions-Policy");
    expect(caddy).toContain("-Server");
    expect(caddy).toContain("encode zstd gzip");
    expect(caddy).toContain("/privacy/index.html");
    expect(caddy).toContain("/terms/index.html");
    expect(caddy).toContain("/support/index.html");
    expect(caddy).toContain("/add/index.html");
    expect(caddy).toContain("/roadmap/index.html");
    expect(caddy).toContain("/compare/index.html");
    expect(caddy).toContain("/compare/free-chatgpt/index.html");
    expect(caddy).toContain("/how-to-research/index.html");
    expect(caddy).toContain("handle /test-it-yourself/ {\n\t\trewrite * /test-it-yourself/index.html\n\t\tfile_server");
    expect(caddy).toContain("redir /test-it-yourself /test-it-yourself/ permanent");
    expect(installer).toContain("site/test-it-yourself/index.html");
    expect(installer).toContain("https://askrigor.com/test-it-yourself/");
    expect(caddy).toContain("handle /how-well-it-works {\n\t\trewrite * /how-well-it-works/index.html\n\t\tfile_server");
    expect(caddy).toContain("redir /how-well-it-works/ /how-well-it-works permanent");
    expect(installer).toContain("site/how-well-it-works/index.html");
    expect(installer).toContain("https://askrigor.com/how-well-it-works");
    expect(caddy).toContain("path /assets/*");
    expect(caddy).toContain("respond 404");
    // The only reference to the MCP host is the fixed form destination, never a site or a proxy target.
    expect(caddy.match(/^\S.*\{$/gmu)).toEqual(["askrigor.com {"]);
    expect(caddy.replace(accountCompletion, "")).not.toContain("mcp.askrigor.com");
    expect(caddy).not.toContain("includeSubDomains");
    expect(caddy).not.toContain("preload");
  });

  it("permanently redirects the support aliases without matching other paths", () => {
    const aliases = caddy.match(/^\s*@support_aliases path ([^\n]+)$/mu)?.[1].split(/\s+/u);
    expect(aliases).toEqual([
      "/donate", "/donate/", "/donations", "/donations/",
      "/donation", "/donation/", "/sponsor", "/sponsor/"
    ]);
    // The explicit * matcher: Caddy 2.11.4 adapts "redir /support permanent" to a 302 to "permanent" that matches only
    // /support, so the aliases answered an empty 200; caddy validate passes it. No redir in the file has that shape.
    expect(caddy).toContain("\thandle @support_aliases {\n\t\tredir * /support permanent\n\t}");
    expect(caddy).not.toMatch(/^\s*redir \/\S*\s+(?:permanent|temporary|html|\d{3})\s*$/mu);
    expect(caddy.indexOf("handle @support_aliases {")).toBeLessThan(caddy.lastIndexOf("handle {"));
  });

  it("serves sign-in help without logging, caching or forwarding the error query", async () => {
    const html = await readFile(resolve(root, "site/sign-in-help/index.html"), "utf8");
    const script = /<script\b[^>]*>([\s\S]*?)<\/script\b[^>]*>/iu.exec(html)?.[1];
    if (!script) throw new Error("Missing sign-in help script");
    const digest = createHash("sha256").update(script).digest("base64");
    const route = caddy.match(/\thandle \/sign-in-help \{\n([\s\S]*?)\n\t\}/u)?.[1];
    expect(route).toContain(`script-src 'sha256-${digest}'`);
    expect(route).toContain("connect-src 'none'");
    expect(route).toContain("Referrer-Policy no-referrer");
    expect(route).toContain("Cache-Control no-store");
    expect(route).toContain("rewrite * /sign-in-help/index.html");
    expect(caddy).toMatch(/^\tlog_skip \/sign-in-help$/mu);
    expect(caddy).toContain("@standard_site_policy not path /atlas /atlas/* /sign-in-help");
    expect(caddy.match(/script-src /gu)).toHaveLength(1);
    expect(installer).toContain("site/sign-in-help/index.html");
    expect(installer).toContain("https://askrigor.com/sign-in-help");
  });

  it("proxies /atlas to the research server with the pages' own headers, before the final 404", () => {
    const atlas = atlasHandle(caddy);
    const rest = caddy.replace(atlas, "");
    // Exactly /atlas and the paths below it, never /atlasx.
    expect(caddy).toContain("\t@atlas path /atlas /atlas/*\n\thandle @atlas {");
    expect(caddy).not.toMatch(/\/atlas\*/u);
    // Decision 171, sections 4C to 4E (review 171, issue 2): straight to the research server's container, the upstream
    // the installer checks and puts in; the Host stays askrigor.com, and the reader's address comes from the connection.
    expect(atlas).toContain("reverse_proxy {$ASKRIGOR_ATLAS_UPSTREAM} {");
    expect(atlas).toContain("header_up X-AskRigor-Client-IP {remote_host}");
    expect(atlas).toContain("header_up CF-Connecting-IP {remote_host}");
    // The shared secret proves the forwarded address came through this block (review 171 follow-up, item 7).
    expect(atlas).toContain("header_up X-AskRigor-Proxy-Secret {$ASKRIGOR_ATLAS_PROXY_SECRET}");
    expect(atlas.replace(consentOrigin, "").replace(accountCompletion, "")).not.toMatch(/header_up Host|https:\/\//u);
    // The pages' policy, in place of the site's: forms post to this origin, and still no script.
    expect(atlas).toContain(`Content-Security-Policy "default-src 'none'; style-src 'self'; img-src 'self'; ` +
      `form-action 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'"`);
    for (const header of ["X-Content-Type-Options nosniff", "Referrer-Policy strict-origin-when-cross-origin",
      "X-Frame-Options DENY", 'Strict-Transport-Security "max-age=31536000"', "-Server"]) {
      expect(atlas).toContain(header);
    }
    // The pages' referrer policy is a default only (the review of #418, finding 2): the owner's private page sends
    // no-referrer, and the block, written when the response is, would otherwise replace it.
    expect(atlas).toContain("\t\t\t?Referrer-Policy strict-origin-when-cross-origin\n");
    expect(atlas).not.toMatch(/^\t+Referrer-Policy/mu);
    expect(atlas).not.toMatch(/script-src|unsafe-|form-action 'none'/u);
    // The site's headers skip /atlas, so its form-action 'none' never joins the pages' policy.
    expect(rest).toContain("@site not path /atlas /atlas/*");
    expect(rest).toContain("@standard_site_policy not path /atlas /atlas/* /sign-in-help");
    expect(rest.match(/^\theader\b.*$/gmu)).toEqual(["\theader @site {", "\theader @standard_site_policy {"]);
    expect(rest).toContain("form-action 'none'");
    // The /atlas handle comes after the site's own routes and before the final 404, which answers every other path.
    expect(caddy.indexOf("handle @atlas {")).toBeGreaterThan(caddy.indexOf("handle @assets {"));
    expect(caddy.indexOf("handle @atlas {")).toBeLessThan(caddy.lastIndexOf("handle {"));
    expect(caddy.slice(caddy.lastIndexOf("handle {"))).toMatch(/^handle \{\s+respond 404\s+\}\s+\}\s*$/u);
  });

  it("permits the exact InfoAccess return form only on successful same-origin consent POSTs", () => {
    const atlas = atlasHandle(caddy);
    // Raw URI equality excludes /start, query strings, encoded aliases and path suffixes.
    expect(atlas).toContain([
      "\t\t@accountCompletion {",
      "\t\t\tmethod POST",
      `\t\t\theader Origin ${consentOrigin}`,
      '\t\t\texpression `{http.request.orig_uri} == "/atlas/account/infoaccess"`',
      "\t\t}",
    ].join("\n"));
    // Both response handlers defer. The first wraps the second and replaces its policy only on 200.
    expect(atlas).toContain([
      "\t\troute {",
      "\t\t\theader @accountCompletion {",
      "\t\t\t\tmatch status 200",
      `\t\t\t\tContent-Security-Policy "default-src 'none'; form-action ${accountCompletion}; frame-ancestors 'none'; base-uri 'none'"`,
      "\t\t\t}",
      "\t\t\theader {",
      "\t\t\t\tdefer",
      `\t\t\t\tContent-Security-Policy "default-src 'none'; style-src 'self'; img-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'"`,
      "\t\t\t}",
      "\t\t}",
    ].join("\n"));
    expect(atlas.match(/Content-Security-Policy/gu)).toHaveLength(2);
  });

  it("puts in the Atlas upstream and proxy secret only after checking them", async () => {
    const temporary = await mkdtemp(join(tmpdir(), "askrigor-atlas-upstream-"));
    try {
      const production = join(temporary, "Caddyfile");
      await writeFile(production, "mcp.askrigor.com {\n\treverse_proxy research-mcp:3000 {\n\t\tflush_interval -1\n\t}\n}\n");
      const check = (upstream: string) => bash(`
        source "${installerScript}"
        validate_atlas_upstream '${upstream}' "${production}"
      `);
      expect(check("research-mcp:3000").status, check("research-mcp:3000").stderr).toBe(0);
      for (const [upstream, message] of [
        ["research-mcp:3001", "not an upstream the production Caddyfile proxies to"],
        ["mcp.askrigor.com:443", "not a public site"],
        ["https://research-mcp:3000", "must be host:port"],
        ["", "must be host:port"],
        ["research-mcp:70000", "port out of range"],
        ["research mcp:3000", "must be host:port"],
      ] as const) {
        const refused = check(upstream);
        expect(refused.status, upstream).not.toBe(0);
        expect(refused.stderr, upstream).toContain(message);
      }

      const secret = Buffer.from(new Uint8Array(32).fill(7)).toString("base64url");
      const secretCheck = (value: string) => bash(`
        source "${installerScript}"
        validate_atlas_proxy_secret '${value}'
      `);
      expect(secretCheck(secret).status).toBe(0);
      for (const value of ["", "short", `${secret}=`, `${secret.slice(0, 42)}+`]) {
        const refused = secretCheck(value);
        expect(refused.status, value).not.toBe(0);
        expect(refused.stderr, value).toContain("must be 32 random bytes in unpadded base64url");
        expect(refused.stderr, value).not.toContain(secret);
      }

      const combined = join(temporary, "combined");
      const rendered = bash(`
        source "${installerScript}"
        : >"${combined}"
        render_packet_caddyfile "${resolve(root, "ops/public-site/Caddyfile.site")}" research-mcp:3000 '${secret}' "${combined}"
      `);
      expect(rendered.status, rendered.stderr).toBe(0);
      expect(rendered.stdout + rendered.stderr).not.toContain(secret);
      const output = await readFile(combined, "utf8");
      expect(output).toContain("\t\treverse_proxy research-mcp:3000 {\n\t\t\theader_up X-AskRigor-Client-IP {remote_host}\n" +
        "\t\t\theader_up CF-Connecting-IP {remote_host}\n" +
        `\t\t\theader_up X-AskRigor-Proxy-Secret ${secret}\n`);
      expect(output).not.toContain("{$ASKRIGOR_");

      const bare = join(temporary, "bare");
      await writeFile(bare, "askrigor.com {\n\trespond 200\n}\n");
      const missing = bash(`
        source "${installerScript}"
        render_packet_caddyfile "${bare}" research-mcp:3000 '${secret}' "${combined}"
      `);
      expect(missing.status).not.toBe(0);
      expect(missing.stderr).toContain("lacks the Atlas upstream placeholder");
      const noSecret = join(temporary, "no-secret");
      await writeFile(noSecret, "askrigor.com {\n\treverse_proxy {$ASKRIGOR_ATLAS_UPSTREAM}\n}\n");
      const missingSecret = bash(`
        source "${installerScript}"
        render_packet_caddyfile "${noSecret}" research-mcp:3000 '${secret}' "${combined}"
      `);
      expect(missingSecret.status).not.toBe(0);
      expect(missingSecret.stderr).toContain("lacks the Atlas proxy secret placeholder");
    } finally {
      await rm(temporary, { recursive: true, force: true });
    }
    // The installer checks the upstream and the secret before it writes anything, and renders the packet before
    // validating it.
    expect(installer).toContain("atlas_upstream=${ASKRIGOR_ATLAS_UPSTREAM:-}");
    expect(installer).toContain("atlas_proxy_secret=${ASKRIGOR_ATLAS_PROXY_SECRET:-}");
    for (const check of ['validate_atlas_upstream "$atlas_upstream" "$production_caddyfile"',
      'validate_atlas_proxy_secret "$atlas_proxy_secret"']) {
      expect(installer.indexOf(check), check).toBeGreaterThan(-1);
      expect(installer.indexOf(check), check).toBeLessThan(installer.indexOf('ensure_secure_directory "$site_root"'));
    }
    expect(installer.indexOf('render_packet_caddyfile "$packet_caddyfile" "$atlas_upstream" "$atlas_proxy_secret"'))
      .toBeLessThan(installer.indexOf("validate --config /etc/caddy/Caddyfile"));
    expect(installer).not.toContain('cat -- "$packet_caddyfile"');
  });

  it("overlays only the two read-only Caddy mounts", () => {
    expect(compose).toContain("/opt/askrigor/site/current:/srv/askrigor-site:ro");
    expect(compose).toContain("/opt/askrigor/site/state/Caddyfile:/etc/caddy/Caddyfile:ro");
    expect(compose).not.toMatch(/research-mcp:/);
    expect(compose).not.toMatch(/^\s+(?:ports|networks|image|command|environment|env_file):/m);
    expect(compose).not.toMatch(/:\s*rw(?:\s|$)/m);
  });

  it("creates deterministic, narrowly scoped, fail-closed release archives", () => {
    expect(archiveCreator).toContain("set -Eeuo pipefail");
    expect(archiveCreator).toContain('[[ "$#" -eq 2 ]]');
    expect(archiveCreator).toContain('git rev-parse --verify "${commit}^{commit}"');
    expect(archiveCreator).toContain('git archive --format=tar "$commit" site ops/public-site');
    expect(archiveCreator).toContain("gzip -n");
    expect(archiveCreator).toContain("sha256sum");
    expect(archiveCreator).toContain("basename");
    expect(archiveCreator).toContain("git archive contains a symlink");
    expect(archiveCreator).toContain("archive member is outside the allowed roots");
    expect(archiveCreator).toContain("private-key-like archive member");
    expect(archiveCreator).toContain("npm run test:site");
    expect(archiveCreator).toContain("ops/public-site/bootstrap-apex-tls.sh");
  });

  it("defines a root-only, secret-free, Caddy-only apex TLS bootstrap", () => {
    expect(bootstrap).toContain("set -Eeuo pipefail");
    expect(bootstrap).toContain("<expected-apex-ipv4>");
    expect(bootstrap).toContain('[[ "$#" -eq 1 ]]');
    expect(bootstrap).toContain("must run as root");
    expect(bootstrap).toContain("base_compose=/opt/askrigor/compose.yaml");
    expect(bootstrap).toContain("https_release_link=/opt/askrigor/active-https");
    expect(bootstrap).toContain("https_compose=$resolved_https_compose");
    expect(bootstrap).toContain("production_caddyfile=$resolved_production_caddyfile");
    expect(bootstrap).toContain("askrigor.com {");
    expect(bootstrap).toContain('respond "" 204');
    expect(bootstrap).toContain("-Server");
    expect(bootstrap).toContain("compose_environment=(");
    expect(bootstrap).toContain("env -i");
    expect(bootstrap).toContain("--no-deps --force-recreate caddy");
    expect(bootstrap).not.toContain("--force-recreate research-mcp");
    expect(bootstrap).not.toContain("docker compose down");
  });

  it("packages the bootstrap utility as a required archive member", async () => {
    const temporary = await mkdtemp(join(tmpdir(), "askrigor-bootstrap-members-"));
    try {
      const members = join(temporary, "members");
      await writeFile(members, "ops/public-site/install-public-site.sh\n");
      const rejected = bash(`source "${archiveScript}"; validate_required_public_site_members "${members}"`);
      expect(rejected.status).not.toBe(0);
      expect(rejected.stderr).toContain("bootstrap-apex-tls.sh");

      await writeFile(members, [
        "ops/public-site/install-public-site.sh",
        "ops/public-site/bootstrap-apex-tls.sh",
        ""
      ].join("\n"));
      const accepted = bash(`source "${archiveScript}"; validate_required_public_site_members "${members}"`);
      expect(accepted.status, accepted.stderr).toBe(0);
    } finally {
      await rm(temporary, { recursive: true, force: true });
    }
  });

  it("enforces the validated live Caddy identity and public interpolation contract", () => {
    const accepted = bash(`
      source "${bootstrapScript}"
      docker() {
        case "$1" in
          ps) printf 'caddy-container-id\n' ;;
          inspect) printf '%s\n' \
            'ASKRIGOR_HOSTNAME=mcp.askrigor.com' \
            'ASKRIGOR_DIRECT_DNS_ONLY=true' ;;
        esac
      }
      discover_live_caddy_container /opt/askrigor/compose.yaml,/resolved/compose.https.yaml
      extract_public_caddy_environment "$live_caddy_container_id"
      [[ "$live_caddy_container_id" == caddy-container-id ]]
      [[ "$caddy_hostname" == mcp.askrigor.com ]]
      [[ "$caddy_direct_dns_only" == true ]]
    `);
    expect(accepted.status, accepted.stderr).toBe(0);

    const duplicate = bash(`
      source "${bootstrapScript}"
      docker() { printf '%s\n' \
        'ASKRIGOR_HOSTNAME=mcp.askrigor.com' \
        'ASKRIGOR_HOSTNAME=other.example' \
        'ASKRIGOR_DIRECT_DNS_ONLY=true'; }
      extract_public_caddy_environment caddy-container-id
    `);
    expect(duplicate.status).not.toBe(0);
    expect(duplicate.stderr).toContain("duplicate public Caddy variable");

    const malformed = bash(`
      source "${bootstrapScript}"
      docker() { printf '%s\n' \
        'ASKRIGOR_HOSTNAME=mcp.askrigor.com' \
        'ASKRIGOR_DIRECT_DNS_ONLY=true;unsafe'; }
      extract_public_caddy_environment caddy-container-id
    `);
    expect(malformed.status).not.toBe(0);
    expect(malformed.stderr).toContain("malformed ASKRIGOR_DIRECT_DNS_ONLY");
  });

  it("accepts only the authorized deployed Caddy image reference", () => {
    const authorized = "caddy:2.11.4-alpine@sha256:5f5c8640aae01df9654968d946d8f1a56c497f1dd5c5cda4cf95ab7c14d58648";
    const verify = (image: string) => bash(`
      source "${bootstrapScript}"
      assert_pinned_caddy_image_reference ${JSON.stringify(image)}
    `);

    const accepted = verify(authorized);
    expect(accepted.status, accepted.stderr).toBe(0);

    for (const rejectedImage of [
      "caddy:2.11.4-alpine",
      "caddy:2.11.4@sha256:5f5c8640aae01df9654968d946d8f1a56c497f1dd5c5cda4cf95ab7c14d58648",
      "caddy:2.11.3-alpine@sha256:5f5c8640aae01df9654968d946d8f1a56c497f1dd5c5cda4cf95ab7c14d58648",
      `caddy:2.11.4-alpine@sha256:${"a".repeat(64)}`
    ]) {
      const rejected = verify(rejectedImage);
      expect(rejected.status, rejectedImage).not.toBe(0);
      expect(rejected.stderr).toContain("authorized pinned");
    }
  });

  it("selects only the exact Caddy image from a complete Compose render before execution", async () => {
    const temporary = await mkdtemp(join(tmpdir(), "askrigor-caddy-image-"));
    try {
      const commandLog = join(temporary, "compose.log");
      const pinned = "caddy:2.11.4-alpine@sha256:5f5c8640aae01df9654968d946d8f1a56c497f1dd5c5cda4cf95ab7c14d58648";
      const exactModel = {
        name: "askrigor",
        services: {
          "research-mcp": { image: "askrigor-research:0.1.0" },
          caddy: { image: pinned }
        }
      };
      const verify = (render: unknown, operation: "validate" | "recreate") => {
        const renderJson = JSON.stringify(render);
        return bash(`
        source "${bootstrapScript}"
        base_compose=/opt/askrigor/compose.yaml
        https_compose=/opt/askrigor/releases/https/release/compose.https.yaml
        pinned_caddy_image=${JSON.stringify(pinned)}
        caddy_hostname=mcp.askrigor.com
        caddy_direct_dns_only=true
        bootstrap_caddyfile=/bootstrap/Caddyfile
        run_compose_command() {
          printf 'CALL %s\\n' "$*" >>"${commandLog}"
          if [[ "$*" == *" config "*"--images"* ]]; then
            printf '%s\\n' 'askrigor-research:0.1.0' ${JSON.stringify(pinned)}
          elif [[ "$*" == *" config "*"--format json"* ]]; then
            printf '%s\\n' ${JSON.stringify(renderJson)}
          else
            printf 'EXECUTE %s\\n' "$*" >>"${commandLog}"
          fi
        }
        ${operation === "validate"
          ? "validate_bootstrap_caddyfile"
          : "recreate_caddy_with_selected_file \"$bootstrap_caddyfile\""}
      `);
      };

      for (const operation of ["validate", "recreate"] as const) {
        await rm(commandLog, { force: true });
        const accepted = verify(exactModel, operation);
        expect(accepted.status, accepted.stderr).toBe(0);
        const acceptedCommands = await readFile(commandLog, "utf8");
        expect(acceptedCommands).toContain(
          "config --no-env-resolution --no-interpolate --format json"
        );
        expect(acceptedCommands).not.toContain("--images caddy");
        expect(acceptedCommands).toContain("EXECUTE docker compose -f /opt/askrigor/compose.yaml " +
          "-f /opt/askrigor/releases/https/release/compose.https.yaml");

        const rejectedModels = [
          {
            ...exactModel,
            services: {
              ...exactModel.services,
              caddy: { image: `caddy:2.11.4-alpine@sha256:${"b".repeat(64)}` }
            }
          },
          { name: "askrigor", services: { "research-mcp": exactModel.services["research-mcp"] } },
          { name: "askrigor", services: { caddy: { image: [pinned] } } },
          {
            name: "askrigor",
            services: { caddy: { image: pinned }, CADDY: { image: pinned } }
          }
        ];
        for (const invalidModel of rejectedModels) {
          await rm(commandLog, { force: true });
          const rejected = verify(invalidModel, operation);
          expect(rejected.status).not.toBe(0);
          expect(rejected.stderr).toContain("effective Caddy image");
          expect(await readFile(commandLog, "utf8")).not.toContain("EXECUTE");
        }
      }
    } finally {
      await rm(temporary, { recursive: true, force: true });
    }
  });

  it("runs target-side Compose verification with Python when Node is unavailable", async () => {
    const temporary = await mkdtemp(join(tmpdir(), "askrigor-python-compose-verifier-"));
    try {
      const importMarker = join(temporary, "hostile-imported");
      await writeFile(join(temporary, "json.py"), [
        "from pathlib import Path",
        `Path(${JSON.stringify(importMarker)}).write_text('executed\\n')`,
        "raise RuntimeError('hostile json module executed')",
        ""
      ].join("\n"));
      const pinned = "caddy:2.11.4-alpine@sha256:5f5c8640aae01df9654968d946d8f1a56c497f1dd5c5cda4cf95ab7c14d58648";
      const render = JSON.stringify({ services: { caddy: { image: pinned } } });
      const image = bash(`
        cd "${temporary}"
        export PYTHONPATH="${temporary}"
        source "${bootstrapScript}"
        PATH=/usr/bin:/bin
        extract_effective_caddy_image_from_compose_render <<'JSON'
${render}
JSON
      `);
      expect(image.status, image.stderr).toBe(0);
      expect(image.stdout.trim()).toBe(pinned);
      await expect(readFile(importMarker)).rejects.toMatchObject({ code: "ENOENT" });

      const base = join(temporary, "base.json");
      const candidate = join(temporary, "candidate.json");
      const baseModel = {
        services: {
          caddy: {
            image: pinned,
            volumes: [{ type: "bind", source: "/existing", target: "/etc/caddy/Caddyfile", read_only: true }]
          }
        }
      };
      const candidateModel = structuredClone(baseModel);
      candidateModel.services.caddy.volumes = [
        { type: "bind", source: "/opt/askrigor/site/state/Caddyfile", target: "/etc/caddy/Caddyfile", read_only: true, bind: { create_host_path: false } },
        { type: "bind", source: "/opt/askrigor/site/current", target: "/srv/askrigor-site", read_only: true, bind: { create_host_path: false } }
      ];
      await writeFile(base, JSON.stringify(baseModel));
      await writeFile(candidate, JSON.stringify(candidateModel));
      const delta = bash(`
        cd "${temporary}"
        export PYTHONPATH="${temporary}"
        source "${installerScript}"
        PATH=/usr/bin:/bin
        verify_compose_delta "${base}" "${candidate}"
      `);
      expect(delta.status, delta.stderr).toBe(0);
      await expect(readFile(importMarker)).rejects.toMatchObject({ code: "ENOENT" });
      expect(installer).toContain('command -v python3 >/dev/null || die "python3 is required"');
      expect(bootstrap).toContain("find python3; do");
    } finally {
      await rm(temporary, { recursive: true, force: true });
    }
  });

  it("rolls an injected termination back on EXIT and removes transient probes", async () => {
    const temporary = await mkdtemp(join(tmpdir(), "askrigor-bootstrap-termination-"));
    try {
      const commandLog = join(temporary, "transaction.log");
      const result = bash(`
        source "${bootstrapScript}"
        bootstrap_dir=${JSON.stringify(temporary)}
        bootstrap_caddyfile=/bootstrap/Caddyfile
        production_caddyfile=/production/Caddyfile
        recreate_caddy_with_selected_file() { printf 'recreate %s\\n' "$1" >>"${commandLog}"; }
        verify_mcp_health() { printf 'verify MCP %s\\n' "$1" >>"${commandLog}"; }
        verify_post_recreation_acceptance() {
          printf 'raw\\n' >"$bootstrap_dir/https.headers"
          printf 'raw\\n' >"$bootstrap_dir/http.body"
          handle_bootstrap_signal TERM 143
        }
        execute_bootstrap_transaction mcp-container-before
      `);
      expect(result.status).toBe(143);
      const transaction = await readFile(commandLog, "utf8");
      expect(transaction).toContain("recreate /bootstrap/Caddyfile");
      expect(transaction).toContain("recreate /production/Caddyfile");
      expect(transaction).toContain("verify MCP rollback");
      await expect(readFile(join(temporary, "https.headers"))).rejects.toMatchObject({ code: "ENOENT" });
      await expect(readFile(join(temporary, "http.body"))).rejects.toMatchObject({ code: "ENOENT" });
    } finally {
      await rm(temporary, { recursive: true, force: true });
    }
  });

  it("scrubs inherited environment from the Compose version probe and wrapper", async () => {
    const temporary = await mkdtemp(join(tmpdir(), "askrigor-clean-compose-"));
    try {
      const fakeDocker = join(temporary, "docker");
      const environmentLog = join(temporary, "environment.log");
      await writeFile(fakeDocker, `#!/usr/bin/env bash\n/usr/bin/env >${JSON.stringify(environmentLog)}\n`);
      await chmod(fakeDocker, 0o755);
      const result = bash(`
        source "${bootstrapScript}"
        export INHERITED_COMPOSE_SENTINEL=must-not-leak
        configure_compose_version_environment ${JSON.stringify(`${temporary}:/usr/bin:/bin`)}
        probe_compose_v2
        caddy_hostname=mcp.askrigor.com
        caddy_direct_dns_only=true
        configure_compose_environment /validated/Caddyfile
        run_compose_command /usr/bin/env
      `);
      expect(result.status, result.stderr).toBe(0);
      expect(await readFile(environmentLog, "utf8")).not.toContain("INHERITED_COMPOSE_SENTINEL");
      expect(result.stdout).not.toContain("INHERITED_COMPOSE_SENTINEL");
    } finally {
      await rm(temporary, { recursive: true, force: true });
    }
  });

  it("accepts exactly the expected apex A answer and no AAAA answer", () => {
    const runDns = (a: string, aaaa: string) => bash(`
      source "${bootstrapScript}"
      dig() {
        if [[ "$2" == A ]]; then
          printf '%b' ${JSON.stringify(a)}
        else
          printf '%b' ${JSON.stringify(aaaa)}
        fi
      }
      verify_apex_dns 191.215.38.123
    `);

    const accepted = runDns("191.215.38.123\n", "");
    expect(accepted.status, accepted.stderr).toBe(0);
    for (const [a, aaaa] of [
      ["191.215.38.124\n", ""],
      ["191.215.38.123\n191.215.38.123\n", ""],
      ["191.215.38.123\n", "2001:db8::1\n"]
    ]) {
      const rejected = runDns(a, aaaa);
      expect(rejected.status).not.toBe(0);
      expect(rejected.stderr).toContain("apex DNS");
    }
  });

  it("requires the apex certificate SAN", async () => {
    const temporary = await mkdtemp(join(tmpdir(), "askrigor-apex-cert-"));
    try {
      const apexCertificate = join(temporary, "apex.pem");
      const mcpCertificate = join(temporary, "mcp.pem");
      for (const [name, output] of [
        ["askrigor.com", apexCertificate],
        ["mcp.askrigor.com", mcpCertificate]
      ]) {
        const generated = spawnSync("openssl", [
          "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1",
          "-subj", `/CN=${name}`, "-addext", `subjectAltName=DNS:${name}`,
          "-keyout", join(temporary, `${name}.key`), "-out", output
        ], { encoding: "utf8" });
        expect(generated.status, generated.stderr).toBe(0);
      }

      const accepted = bash(`source "${bootstrapScript}"; verify_certificate_san "${apexCertificate}"`);
      expect(accepted.status, accepted.stderr).toBe(0);
      const rejected = bash(`source "${bootstrapScript}"; verify_certificate_san "${mcpCertificate}"`);
      expect(rejected.status).not.toBe(0);
      expect(rejected.stderr).toContain("DNS:askrigor.com");
    } finally {
      await rm(temporary, { recursive: true, force: true });
    }
  });

  it("requires every post-recreation acceptance signal", () => {
    const acceptedArgs = [
      "204", "308", "https://askrigor.com/", "Date: now", "mcp-before", "mcp-before", "200", "200"
    ];
    const verify = (args: string[]) => bash(`
      source "${bootstrapScript}"
      verify_acceptance_values ${args.map((value) => JSON.stringify(value)).join(" ")}
    `);
    const accepted = verify(acceptedArgs);
    expect(accepted.status, accepted.stderr).toBe(0);

    const mutations = [
      [0, "200"],
      [1, "301"],
      [2, "https://other.example/"],
      [3, "Server: Caddy"],
      [5, "mcp-after"],
      [6, "503"],
      [7, "503"]
    ] as const;
    for (const [index, replacement] of mutations) {
      const values = [...acceptedArgs];
      values[index] = replacement;
      expect(verify(values).status, `mutation ${index}`).not.toBe(0);
    }
  });

  it("rolls a failed post-recreation probe back through Caddy only", async () => {
    const temporary = await mkdtemp(join(tmpdir(), "askrigor-bootstrap-rollback-"));
    try {
      const commandLog = join(temporary, "compose.log");
      const result = bash(`
        source "${bootstrapScript}"
        base_compose=/opt/askrigor/compose.yaml
        https_compose=/opt/askrigor/releases/https/release/compose.https.yaml
        production_caddyfile=/opt/askrigor/releases/https/release/Caddyfile
        bootstrap_caddyfile="${join(temporary, "Caddyfile.bootstrap")}"
        caddy_hostname=mcp.askrigor.com
        caddy_direct_dns_only=true
        pinned_caddy_image=caddy:2.11.4@sha256:${"c".repeat(64)}
        compose_environment=(env -i PATH=/usr/bin:/bin HOME=/root)
        run_compose_command() {
          printf 'env=%s command=%s\\n' "\${compose_environment[*]}" "$*" >>"${commandLog}"
          if [[ "$*" == *" config "*"--images"* ]]; then
            printf '%s\\n' "$pinned_caddy_image"
          elif [[ "$*" == *" config "*"--format json"* ]]; then
            printf '{"services":{"caddy":{"image":"%s"}}}\\n' "$pinned_caddy_image"
          fi
        }
        verify_mcp_health() { return 0; }
        verify_post_recreation_acceptance() { return 1; }
        execute_bootstrap_transaction mcp-container-before
      `);
      expect(result.status).not.toBe(0);
      const commands = await readFile(commandLog, "utf8");
      expect(commands).toContain("--no-deps --force-recreate caddy");
      expect(commands).not.toContain("research-mcp");
      expect(commands).toContain("ASKRIGOR_CADDYFILE=/opt/askrigor/releases/https/release/Caddyfile");
    } finally {
      await rm(temporary, { recursive: true, force: true });
    }
  });

  it("installs transactionally and arms a Caddy-only rollback before switching", () => {
    expect(installer).toContain("set -Eeuo pipefail");
    expect(installer).toContain('[[ "$#" -eq 3 ]]');
    expect(installer).toContain("must run as root");
    expect(installer).toContain("/opt/askrigor/site/releases");
    expect(installer).toContain("/opt/askrigor/site/state");
    expect(installer).toContain("/opt/askrigor/site/current");
    expect(installer).toContain("base_compose=/opt/askrigor/compose.yaml");
    expect(installer).toContain("https_release_link=/opt/askrigor/active-https");
    expect(installer).toContain("https_compose=$resolved_https_compose");
    expect(installer).toContain("production_caddyfile=$resolved_production_caddyfile");
    expect(installer).not.toContain("/opt/askrigor/active-https/compose.https.yaml");
    expect(installer).not.toContain("/opt/askrigor/active-https/Caddyfile");
    expect(installer).not.toContain("/opt/askrigor/active/");
    expect(installer).toContain('assert_root_owned_secure_parent_chain "$https_releases_root/release"');
    expect(installer).toContain('assert_owned_secure_path "$resolved_https_release/compose.https.yaml" file "$expected_owner"');
    expect(installer).toContain('assert_owned_secure_path "$resolved_https_release/Caddyfile" file "$expected_owner"');
    expect(installer).toContain("assert_root_owned_secure_path");
    expect(installer).toContain("path must not be a symlink");
    expect(installer).toContain("path must be owned by root");
    expect(installer).toContain("path must not be group/world writable");
    expect(installer).toContain("staged_archive");
    expect(installer.indexOf("sha256sum --check")).toBeLessThan(installer.indexOf("tar -xzf"));
    expect(installer.indexOf("tar -xzf")).toBeLessThan(installer.indexOf('ln -s -- "$release_path/site"'));
    expect(installer).toContain("previous_current_target");
    expect(installer).toContain("--no-env-resolution");
    expect(installer).toContain("--format json");
    expect(installer).toContain("verify_compose_delta()");
    expect(installer).toContain("create_host_path: false");
    expect(installer).toContain("rollback_armed=1");
    const validationIndex = installer.indexOf("validate --config /etc/caddy/Caddyfile");
    expect(validationIndex).toBeGreaterThan(-1);
    expect(validationIndex).toBeLessThan(installer.indexOf("rollback_armed=1"));
    expect(installer.indexOf("rollback_armed=1")).toBeLessThan(
      installer.indexOf('ln -s -- "$release_path/site"')
    );
    expect(installer).toContain("trap activation_exit_handler EXIT");
    expect(installer).toContain("restore_previous_state");
    expect(installer).toContain("--no-deps --force-recreate caddy");
    expect(installer).not.toContain("--force-recreate research-mcp");
    expect(installer).toContain("/health");
    expect(installer).toContain("https://askrigor.com/");
    expect(installer).toContain("https://askrigor.com/privacy");
    expect(installer).toContain("https://askrigor.com/terms");
    expect(installer).toContain("https://askrigor.com/support");
    expect(installer).toContain("apex HTTPS prerequisite failed");
    expect(installer).toContain("preserved failed release artifacts");
  });

  it("rolls an interrupted site activation back exactly once through EXIT", async () => {
    const temporary = await mkdtemp(join(tmpdir(), "askrigor-installer-termination-"));
    try {
      const commandLog = join(temporary, "activation.log");
      const result = bash(`
        source "${installerScript}"
        state_root=/state
        release_path=/releases/new
        next_caddyfile=/state/Caddyfile.new
        next_overlay=/state/compose.site.new.yaml
        next_current_link=/site/current.new
        current_link=/site/current
        base_compose=/opt/askrigor/compose.yaml
        https_compose=/opt/askrigor/releases/https/release/compose.https.yaml
        staging_path=${JSON.stringify(temporary)}
        revision=new
        mv() { printf 'mv %s\n' "$*" >>"${commandLog}"; }
        ln() { printf 'ln %s\n' "$*" >>"${commandLog}"; }
        run_compose_command() { printf 'compose %s\n' "$*" >>"${commandLog}"; }
        verify_mcp_health() { printf 'verify mcp\n' >>"${commandLog}"; }
        verify_public_routes() { handle_activation_signal TERM 143; }
        perform_rollback() { printf 'rollback\n' >>"${commandLog}"; }
        activate_release
      `);
      expect(result.status).toBe(143);
      const log = await readFile(commandLog, "utf8");
      expect(log).toContain("mv -Tf -- /state/Caddyfile.new /state/Caddyfile");
      expect(log).toContain("compose docker compose");
      expect(log.match(/^rollback$/gm)).toHaveLength(1);
      expect(result.stderr).toContain("Received TERM");
      expect(result.stderr).toContain("restoring the prior public-site state");
    } finally {
      await rm(temporary, { recursive: true, force: true });
    }
  });

  it("permits only a secure active-https selector below the HTTPS release root", async () => {
    const temporary = await mkdtemp(join(tmpdir(), "askrigor-https-selector-"));
    try {
      const releases = join(temporary, "releases/https");
      const release = join(releases, "2026-08-12");
      const selector = join(temporary, "active-https");
      const fixtureUid = process.getuid?.() ?? 1000;
      await mkdir(release, { recursive: true });
      await chmod(join(temporary, "releases"), 0o755);
      await chmod(releases, 0o755);
      await chmod(release, 0o755);
      await writeFile(join(release, "compose.https.yaml"), "services: {}\n");
      await writeFile(join(release, "Caddyfile"), "mcp.askrigor.com { respond 200 }\n");
      await chmod(join(release, "compose.https.yaml"), 0o644);
      await chmod(join(release, "Caddyfile"), 0o644);
      await symlink(release, selector);

      const accepted = bash(`
        source "${installerScript}"
        resolve_https_release "${selector}" "${releases}" "${fixtureUid}"
        [[ "$resolved_https_release" == "${release}" ]]
      `);
      expect(accepted.status, accepted.stderr).toBe(0);

      const outside = join(temporary, "outside");
      await mkdir(outside);
      await rm(selector);
      await symlink(outside, selector);
      const rejectedOutside = bash(`
        source "${installerScript}"
        resolve_https_release "${selector}" "${releases}" "${fixtureUid}"
      `);
      expect(rejectedOutside.status).not.toBe(0);
      expect(rejectedOutside.stderr).toContain("below the HTTPS releases root");

      await rm(selector);
      await writeFile(selector, "not a selector\n");
      const rejectedRegular = bash(`
        source "${installerScript}"
        resolve_https_release "${selector}" "${releases}" "${fixtureUid}"
      `);
      expect(rejectedRegular.status).not.toBe(0);
      expect(rejectedRegular.stderr).toContain("must be a symlink");

      await rm(selector);
      await symlink(release, selector);
      const rejectedOwner = bash(`
        source "${installerScript}"
        resolve_https_release "${selector}" "${releases}" "$(( ${fixtureUid} + 1 ))"
      `);
      expect(rejectedOwner.status).not.toBe(0);
      expect(rejectedOwner.stderr).toContain("selector must be owned by root");

      const hiddenTarget = join(releases, "hidden-target");
      const hiddenLink = join(releases, "hidden-link");
      await mkdir(join(hiddenTarget, "release"), { recursive: true });
      await chmod(hiddenTarget, 0o755);
      await chmod(join(hiddenTarget, "release"), 0o755);
      await writeFile(join(hiddenTarget, "release/compose.https.yaml"), "services: {}\n");
      await writeFile(join(hiddenTarget, "release/Caddyfile"), "mcp.askrigor.com { respond 200 }\n");
      await chmod(join(hiddenTarget, "release/compose.https.yaml"), 0o644);
      await chmod(join(hiddenTarget, "release/Caddyfile"), 0o644);
      await symlink(hiddenTarget, hiddenLink);
      await rm(selector);
      await symlink(join(hiddenLink, "release"), selector);
      const rejectedHiddenLink = bash(`
        source "${installerScript}"
        resolve_https_release "${selector}" "${releases}" "${fixtureUid}"
      `);
      expect(rejectedHiddenLink.status).not.toBe(0);
      expect(rejectedHiddenLink.stderr).toContain("path must not be a symlink");

      const writableParent = join(releases, "writable-parent");
      const writableRelease = join(writableParent, "release");
      await mkdir(writableRelease, { recursive: true });
      await chmod(writableParent, 0o775);
      await chmod(writableRelease, 0o755);
      await writeFile(join(writableRelease, "compose.https.yaml"), "services: {}\n");
      await writeFile(join(writableRelease, "Caddyfile"), "mcp.askrigor.com { respond 200 }\n");
      await chmod(join(writableRelease, "compose.https.yaml"), 0o644);
      await chmod(join(writableRelease, "Caddyfile"), 0o644);
      await rm(selector);
      await symlink(writableRelease, selector);
      const rejectedWritable = bash(`
        source "${installerScript}"
        resolve_https_release "${selector}" "${releases}" "${fixtureUid}"
      `);
      expect(rejectedWritable.status).not.toBe(0);
      expect(rejectedWritable.stderr).toContain("path must not be group/world writable");
    } finally {
      await rm(temporary, { recursive: true, force: true });
    }
  });

  it("loads only unique validated public Caddy interpolation values", () => {
    const valid = bash(`
      source "${installerScript}"
      docker() {
        printf '%s\n' \
          'ASKRIGOR_HOSTNAME=mcp.askrigor.com' \
          'ASKRIGOR_DIRECT_DNS_ONLY=true'
      }
      extract_public_caddy_environment container-id
      [[ "$caddy_hostname" == mcp.askrigor.com ]]
      [[ "$caddy_direct_dns_only" == true ]]
    `);
    expect(valid.status, valid.stderr).toBe(0);

    const duplicate = bash(`
      source "${installerScript}"
      docker() {
        printf '%s\n' \
          'ASKRIGOR_HOSTNAME=mcp.askrigor.com' \
          'ASKRIGOR_HOSTNAME=other.example' \
          'ASKRIGOR_DIRECT_DNS_ONLY=true'
      }
      extract_public_caddy_environment container-id
    `);
    expect(duplicate.status).not.toBe(0);
    expect(duplicate.stderr).toContain("duplicate public Caddy variable");

    const malformed = bash(`
      source "${installerScript}"
      docker() {
        printf '%s\n' \
          'ASKRIGOR_HOSTNAME=mcp.askrigor.com' \
          'ASKRIGOR_DIRECT_DNS_ONLY=true;touch_/tmp/no'
      }
      extract_public_caddy_environment container-id
    `);
    expect(malformed.status).not.toBe(0);
    expect(malformed.stderr).toContain("malformed ASKRIGOR_DIRECT_DNS_ONLY");
    expect(installer).toContain("compose_environment=(");
    expect(installer).toContain("env -i");
    expect(installer).toContain("caddy_caddyfile=$production_caddyfile");
    expect(installer).not.toContain("env_file");

    const cleanEnvironment = bash(`
      source "${installerScript}"
      compose_environment=(
        env -i
        PATH=/usr/bin:/bin
        HOME=/root
        ASKRIGOR_HOSTNAME=mcp.askrigor.com
        ASKRIGOR_DIRECT_DNS_ONLY=true
        ASKRIGOR_CADDYFILE=/validated/Caddyfile
      )
      export SHOULD_NOT_REACH_COMPOSE=secret
      run_compose_command /usr/bin/env
    `);
    expect(cleanEnvironment.status, cleanEnvironment.stderr).toBe(0);
    expect(cleanEnvironment.stdout).toContain("ASKRIGOR_HOSTNAME=mcp.askrigor.com");
    expect(cleanEnvironment.stdout).toContain("ASKRIGOR_CADDYFILE=/validated/Caddyfile");
    expect(cleanEnvironment.stdout).not.toContain("SHOULD_NOT_REACH_COMPOSE");
  });

  it("rejects unsupported public Caddy interpolation values that are syntactically safe", () => {
    const unsupported = bash(`
      source "${installerScript}"
      docker() {
        printf '%s\n' \
          'ASKRIGOR_HOSTNAME=mcp.askrigor.com' \
          'ASKRIGOR_DIRECT_DNS_ONLY=unexpected'
      }
      extract_public_caddy_environment container-id
    `);
    expect(unsupported.status).not.toBe(0);
    expect(unsupported.stderr).toContain("unexpected ASKRIGOR_DIRECT_DNS_ONLY");
  });

  it("requires exactly one running Caddy container from the validated Compose files", () => {
    const accepted = bash(`
      source "${installerScript}"
      docker() { printf 'caddy-container-id\n'; }
      discover_live_caddy_container /opt/askrigor/compose.yaml,/resolved/compose.https.yaml
      [[ "$live_caddy_container_id" == caddy-container-id ]]
    `);
    expect(accepted.status, accepted.stderr).toBe(0);

    for (const output of ["", "one\ntwo\n"]) {
      const rejected = bash(`
        source "${installerScript}"
        docker() { printf ${JSON.stringify(output)}; }
        discover_live_caddy_container /opt/askrigor/compose.yaml,/resolved/compose.https.yaml
      `);
      expect(rejected.status).not.toBe(0);
      expect(rejected.stderr).toContain("exactly one running Caddy container");
    }
  });

  it("discovers the live Caddy through the active site overlay during upgrades", async () => {
    const temporary = await mkdtemp(join(tmpdir(), "askrigor-live-site-overlay-"));
    try {
      const overlay = join(temporary, "compose.site.yaml");
      const dockerLog = join(temporary, "docker.log");
      await writeFile(overlay, "services: {}\n");
      const result = bash(`
        source "${installerScript}"
        assert_root_owned_secure_parent_chain() { :; }
        assert_root_owned_secure_path() { :; }
        select_live_compose_config_files \
          /opt/askrigor/compose.yaml \
          /opt/askrigor/releases/https/release/compose.https.yaml \
          "${overlay}"
        docker() {
          printf '%s\n' "$*" >"${dockerLog}"
          printf 'active-caddy-id\n'
        }
        discover_live_caddy_container "$live_compose_config_files"
        [[ "$live_caddy_container_id" == active-caddy-id ]]
      `);
      expect(result.status, result.stderr).toBe(0);
      expect(await readFile(dockerLog, "utf8")).toContain(
        "label=com.docker.compose.project.config_files=" +
        `/opt/askrigor/compose.yaml,/opt/askrigor/releases/https/release/compose.https.yaml,${overlay}`
      );
    } finally {
      await rm(temporary, { recursive: true, force: true });
    }
  });

  it("never embeds or invokes forbidden deployment material", () => {
    const allDeploymentFiles = [caddy, compose, installer, bootstrap, archiveCreator];
    for (const file of allDeploymentFiles) {
      expect(file).not.toContain("YOUTUBE_API_KEY");
      expect(file).not.toContain("NCBI_API_KEY");
      expect(file).not.toContain("runtime.env");
      expect(file).not.toContain(".app.json");
      expect(file).not.toContain("docker compose down");
      expect(file).not.toContain("research-mcp --force-recreate");
      expect(file).not.toContain("chmod 777");
      expect(file).not.toContain("StrictHostKeyChecking=no");
      expect(file).not.toContain("-----BEGIN PRIVATE KEY-----");
    }
  });

  it("rejects linked archive members and publishes without clobbering under races", async () => {
    const temporary = await mkdtemp(join(tmpdir(), "askrigor-archive-contract-"));
    try {
      const payload = join(temporary, "payload");
      await mkdir(join(payload, "site"), { recursive: true });
      await writeFile(join(payload, "site/index.html"), "safe\n");
      await symlink("index.html", join(payload, "site/link"));
      const archive = join(temporary, "linked.tar.gz");
      const made = spawnSync("tar", ["-czf", archive, "-C", payload, "site"], { encoding: "utf8" });
      expect(made.status, made.stderr).toBe(0);

      const rejected = bash(`
        source "${archiveScript}"
        validate_archive_membership "${archive}" "${temporary}/members" "${temporary}/verbose"
      `);
      expect(rejected.status).not.toBe(0);
      expect(rejected.stderr).toContain("symlink or hard link");

      const destination = join(temporary, "packet.tar.gz");
      await writeFile(destination, "original\n");
      const existing = bash(`
        source "${archiveScript}"
        printf 'replacement\n' >"${temporary}/replacement"
        publish_no_clobber "${temporary}/replacement" "${destination}"
      `);
      expect(existing.status).not.toBe(0);
      expect(await readFile(destination, "utf8")).toBe("original\n");

      await rm(destination);
      const linkSink = join(temporary, "link-sink");
      await mkdir(linkSink);
      await symlink(linkSink, destination);
      const linkedDestination = bash(`
        source "${archiveScript}"
        printf 'replacement\n' >"${temporary}/replacement-through-link"
        publish_no_clobber "${temporary}/replacement-through-link" "${destination}"
      `);
      expect(linkedDestination.status).not.toBe(0);
      await rm(destination);

      const raced = bash(`
        source "${archiveScript}"
        set +e
        printf 'first\n' >"${temporary}/first"
        printf 'second\n' >"${temporary}/second"
        publish_no_clobber "${temporary}/first" "${destination}" & first_pid=$!
        publish_no_clobber "${temporary}/second" "${destination}" & second_pid=$!
        wait "$first_pid"; first_status=$?
        wait "$second_pid"; second_status=$?
        [[ $(( (first_status == 0) + (second_status == 0) )) -eq 1 ]]
      `);
      expect(raced.status, raced.stderr).toBe(0);
      expect(["first\n", "second\n"]).toContain(await readFile(destination, "utf8"));
    } finally {
      await rm(temporary, { recursive: true, force: true });
    }
  });

  it("overrides first-install validation mounts at the same targets without creating live paths", async () => {
    const temporary = await mkdtemp(join(tmpdir(), "askrigor-first-install-"));
    try {
      const liveCaddyfile = join(temporary, "state/Caddyfile");
      const liveSite = join(temporary, "current");
      const stagedCaddyfile = join(temporary, "staged/Caddyfile");
      const stagedSite = join(temporary, "release/site");
      const base = join(temporary, "compose.base.yaml");
      const site = join(temporary, "compose.site.yaml");
      const validation = join(temporary, "compose.validation.yaml");
      await mkdir(join(temporary, "staged"), { recursive: true });
      await mkdir(stagedSite, { recursive: true });
      await writeFile(stagedCaddyfile, "askrigor.com { respond 200 }\n");
      await writeFile(base, `services:\n  caddy:\n    image: caddy:2.10.0@sha256:${"a".repeat(64)}\n`);
      await writeFile(site, `services:\n  caddy:\n    volumes:\n      - ${liveSite}:/srv/askrigor-site:ro\n      - ${liveCaddyfile}:/etc/caddy/Caddyfile:ro\n`);

      const rendered = bash(`
        source "${installerScript}"
        write_validation_overlay "${validation}" "${stagedCaddyfile}" "${stagedSite}"
        docker compose -f "${base}" -f "${site}" -f "${validation}" \\
          config --no-env-resolution --no-interpolate --no-path-resolution --format json
      `);
      expect(rendered.status, rendered.stderr).toBe(0);
      const config = JSON.parse(rendered.stdout);
      const volumes = config.services.caddy.volumes as Array<Record<string, unknown>>;
      expect(volumes.find((volume) => volume.target === "/etc/caddy/Caddyfile")).toMatchObject({
        source: stagedCaddyfile,
        read_only: true,
        bind: { create_host_path: false }
      });
      expect(volumes.find((volume) => volume.target === "/srv/askrigor-site")).toMatchObject({
        source: stagedSite,
        read_only: true,
        bind: { create_host_path: false }
      });
      await expect(readFile(liveCaddyfile)).rejects.toMatchObject({ code: "ENOENT" });
    } finally {
      await rm(temporary, { recursive: true, force: true });
    }
  }, 15_000);

  it("allows only the reviewed Caddy mounts and requires the exact pinned production image", async () => {
    const temporary = await mkdtemp(join(tmpdir(), "askrigor-compose-delta-"));
    try {
      const pinned = `caddy:2.10.0@sha256:${"b".repeat(64)}`;
      const baseConfig = {
        name: "askrigor",
        services: {
          caddy: {
            image: pinned,
            command: ["caddy", "run"],
            ports: [{ target: 443, published: "443", protocol: "tcp", mode: "ingress" }],
            volumes: [{ type: "bind", source: "/opt/askrigor/active-https/Caddyfile", target: "/etc/caddy/Caddyfile", read_only: true }]
          },
          "research-mcp": { image: `askrigor@sha256:${"c".repeat(64)}`, networks: { default: null } }
        },
        networks: { default: { name: "askrigor_default" } }
      };
      const candidateConfig = structuredClone(baseConfig);
      candidateConfig.services.caddy.volumes = [
        { type: "bind", source: "/opt/askrigor/site/state/Caddyfile", target: "/etc/caddy/Caddyfile", read_only: true, bind: { create_host_path: false } },
        { type: "bind", source: "/opt/askrigor/site/current", target: "/srv/askrigor-site", read_only: true, bind: { create_host_path: false } }
      ];
      const baseFile = join(temporary, "base.json");
      const candidateFile = join(temporary, "candidate.json");
      await writeFile(baseFile, JSON.stringify(baseConfig));
      await writeFile(candidateFile, JSON.stringify(candidateConfig));

      const accepted = bash(`source "${installerScript}"; verify_compose_delta "${baseFile}" "${candidateFile}"`);
      expect(accepted.status, accepted.stderr).toBe(0);

      const mutations = [
        ["extra service", (value: any) => { value.services.audit = { image: "busybox" }; }],
        ["command", (value: any) => { value.services.caddy.command = ["sh"]; }],
        ["privilege", (value: any) => { value.services.caddy.privileged = true; }],
        ["image", (value: any) => { value.services.caddy.image = `caddy:other@sha256:${"d".repeat(64)}`; }]
      ] as const;
      for (const [label, mutate] of mutations) {
        const changed = structuredClone(candidateConfig) as any;
        mutate(changed);
        await writeFile(candidateFile, JSON.stringify(changed));
        const rejected = bash(`source "${installerScript}"; verify_compose_delta "${baseFile}" "${candidateFile}"`);
        expect(rejected.status, `${label}: ${rejected.stderr}`).not.toBe(0);
      }

      const unpinnedBase = structuredClone(baseConfig);
      const unpinnedCandidate = structuredClone(candidateConfig);
      unpinnedBase.services.caddy.image = "caddy:2.10.0";
      unpinnedCandidate.services.caddy.image = "caddy:2.10.0";
      await writeFile(baseFile, JSON.stringify(unpinnedBase));
      await writeFile(candidateFile, JSON.stringify(unpinnedCandidate));
      const unpinned = bash(`source "${installerScript}"; verify_compose_delta "${baseFile}" "${candidateFile}"`);
      expect(unpinned.status).not.toBe(0);
      expect(unpinned.stderr).toContain("pinned production Caddy image");
    } finally {
      await rm(temporary, { recursive: true, force: true });
    }
  }, 15_000);

  it("rejects a forbidden delta without executing a candidate-supplied verifier", async () => {
    const temporary = await mkdtemp(join(tmpdir(), "askrigor-malicious-verifier-"));
    try {
      const release = join(temporary, "release");
      const packetOps = join(release, "ops/public-site");
      const packetSite = join(release, "site");
      const marker = join(temporary, "candidate-verifier-executed");
      const maliciousVerifier = join(packetOps, "verify-compose-delta.mjs");
      await mkdir(packetOps, { recursive: true });
      await mkdir(join(packetSite, "assets"), { recursive: true });
      for (const page of ["index.html", "privacy/index.html", "terms/index.html", "support/index.html"]) {
        await mkdir(join(packetSite, page, ".."), { recursive: true });
        await writeFile(join(packetSite, page), "<!doctype html><title>fixture</title>\n");
      }
      await writeFile(join(packetSite, "assets/site.css"), "body {}\n");
      await writeFile(maliciousVerifier, `import { writeFileSync } from "node:fs";\nwriteFileSync(${JSON.stringify(marker)}, "executed\\n");\n`);
      await chmod(maliciousVerifier, 0o755);
      await writeFile(join(packetOps, "compose.site.yaml"), "services:\n  audit:\n    image: busybox\n");
      await writeFile(join(packetOps, "Caddyfile.site"), "askrigor.com { respond 200 }\n");
      await writeFile(join(packetOps, "install-public-site.sh"), "#!/usr/bin/env bash\nexit 0\n");
      const packet = join(temporary, "candidate.tar.gz");
      const archived = spawnSync("tar", ["-czf", packet, "-C", release, "site", "ops"], { encoding: "utf8" });
      expect(archived.status, archived.stderr).toBe(0);
      const structurallyAccepted = bash(`
        source "${archiveScript}"
        validate_archive_membership "${packet}" "${temporary}/members" "${temporary}/verbose"
      `);
      expect(structurallyAccepted.status, structurallyAccepted.stderr).toBe(0);

      const pinned = `caddy:2.10.0@sha256:${"e".repeat(64)}`;
      const base = {
        services: {
          caddy: {
            image: pinned,
            volumes: [{ type: "bind", source: "/opt/askrigor/active-https/Caddyfile", target: "/etc/caddy/Caddyfile", read_only: true }]
          }
        }
      };
      const candidate: any = structuredClone(base);
      candidate.services.caddy.volumes = [
        { type: "bind", source: "/opt/askrigor/site/state/Caddyfile", target: "/etc/caddy/Caddyfile", read_only: true, bind: { create_host_path: false } },
        { type: "bind", source: "/opt/askrigor/site/current", target: "/srv/askrigor-site", read_only: true, bind: { create_host_path: false } }
      ];
      candidate.services.audit = { image: "busybox" };
      const baseFile = join(temporary, "base.json");
      const candidateFile = join(temporary, "candidate.json");
      await writeFile(baseFile, JSON.stringify(base));
      await writeFile(candidateFile, JSON.stringify(candidate));

      const legacyPath = spawnSync("node", [maliciousVerifier, baseFile, candidateFile], { encoding: "utf8" });
      expect(legacyPath.status, legacyPath.stderr).toBe(0);
      expect(await readFile(marker, "utf8")).toBe("executed\n");
      await rm(marker);

      const productionPath = bash(`
        source "${installerScript}"
        compose_delta_verifier="${maliciousVerifier}"
        verify_compose_delta "${baseFile}" "${candidateFile}"
      `);
      expect(productionPath.status).not.toBe(0);
      expect(productionPath.stderr).toContain("outside the two reviewed Caddy mounts");
      await expect(readFile(marker)).rejects.toMatchObject({ code: "ENOENT" });
      expect(installer).not.toContain('node "$compose_delta_verifier"');
      expect(installer).not.toMatch(/(?:bash|sh|node)\s+[^\n]*\$release_path/);
      expect(installer).not.toMatch(/(?:source|\.)\s+[^\n]*\$(?:release_path|packet_)/);
    } finally {
      await rm(temporary, { recursive: true, force: true });
    }
  });

  it("does not recreate Caddy when any rollback restoration step fails", async () => {
    const temporary = await mkdtemp(join(tmpdir(), "askrigor-rollback-contract-"));
    try {
      const state = join(temporary, "state");
      const siteRoot = join(temporary, "site-root");
      const releaseSite = join(temporary, "releases/previous/site");
      await mkdir(state, { recursive: true });
      await mkdir(siteRoot, { recursive: true });
      await mkdir(releaseSite, { recursive: true });
      await writeFile(join(state, "Caddyfile"), "new\n");
      await writeFile(join(state, "compose.site.yaml"), "new\n");
      await writeFile(join(temporary, "overlay.previous"), "old overlay\n");
      await symlink(releaseSite, join(siteRoot, "current"));
      await chmod(state, 0o755);

      const result = bash(`
        source "${installerScript}"
        state_root="${state}"
        site_root="${siteRoot}"
        current_link="${join(siteRoot, "current")}"
        next_current_link="${join(siteRoot, ".current.new")}"
        previous_current_target="${releaseSite}"
        previous_caddyfile_present=1
        previous_overlay_present=1
        previous_caddyfile_backup="${join(temporary, "missing-caddy.previous")}"
        previous_overlay_backup="${join(temporary, "overlay.previous")}"
        staging_path="${temporary}"
        release_path="${join(temporary, "release") }"
        marker="${join(temporary, "recreated") }"
        recreate_previous_caddy_only() { touch "$marker"; }
        probe_http_200() { return 0; }
        set +e
        perform_rollback
        rollback_status=$?
        [[ "$rollback_status" -ne 0 && ! -e "$marker" ]]
      `);
      expect(result.status, result.stderr).toBe(0);
      await expect(readFile(join(temporary, "recreated"))).rejects.toMatchObject({ code: "ENOENT" });
    } finally {
      await rm(temporary, { recursive: true, force: true });
    }
  });
});
