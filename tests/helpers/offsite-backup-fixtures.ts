import { spawn, spawnSync } from "node:child_process";
import { createHash, createHmac, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { createServer, type Server } from "node:https";
import type { AddressInfo } from "node:net";
import { join } from "node:path";

// Owner decision 501b: a local stand-in for an S3-compatible bucket with versioning, as Object Lock requires. It checks
// each request's AWS signature (version 4, by the specification's canonical form) and payload hash, and it gives the
// write key PUT only and the read key GET only, as the owner's two application keys are meant to. What it does not do:
// it keeps every version unconditionally (no lock is enforced and no lifecycle rule removes anything), its lock report
// is a fixed default, it pages listings only as a test sets, and it models no provider's quirks or limits. Nothing here
// reaches a real storage service, so passing tests say nothing about how Backblaze or Amazon behave.
export const REGION = "eu-central-003";
export const BUCKET = "askrigor-offsite-synthetic";
export const WRITE_KEY = { id: "SYNTHWRITE0001", secret: "synthetic-write+/Secret00000001" };
export const READ_KEY = { id: "SYNTHREAD00001", secret: "synthetic-read+/Secret000000001" };

// payloadHash is the x-amz-content-sha256 header the request carried ("" when it carried none).
export type S3Request = { method: string; path: string; problem: string | null; payloadHash: string };
// The SHA-256 of an empty body, which every bodiless S3 request must send as its payload hash.
export const EMPTY_BODY_SHA256 = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";
// One version of a key, or a hide marker (S3's delete marker), with the time the bucket recorded it.
export type S3Version = { key: string; versionId: string; lastModified: number; body: Buffer | null };

// The current objects, as a plain listing sees them. set() adds a newer version and delete() adds a hide marker, as a
// PUT or a delete by name does in a versioned bucket; every earlier version stays in history.
export class VersionedObjects extends Map<string, Buffer> {
  history: S3Version[] = [];
  now: () => number = () => Date.now();
  // AWS version ids can also carry "+", which curl 8.14 to 8.18 sign wrongly in a query (curl issue 20543); a test that
  // means to send one turns this on.
  plusInVersionIds = false;
  private count = 0;
  private record(key: string, body: Buffer | null) {
    const last = this.history.at(-1)?.lastModified ?? 0;
    // Version ids carry "/" and "=", as AWS's do, so a client must encode them in a query.
    const versionId = `v${String(++this.count).padStart(4, "0")}${this.plusInVersionIds ? "+" : "."}`
      + `${randomBytes(3).toString("hex")}/Q=`;
    this.history.push({ key, versionId, lastModified: Math.max(this.now(), last + 1), body });
  }
  override set(key: string, value: Buffer): this {
    if (this.history !== undefined) this.record(key, value);
    return super.set(key, value);
  }
  override delete(key: string): boolean {
    this.record(key, null);
    return super.delete(key);
  }
  override clear(): void {
    this.history = [];
    super.clear();
  }
}

export type FakeS3 = {
  port: number;
  objects: VersionedObjects;
  requests: S3Request[];
  // The next matching request answers this status instead of being served.
  refuse: (method: string, keyPattern: RegExp, status: number) => void;
  // The next matching request (key, then "?" and the raw query if any) is served, a PUT stored, but its answer is cut:
  // status 200 and its headers arrive, then `keep` bytes of the body ("all": every byte) and the connection drops
  // short of the announced length, so curl ends with an exit other than 0 (18 or 56, by its version) after status 200.
  cut: (method: string, keyPattern: RegExp, keep: number | "all") => void;
  // Entries per page of a version listing (S3 allows up to 1000).
  versionPage: { size: number };
  // Keys per page of a current-object listing (ListObjectsV2).
  listPage: { size: number };
  // Answers without a Content-Length (chunked), as a server may.
  chunked: { enabled: boolean };
  // The Object Lock mode every version reports (null: none, answered with 404).
  lock: { mode: string | null };
  // Rewrites each version listing before it is sent, so a test can change its layout or damage an entry.
  versionLayout: { rewrite: (xml: string) => string };
  close: () => Promise<void>;
};

const sha256 = (value: Buffer | string) => createHash("sha256").update(value).digest("hex");
const hmac = (key: Buffer | string, value: string) => createHmac("sha256", key).update(value).digest();
// RFC 3986 encoding, once: every byte of the UTF-8 text except A-Z a-z 0-9 - . _ ~ as %XX in capitals.
const encode = (value: string) => encodeURIComponent(value)
  .replace(/[!'()*]/gu, (character) => "%" + character.charCodeAt(0).toString(16).toUpperCase());

// The query of a request as S3 reads it: split on "&", each part at its first "=", each name and value
// percent-decoded once ("+" stays a plus). Null when an escape is malformed.
export function queryParameters(rawQuery: string): Array<[string, string]> | null {
  if (rawQuery === "") return [];
  try {
    return rawQuery.split("&").map((part): [string, string] => {
      const at = part.indexOf("=");
      return at < 0 ? [decodeURIComponent(part), ""]
        : [decodeURIComponent(part.slice(0, at)), decodeURIComponent(part.slice(at + 1))];
    });
  } catch { return null; }
}
const byBytes = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
// The canonical query string of AWS Signature Version 4, rebuilt from the decoded parameters: each name and value
// encoded once, sorted by encoded name and then value, every name followed by "=".
export function canonicalQuery(parameters: Array<[string, string]>): string {
  return parameters.map(([name, value]) => [encode(name), encode(value)] as const)
    .sort(([a, x], [b, y]) => byBytes(a, b) || byBytes(x, y)).map(([name, value]) => `${name}=${value}`).join("&");
}

// A self-signed certificate for 127.0.0.1, so the scripts keep their HTTPS-only rule; curl trusts it via CURL_CA_BUNDLE.
export function makeCertificate(directory: string): { cert: string; key: string } {
  const cert = join(directory, "s3-cert.pem");
  const key = join(directory, "s3-key.pem");
  const made = spawnSync("openssl", ["req", "-x509", "-newkey", "ec", "-pkeyopt", "ec_paramgen_curve:prime256v1",
    "-nodes", "-days", "1", "-subj", "/CN=127.0.0.1", "-addext", "subjectAltName=IP:127.0.0.1", "-keyout", key,
    "-out", cert], { encoding: "utf8" });
  if (made.status !== 0) throw new Error("openssl could not make the test certificate: " + made.stderr);
  return { cert, key };
}

export function signatureProblem(method: string, url: URL, headers: Record<string, string | string[] | undefined>,
  body: Buffer, rawQuery = url.search.slice(1)): string | null {
  const match = /^AWS4-HMAC-SHA256 Credential=([^/]+)\/(\d{8})\/([^/]+)\/s3\/aws4_request, SignedHeaders=([a-z0-9;-]+), Signature=([0-9a-f]{64})$/u
    .exec(String(headers.authorization ?? ""));
  if (match === null) return "unsigned";
  const [, id, day, region, signed, signature] = match as unknown as [string, string, string, string, string, string];
  const key = id === WRITE_KEY.id ? WRITE_KEY : id === READ_KEY.id ? READ_KEY : null;
  if (key === null || region !== REGION) return "unknown credential";
  if ((key === WRITE_KEY) !== (method === "PUT")) return "key not allowed";
  // S3 requires this header on every signed request, a GET included; curl 7.87 and 7.88 do not add it to a GET.
  if (headers["x-amz-content-sha256"] === undefined) return "missing payload hash";
  const payload = String(headers["x-amz-content-sha256"]);
  if (payload !== sha256(body)) return "payload hash";
  if (!signed.split(";").includes("host") || !signed.split(";").includes("x-amz-content-sha256")) return "headers";
  const parameters = queryParameters(rawQuery);
  if (parameters === null) return "malformed query";
  const query = canonicalQuery(parameters);
  const canonical = [method, url.pathname, query,
    signed.split(";").map((name) => `${name}:${String(headers[name] ?? "").trim()}\n`).join(""), signed, payload].join("\n");
  const toSign = ["AWS4-HMAC-SHA256", String(headers["x-amz-date"]), `${day}/${region}/s3/aws4_request`, sha256(canonical)]
    .join("\n");
  const signing = hmac(hmac(hmac(hmac("AWS4" + key.secret, day), region), "s3"), "aws4_request");
  return createHmac("sha256", signing).update(toSign).digest("hex") === signature ? null : "signature";
}

const iso = (time: number) => new Date(time).toISOString();
// Text in an XML element, escaped as S3 escapes it.
const xml = (text: string) => text.replace(/&/gu, "&amp;").replace(/</gu, "&lt;").replace(/>/gu, "&gt;")
  .replace(/"/gu, "&quot;");

// The same XML with one tag per line and four spaces per level, the layout in which Backblaze's API page for S3 List
// Object Versions prints its example answer. An element that holds only text stays on one line.
export function indentXml(xml: string): string {
  const tokens = xml.match(/<[^>]+>|[^<]+/gu) ?? [];
  const lines: string[] = [];
  let depth = 0;
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index]!;
    if (token.startsWith("<?")) { lines.push(token); continue; }
    if (token.startsWith("</")) { depth -= 1; lines.push("    ".repeat(depth) + token); continue; }
    const next = tokens[index + 1] ?? "";
    const text = next.startsWith("<") ? "" : next;
    const close = text === "" ? next : tokens[index + 2] ?? "";
    if (close.startsWith("</")) {
      lines.push("    ".repeat(depth) + token + text + close);
      index += text === "" ? 1 : 2;
      continue;
    }
    lines.push("    ".repeat(depth) + token);
    depth += 1;
  }
  return lines.join("\n") + "\n";
}

// ListObjectVersions: keys in order, each key's versions newest first, resumed after the given key and version id.
function versionListing(objects: VersionedObjects, query: Map<string, string>, pageSize: number): string {
  const prefix = query.get("prefix") ?? "";
  const keyMarker = query.get("key-marker") ?? "";
  const versionMarker = query.get("version-id-marker") ?? "";
  const latest = new Map<string, string>();
  for (const version of objects.history) latest.set(version.key, version.versionId);
  const ordered = objects.history.filter(({ key }) => key.startsWith(prefix))
    .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : b.lastModified - a.lastModified));
  let start = 0;
  if (keyMarker !== "") {
    const after = versionMarker === ""
      ? ordered.findLastIndex(({ key }) => key <= keyMarker)
      : ordered.findIndex(({ key, versionId }) => key === keyMarker && versionId === versionMarker);
    start = after + 1;
  }
  const page = ordered.slice(start, start + pageSize);
  const truncated = start + pageSize < ordered.length;
  const last = page.at(-1);
  return `<?xml version="1.0" encoding="UTF-8"?><ListVersionsResult xmlns="http://s3.amazonaws.com/doc/2006-03-01/">`
    + `<Name>${BUCKET}</Name><Prefix>${xml(prefix)}</Prefix><KeyMarker>${xml(keyMarker)}</KeyMarker>`
    + `<VersionIdMarker>${xml(versionMarker)}</VersionIdMarker><MaxKeys>${pageSize}</MaxKeys><IsTruncated>${truncated}</IsTruncated>`
    + (truncated && last ? `<NextKeyMarker>${xml(last.key)}</NextKeyMarker>`
      + `<NextVersionIdMarker>${xml(last.versionId)}</NextVersionIdMarker>` : "")
    + page.map((version) => {
      const common = `<Key>${xml(version.key)}</Key><VersionId>${xml(version.versionId)}</VersionId>`
        + `<IsLatest>${latest.get(version.key) === version.versionId}</IsLatest><LastModified>${iso(version.lastModified)}</LastModified>`;
      return version.body === null
        ? `<DeleteMarker>${common}<Owner><ID>synthetic</ID></Owner></DeleteMarker>`
        : `<Version>${common}<ETag>&quot;${createHash("md5").update(version.body).digest("hex")}&quot;</ETag>`
          + `<Size>${version.body.length}</Size><StorageClass>STANDARD</StorageClass></Version>`;
    }).join("") + "</ListVersionsResult>";
}

