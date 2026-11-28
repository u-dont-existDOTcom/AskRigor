import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { open, type FileHandle } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout } from "node:timers/promises";

import { Pool } from "pg";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { runCli } from "../scripts/read-research-error-log.mts";

const database = "askrigor_living_evidence";
const migrator = "askrigor_migrator";
const maintainer = "askrigor_error_log_maintainer";
const migratorPassword = "a".repeat(64);
const maintainerPassword = "b".repeat(64);
const provisioner = "infra/living-evidence-production/provision-research-access-role.sh";
const coordinatorCommand = "infra/living-evidence-production/read-research-error-log.sh";
const coordinatorSudoers = "infra/living-evidence-production/askrigor-error-log-maintainer.sudoers";
const migration = "packages/evidence-repository/migrations/0045_research_error_log.sql";

const db = vi.hoisted(() => ({ query: vi.fn(), connect: vi.fn(), release: vi.fn(), end: vi.fn() }));
vi.mock("pg", () => ({
  Pool: vi.fn(class {
    connect = db.connect;
    end = db.end;
  }),
}));
vi.mock("node:fs/promises", () => ({ open: vi.fn() }));

describe("error log reader", () => {
  const counts = [{
    day: "2026-11-28", tool: "search_pubmed", outcome: "error", kind: "source_timeout",
    source: "pubmed", app: "claude", calls: "3",
  }];
  const file = { stat: vi.fn(), readFile: vi.fn(), close: vi.fn() };

  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(open).mockResolvedValue(file as unknown as FileHandle);
    file.stat.mockResolvedValue({ isFile: () => true, uid: 0, mode: 0o100600, size: 65 });
    file.readFile.mockResolvedValue(`${maintainerPassword}\n`);
    db.connect.mockResolvedValue(db);
    vi.spyOn(console, "log").mockImplementation(() => undefined);
  });

  afterEach(() => vi.restoreAllMocks());

  it("reads the maintainer credential and prints only UTC counts for the trailing 168 hours", async () => {
    db.query.mockResolvedValueOnce(undefined).mockResolvedValueOnce(undefined)
      .mockResolvedValueOnce({ rows: counts });

    await runCli(["--weekly"]);

    expect(open).toHaveBeenCalledWith("/run/secrets/research_error_log_maintainer_password", expect.any(Number));
    expect(Pool).toHaveBeenCalledWith({
      host: "living-evidence-postgres", port: 5432, database, user: maintainer, password: maintainerPassword,
      max: 1, connectionTimeoutMillis: 5_000, statement_timeout: 30_000,
    });
    expect(db.query.mock.calls.map(([sql]) => sql)).toEqual([
      "BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY",
      "SET LOCAL TIME ZONE 'UTC'",
      expect.stringContaining("count(*) AS calls"),
      "COMMIT",
    ]);
    const [sql, parameters] = db.query.mock.calls[2]!;
    expect(sql).toContain("(received_at AT TIME ZONE 'UTC')::date::text AS day");
    expect(sql).toContain("received_at >= transaction_timestamp() - interval '168 hours'");
    expect(sql).toContain("received_at < transaction_timestamp()");
    expect(sql).toContain("GROUP BY 1, tool, outcome, kind, source, app");
    expect(sql).not.toMatch(/search_words|shape|paper_identifiers/u);
    expect(parameters).toEqual([]);
    expect(console.log).toHaveBeenCalledExactlyOnceWith(JSON.stringify({ counts }, null, 2));
    expect(db.release).toHaveBeenCalledOnce();
    expect(db.end).toHaveBeenCalledOnce();
  });

  it("keeps private diagnostic entries in explicit date-window mode", async () => {
    const entries = [{ search_words: { query: ["fixture"] }, shape: {}, paper_identifiers: [] }];
    db.query.mockResolvedValueOnce(undefined).mockResolvedValueOnce(undefined)
      .mockResolvedValueOnce({ rows: counts }).mockResolvedValueOnce({ rows: entries });
    const dates = ["2026-11-28T00:00:00Z", "2026-11-29T00:00:00Z"];

    await runCli(dates);

    expect(db.query.mock.calls[3]).toEqual([expect.stringContaining("shape, search_words"), dates.map(date => new Date(date))]);
    expect(console.log).toHaveBeenCalledExactlyOnceWith(JSON.stringify({ counts, entries }, null, 2));
  });

  it("refuses a group-readable password before connecting", async () => {
    file.stat.mockResolvedValue({ isFile: () => true, uid: 0, mode: 0o100640, size: 65 });

    await expect(runCli(["--weekly"])).rejects.toThrow("root-only error-log maintainer password file");

    expect(file.readFile).not.toHaveBeenCalled();
    expect(Pool).not.toHaveBeenCalled();
  });
});

it("delegates only the weekly report and validated date windows to the coordinator", () => {
  const commandPath = "/opt/askrigor/living-evidence/read-research-error-log.sh";
  expect(readFileSync(coordinatorSudoers, "utf8").trim().split("\n")).toEqual([
    `Defaults!${commandPath} env_reset`,
    `%askrigor-error-log-coordinator ALL=(root) NOPASSWD: NOSETENV: NOLOG_INPUT: NOLOG_OUTPUT: ${commandPath}`,
  ]);

  const directory = mkdtempSync(join(tmpdir(), "askrigor-error-log-command-"));
  try {
    const compose = join(directory, "compose");
    const report = join(directory, "weekly-counts.json");
    const command = join(directory, "read-error-log");
    const project = mkdtempSync(join(directory, "project-"));
    const selector = join(project, "living-evidence-image.env");
    const image = "askrigor-research:reviewed";
    const counts = '{"counts":[{"day":"2026-11-28","calls":"3"}]}\n';
    writeFileSync(report, counts, { mode: 0o600 });
    writeFileSync(selector, `ASKRIGOR_RESEARCH_IMAGE=${image}\n`, { mode: 0o600 });
    writeFileSync(compose, [
      "#!/bin/sh",
      'if IFS= read -r ignored; then exit 4; fi',
      'test -z "${COMPOSE_FILE:-}${DOCKER_CONTEXT:-}${NODE_OPTIONS:-}" || exit 5',
      'printf "%s\\n" "$DOCKER_HOST" "$PWD" "$ASKRIGOR_RESEARCH_IMAGE" "$@"',
      "",
    ].join("\n"), { mode: 0o700 });
    writeFileSync(command, readFileSync(coordinatorCommand, "utf8")
      .replace("/usr/libexec/docker/cli-plugins/docker-compose", compose)
      .replace("project_dir=/opt/askrigor", `project_dir="${project}"`)
      .replace("/var/lib/askrigor-research-error-log/weekly-counts.json", report), { mode: 0o700 });
    const run = (...args: string[]) => spawnSync(command, args, {
      cwd: directory, encoding: "utf8", input: "untrusted stdin\n",
      env: {
        COMPOSE_FILE: "untrusted.yml", DOCKER_HOST: "untrusted", DOCKER_CONTEXT: "untrusted",
        NODE_OPTIONS: "untrusted", ASKRIGOR_RESEARCH_IMAGE: "untrusted",
      },
    });

    const weekly = run("--weekly");
    expect([weekly.status, weekly.stdout]).toEqual([0, counts]);
    expect(weekly.stderr).toContain("Weekly counts generated (UTC)");

    const from = "2026-11-28T00:00:00Z";
    const to = "2026-11-28T00:00:00.001Z";
    const diagnostic = run(from, to);
    expect([diagnostic.status, diagnostic.stderr]).toEqual([0, ""]);
    expect(diagnostic.stdout.trim().split("\n")).toEqual([
      "unix:///var/run/docker.sock", project, image, "--project-name", "askrigor", "--file", join(project, "compose.yaml"),
      "--file", join(project, "compose.living-evidence.yaml"), "run", "--rm", "--no-deps", "--pull", "never",
      "--interactive=false", "-T", "research-error-log-maintainer", from, to,
    ]);

    for (const args of [
      [], ["--weekly", "--env=PGPASSWORD=fixture"], ["--entrypoint", "/bin/sh"], [from, to, "--volume=/"],
      [to, from], [from, "2026-11-28T00:00:00.000Z"], ["2026-11-31T00:00:00Z", to],
      [from, `${to}\n/bin/sh`], [from, "ALTER ROLE"],
    ]) {
      const denied = run(...args);
      expect([denied.status, denied.stdout], args.join(" ")).toEqual([2, ""]);
      expect(denied.stderr).toContain("Usage:");
    }
    writeFileSync(selector, "DOCKER_HOST=untrusted\n");
    const invalidSelector = run(from, to);
    expect([invalidSelector.status, invalidSelector.stdout]).toEqual([1, ""]);
    expect(invalidSelector.stderr).toContain("Expected ASKRIGOR_RESEARCH_IMAGE");
  } finally {
    rmSync(directory, { recursive: true });
  }
});