export async function startFakeS3(certificate: { cert: string; key: string }): Promise<FakeS3> {
  const objects = new VersionedObjects();
  const versionPage = { size: 1000 };
  const listPage = { size: 1000 };
  const chunked = { enabled: false };
  const lock: { mode: string | null } = { mode: "GOVERNANCE" };
  const versionLayout = { rewrite: (xml: string) => xml };
  const requests: S3Request[] = [];
  const refusals: Array<{ method: string; keyPattern: RegExp; status: number }> = [];
  const cuts: Array<{ method: string; keyPattern: RegExp; keep: number | "all" }> = [];
  const server: Server = createServer({ cert: readFileSync(certificate.cert), key: readFileSync(certificate.key) },
    (request, response) => {
      const chunks: Buffer[] = [];
      request.on("data", (chunk: Buffer) => chunks.push(chunk));
      request.on("end", () => {
        const body = Buffer.concat(chunks);
        const method = request.method ?? "";
        const url = new URL(request.url ?? "/", "https://127.0.0.1");
        // The query exactly as sent, before any URL parser can normalize it.
        const rawQuery = (request.url ?? "").split("?").slice(1).join("?");
        const problem = signatureProblem(method, url, request.headers, body, rawQuery);
        const query = new Map(queryParameters(rawQuery) ?? []);
        requests.push({ method, path: request.url ?? "", problem,
          payloadHash: String(request.headers["x-amz-content-sha256"] ?? "") });
        const key = url.pathname.startsWith(`/${BUCKET}`) ? decodeURIComponent(url.pathname.slice(BUCKET.length + 2)) : null;
        const [status, answer] = serve(method, key, query, body, problem, request.headers["content-md5"]);
        const cut = status === 200 && key !== null ? cuts.findIndex((rule) => rule.method === method
          && rule.keyPattern.test(key + (rawQuery === "" ? "" : "?" + rawQuery))) : -1;
        if (cut < 0 && chunked.enabled && answer.length > 1) {
          // Without a Content-Length: the body comes in chunks, so curl learns its size only as it arrives.
          response.writeHead(status, { "transfer-encoding": "chunked" });
          response.write(answer.subarray(0, 1));
          response.end(answer.subarray(1));
          return;
        }
        if (cut < 0) { response.writeHead(status, answer.length > 0 ? { "content-type": "application/xml" } : {}).end(answer); return; }
        // The status line and headers arrive, then the connection drops short of the length they announced.
        const { keep } = cuts.splice(cut, 1)[0]!;
        const sent = answer.subarray(0, keep === "all" ? answer.length : keep);
        response.writeHead(200, { "content-length": String(answer.length + 64) });
        response.write(sent, () => { response.socket?.destroy(); });
      });
    });
  // One request's answer: [HTTP status, body].
  function serve(method: string, key: string | null, query: Map<string, string>, body: Buffer, problem: string | null,
    md5: string | string[] | undefined): [number, Buffer] {
    const none = Buffer.alloc(0);
    if (problem !== null) return [403, none];
    if (key === null) return [404, none];
    const refusal = refusals.findIndex((rule) => rule.method === method && rule.keyPattern.test(key));
    if (refusal >= 0) return [refusals.splice(refusal, 1)[0]!.status, none];
    if (method === "PUT") {
      if (md5 !== createHash("md5").update(body).digest("base64")) return [400, none];
      objects.set(key, body);
      return [200, none];
    }
    if (key === "" && query.get("list-type") === "2") {
      // ListObjectsV2: current keys in order, listPage.size per page, resumed from an opaque continuation token.
      const prefix = query.get("prefix") ?? "";
      const listed = [...objects.keys()].filter((name) => name.startsWith(prefix)).sort();
      const token = query.get("continuation-token");
      // Tokens carry "/" and "=", as Amazon's do, so a client must encode them.
      const after = token === undefined ? "" : Buffer.from(token.replace(/^t\/|=$/gu, ""), "base64url").toString();
      const start = token === undefined ? 0 : listed.findIndex((name) => name > after);
      const page = start < 0 ? [] : listed.slice(start, start + listPage.size);
      const truncated = start >= 0 && start + listPage.size < listed.length;
      return [200, Buffer.from(`<?xml version="1.0" encoding="UTF-8"?>`
        + `<ListBucketResult xmlns="http://s3.amazonaws.com/doc/2006-03-01/"><Name>${BUCKET}</Name>`
        + `<Prefix>${xml(prefix)}</Prefix><KeyCount>${page.length}</KeyCount><MaxKeys>${listPage.size}</MaxKeys>`
        + `<IsTruncated>${truncated}</IsTruncated>`
        + (truncated ? `<NextContinuationToken>t/${Buffer.from(page.at(-1)!).toString("base64url")}=</NextContinuationToken>` : "")
        + page.map((name) => `<Contents><Key>${xml(name)}</Key></Contents>`).join("") + "</ListBucketResult>")];
    }
    if (key === "" && query.has("versions")) {
      return [200, Buffer.from(versionLayout.rewrite(versionListing(objects, query, versionPage.size)))];
    }
    const versionId = query.get("versionId");
    if (query.has("retention") && versionId !== undefined) {
      // GetObjectRetention: the bucket's default lock, Governance for 11 days from the upload, or none (404).
      const version = objects.history.find((entry) => entry.key === key && entry.versionId === versionId);
      if (version === undefined) return [404, none];
      if (version.body === null) return [405, none];
      if (lock.mode === null) return [404, none];
      return [200, Buffer.from(`<?xml version="1.0" encoding="UTF-8"?>`
        + `<Retention xmlns="http://s3.amazonaws.com/doc/2006-03-01/"><Mode>${lock.mode}</Mode>`
        + `<RetainUntilDate>${iso(version.lastModified + 11 * 86_400_000)}</RetainUntilDate></Retention>`)];
    }
    if (versionId !== undefined) {
      const version = objects.history.find((entry) => entry.key === key && entry.versionId === versionId);
      if (version === undefined) return [404, none];
      // S3 answers a GET of a hide marker's version with 405 Method Not Allowed.
      if (version.body === null) return [405, none];
      return [200, version.body];
    }
    const object = objects.get(key);
    return object === undefined ? [404, none] : [200, object];
  }
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return {
    port: (server.address() as AddressInfo).port,
    objects,
    requests,
    versionPage,
    listPage,
    chunked,
    lock,
    versionLayout,
    refuse: (method, keyPattern, status) => { refusals.push({ method, keyPattern, status }); },
    cut: (method, keyPattern, keep) => { cuts.push({ method, keyPattern, keep }); },
    close: () => new Promise<void>((resolve) => { server.close(() => resolve()); }),
  };
}