describe("error log release step", () => {
  const containerPath = "/usr/local/bin/provision-research-access-role";
  const serviceExec = "exec -T living-evidence-postgres";
  const checksum = `${serviceExec} sha256sum ${containerPath}`;
  const recreate = "up --detach --no-deps --force-recreate --pull never --timeout 60 --wait --wait-timeout 120 living-evidence-postgres";
  const provisionAccess = `${serviceExec} ${containerPath}`;
  const provisionMaintainer = `${provisionAccess} --error-log-maintainer`;

  it.each([
    { mount: "current", status: 0, commands: [checksum, provisionAccess, provisionMaintainer] },
    { mount: "stale", status: 0, commands: [checksum, recreate, checksum, provisionAccess, provisionMaintainer] },
    { mount: "still stale", status: 1, commands: [checksum, recreate, checksum] },
    { mount: "unhealthy on recreate", status: 1, commands: [checksum, recreate] },
  ])("checks the provisioner before granting roles when the mount is $mount", ({ mount, status, commands }) => {
    const runbook = readFileSync("infra/living-evidence-production/README.md", "utf8");
    const releaseStep = runbook.split("### Research error log (")[1]?.match(/```sh\n([\s\S]*?)\n```/u)?.[1];
    expect(releaseStep).toBeDefined();

    const directory = mkdtempSync(join(tmpdir(), "askrigor-error-log-release-"));
    try {
      const hostScript = join(directory, "living-evidence", "provision-research-access-role.sh");
      const mountedScript = join(directory, "mounted-provisioner");
      const passwordFile = join(directory, "secrets", "research-error-log-maintainer-password");
      const trace = join(directory, "compose-trace");
      mkdirSync(join(directory, "living-evidence"));
      mkdirSync(join(directory, "secrets"));
      const reviewedScript = readFileSync(provisioner, "utf8");
      writeFileSync(hostScript, reviewedScript);
      writeFileSync(mountedScript, mount === "current" ? reviewedScript : "#!/bin/sh\nexit 0\n");
      writeFileSync(passwordFile, `${maintainerPassword}\n`, { mode: 0o600 });
      writeFileSync(join(directory, "stat"), "#!/bin/sh\nprintf '%s\\n' '0:0:600'\n", { mode: 0o700 });
      writeFileSync(join(directory, "docker"), [
        "#!/bin/sh", "set -eu",
        'printf "%s\\n" "$*" >> "$FIXTURE_TRACE"',
        "shift 7",
        'case "$*" in',
        `  '${checksum}') sha256sum "$FIXTURE_MOUNT" ;;`,
        `  '${recreate}')`,
        '    case "$FIXTURE_SCENARIO" in',
        '      stale) cp "$FIXTURE_HOST" "$FIXTURE_MOUNT" ;;',
        '      "still stale") ;;',
        '      "unhealthy on recreate") exit 1 ;;',
        '      *) exit 2 ;;',
        '    esac ;;',
        `  '${provisionAccess}') test -z "$(cat)" ;;`,
        `  '${provisionMaintainer}') test "$(cat)" = "$FIXTURE_PASSWORD" ;;`,
        '  *) exit 2 ;;',
        'esac', "",
      ].join("\n"), { mode: 0o700 });

      const result = spawnSync("sh", ["-c", releaseStep!.replaceAll("/opt/askrigor/", `${directory}/`)], {
        encoding: "utf8",
        env: {
          PATH: `${directory}:${process.env.PATH}`, FIXTURE_TRACE: trace, FIXTURE_HOST: hostScript,
          FIXTURE_MOUNT: mountedScript, FIXTURE_PASSWORD: maintainerPassword, FIXTURE_SCENARIO: mount,
        },
      });
      expect(result.status, result.stderr).toBe(status);
      const compose = `compose --project-name askrigor -f ${join(directory, "compose.yaml")} -f ${join(directory, "compose.living-evidence.yaml")}`;
      expect(readFileSync(trace, "utf8").trim().split("\n")).toEqual(commands.map(command => `${compose} ${command}`));
      expect(`${result.stdout}${result.stderr}`).not.toContain(maintainerPassword);
      if (mount === "still stale") {
        expect(result.stderr).toContain("The mounted research-access provisioner differs");
      }
    } finally {
      rmSync(directory, { recursive: true });
    }
  });
});

it("renders only the maintainer grants and passes the new password separately to stubbed psql", () => {
  const directory = mkdtempSync(join(tmpdir(), "askrigor-error-log-sql-"));
  try {
    const passwordFile = join(directory, "migrator-password");
    writeFileSync(passwordFile, `${migratorPassword}\n`, { mode: 0o600 });
    writeFileSync(join(directory, "psql"), [
      "#!/bin/sh", 'printf "%s\\n" "$@" > "$STUB_DIR/arguments"',
      'cat <&3 > "$STUB_DIR/sql"', 'cat > "$STUB_DIR/prompt-input"', "",
    ].join("\n"), { mode: 0o700 });
    const run = (input: string) => spawnSync("sh", [provisioner, "--error-log-maintainer"], {
      env: {
        PATH: `${directory}:${process.env.PATH}`, POSTGRES_PASSWORD_FILE: passwordFile,
        POSTGRES_USER: migrator, POSTGRES_DB: database, STUB_DIR: directory,
      },
      input, encoding: "utf8",
    });
    expect(run("invalid\n").status).toBe(1);
    const result = run(`${maintainerPassword}\n`);
    expect([result.status, result.stdout, result.stderr]).toEqual([0, "", ""]);

    const sql = readFileSync(join(directory, "sql"), "utf8");
    const args = readFileSync(join(directory, "arguments"), "utf8");
    expect(args).toContain("ON_ERROR_STOP=1");
    expect(`${sql}${args}`).not.toContain(maintainerPassword);
    expect(readFileSync(join(directory, "prompt-input"), "utf8")).toBe(`${maintainerPassword}\n${maintainerPassword}\n`);
    expect(sql).toContain("CREATE ROLE askrigor_error_log_reader NOLOGIN");
    expect(sql).toContain("ALTER ROLE askrigor_error_log_maintainer LOGIN INHERIT\n  NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS");
    expect(sql.match(/^GRANT .*?;/gmu)).toEqual([
      `GRANT askrigor_error_log_reader TO ${maintainer} WITH INHERIT TRUE;`,
      `GRANT askrigor_error_log_reader TO ${maintainer} WITH SET FALSE;`,
      `GRANT askrigor_error_log_reader TO ${maintainer} WITH ADMIN FALSE;`,
      `GRANT CONNECT ON DATABASE ${database} TO ${maintainer};`,
      "GRANT USAGE ON SCHEMA living_evidence TO askrigor_error_log_reader;",
      "GRANT SELECT ON TABLE living_evidence.research_error_log TO askrigor_error_log_reader;",
    ]);
    expect(sql).toContain("REVOKE TEMPORARY ON DATABASE askrigor_living_evidence FROM PUBLIC;");
    expect(sql).toContain("REVOKE CONNECT ON DATABASE postgres, template1 FROM PUBLIC");
    expect(sql).toContain("REVOKE EXECUTE ON FUNCTION pg_catalog.lo_creat(integer), pg_catalog.lo_create(oid)");
    expect(sql).toContain("REVOKE EXECUTE ON FUNCTION pg_catalog.pg_logical_emit_message(boolean, text, text, boolean),\n" +
      `  pg_catalog.pg_logical_emit_message(boolean, text, bytea, boolean) FROM PUBLIC, askrigor_error_log_reader, ${maintainer};`);
    expect(sql).toContain(`\\password ${maintainer}\nCOMMIT;`);
  } finally {
    rmSync(directory, { recursive: true });
  }
});