export type Run = { status: number | null; stdout: string; stderr: string };
// Asynchronous, so the fake bucket in this process can answer while the script runs.
export function runScript(script: string, args: string[], env: NodeJS.ProcessEnv): Promise<Run> {
  return new Promise((resolve, reject) => {
    const child = spawn("bash", [script, ...args], { env, stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk: Buffer) => { stdout += chunk.toString("utf8"); });
    child.stderr.on("data", (chunk: Buffer) => { stderr += chunk.toString("utf8"); });
    child.on("error", reject);
    child.on("close", (status) => resolve({ status, stdout, stderr }));
  });
}

// The environment a script sees: no proxy, no inherited systemd paths, and curl trusting only the test certificate.
export function scriptEnvironment(extra: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env };
  for (const name of ["HTTPS_PROXY", "https_proxy", "HTTP_PROXY", "http_proxy", "ALL_PROXY", "all_proxy", "NO_PROXY",
    "no_proxy", "STATE_DIRECTORY", "CREDENTIALS_DIRECTORY", "RUNTIME_DIRECTORY", "COMPOSE_PROJECT_NAME", "PGHOST",
    "PGPORT", "PGUSER", "PGPASSWORD", "PGDATABASE", "SSL_CERT_FILE", "SSL_CERT_DIR"]) delete env[name];
  return { ...env, LC_ALL: "C", ...extra };
}

export function credentialFile(port: number, key: { id: string; secret: string }): string {
  return [`endpoint=https://127.0.0.1:${port}`, `region=${REGION}`, `bucket=${BUCKET}`, `access_key_id=${key.id}`,
    `secret_access_key=${key.secret}`, ""].join("\n");
}

export const toolPath = (name: string) => {
  const found = spawnSync("sh", ["-c", `command -v ${name}`], { encoding: "utf8" }).stdout.trim();
  if (found === "") throw new Error(`${name} is not installed`);
  return found;
};