// Opt in only on a development machine with the pinned image already cached. The fixture has no external network.
it.skipIf(process.env.ASKRIGOR_ERROR_LOG_POSTGRES_ACCEPTANCE !== "1")(
  "authenticates twice against PostgreSQL and refuses writes even in read-write transactions",
  { timeout: 120_000 }, async () => {
    const image = "postgres:17.6-alpine@sha256:747d5ed1fdeeb124b880fbe3d7c6557d2c4064ae41d6b6297d417882effce4be";
    const name = `askrigor-error-log-test-${process.pid}`;
    const docker = (args: string[], input?: string) => spawnSync("docker", args, { input, encoding: "utf8" });
    const psql = (sql: string, user = migrator, dbName = database) => docker([
      "exec", "--env", `PGPASSWORD=${user === migrator ? migratorPassword : maintainerPassword}`, name,
      "psql", "-XwAtq", "-h", "127.0.0.1", "-U", user, "-d", dbName, "-v", "ON_ERROR_STOP=1", "-c", sql,
    ]);

    const start = docker([
      "run", "--detach", "--name", name, "--pull", "never", "--network", "none",
      "--tmpfs", "/var/lib/postgresql/data", "--env", `POSTGRES_USER=${migrator}`,
      "--env", `POSTGRES_PASSWORD=${migratorPassword}`, "--env", `POSTGRES_DB=${database}`, image,
    ]);
    expect(start.status, start.stderr).toBe(0);
    try {
      let ready = psql("SELECT 1");
      for (let attempt = 0; ready.status !== 0 && attempt < 45; ++attempt) {
        await setTimeout(1000);
        ready = psql("SELECT 1");
      }
      expect(ready.status, ready.stderr).toBe(0);
      const schema = psql(`
        CREATE ROLE askrigor_error_log_reader NOLOGIN;
        CREATE SCHEMA living_evidence;
        REVOKE ALL ON SCHEMA living_evidence FROM PUBLIC;
        CREATE TABLE living_evidence.research_use_accounts (id integer);
        ${readFileSync(migration, "utf8").replaceAll("__SCHEMA__", "living_evidence")}
      `);
      expect(schema.status, schema.stderr).toBe(0);
      expect(docker(["cp", provisioner, `${name}:/tmp/provision-role`]).status).toBe(0);
      expect(docker(["exec", "-i", name, "sh", "-c", "umask 077; cat > /tmp/migrator-password"],
        `${migratorPassword}\n`).status).toBe(0);

      const provision = () => docker([
        "exec", "-i", "--env", "POSTGRES_PASSWORD_FILE=/tmp/migrator-password", name,
        "sh", "/tmp/provision-role", "--error-log-maintainer",
      ], `${maintainerPassword}\n`);
      for (const attempt of [1, 2]) {
        const result = provision();
        expect(result.status, `provision attempt ${attempt}: ${result.stderr}`).toBe(0);
        expect(`${result.stdout}${result.stderr}`).not.toContain(maintainerPassword);
        expect(psql("SHOW default_transaction_read_only", maintainer).stdout.trim()).toBe("on");
        const select = psql("SELECT count(*) FROM living_evidence.research_error_log", maintainer);
        expect(select.status, select.stderr).toBe(0);
        expect(select.stdout.trim()).toBe("0");
      }
      expect(psql(`SELECT parent.rolname, inherit_option, set_option, admin_option FROM pg_auth_members
        JOIN pg_roles parent ON roleid = parent.oid JOIN pg_roles child ON member = child.oid
        WHERE child.rolname = '${maintainer}'`).stdout.trim()).toBe("askrigor_error_log_reader|t|f|f");

      for (const sql of [
        "INSERT INTO living_evidence.research_error_log DEFAULT VALUES",
        "UPDATE living_evidence.research_error_log SET duration_ms = 1 WHERE false",
        "DELETE FROM living_evidence.research_error_log WHERE false",
        "TRUNCATE living_evidence.research_error_log",
        "SELECT * FROM living_evidence.research_use_accounts",
        "CREATE TABLE public.error_log_probe (i int)",
        "CREATE TEMP TABLE error_log_probe (i int)",
        "CREATE SCHEMA error_log_probe",
        "CREATE ROLE error_log_probe",
        "SELECT pg_catalog.lo_create(0::oid)",
        "SELECT pg_catalog.pg_logical_emit_message(true, 'test', 'fixture'::text, false)",
        "SELECT pg_catalog.pg_logical_emit_message(true, 'test', 'fixture'::bytea, false)",
        "SET ROLE askrigor_error_log_reader",
      ]) {
        const result = psql(`BEGIN READ WRITE; ${sql}; ROLLBACK`, maintainer);
        expect(result.status, sql).not.toBe(0);
        expect(result.stderr, sql).toMatch(/permission denied/u);
      }
      for (const dbName of ["postgres", "template1"]) {
        const result = psql("SELECT 1", maintainer, dbName);
        expect(result.status).not.toBe(0);
        expect(result.stderr).toContain("permission denied for database");
      }
    } finally {
      docker(["rm", "--force", name]);
    }
  },
);
