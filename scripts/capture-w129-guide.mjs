import { createServer } from "node:http";
import { createHash } from "node:crypto";
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, sep, extname } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const root = resolve("site");
const output = resolve(process.argv[2] || "/tmp/askrigor-static-site-preview");
const profile = mkdtempSync(join(tmpdir(), "askrigor-preview-"));
mkdirSync(output, { recursive: true });
const types = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".png": "image/png" };
const server = createServer((request, response) => {
  // Only files already in the static checkout, never the research server.
  const path = resolve(root, "." + decodeURIComponent(new URL(request.url, "http://127.0.0.1").pathname));
  response.setHeader("Content-Security-Policy", "default-src 'none'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'");
  if (path === join(root, "atlas/users.svg")) {
    response.setHeader("Content-Type", "image/svg+xml");
    return response.end('<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>');
  }
  if (path !== root && !path.startsWith(root + sep)) { response.writeHead(404); return response.end(); }
  const file = existsSync(path) && statSync(path).isDirectory() ? join(path, "index.html") : path;
  if (!existsSync(file) || !statSync(file).isFile()) { response.writeHead(404); return response.end(); }
  response.setHeader("Content-Type", types[extname(file)] || "application/octet-stream");
  response.end(readFileSync(file));
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const origin = "http://127.0.0.1:" + server.address().port;
const chrome = spawn(process.env.CHROME_BIN || "google-chrome", [
  "--headless", "--no-sandbox", "--disable-dev-shm-usage", "--disable-background-networking",
  "--disable-component-update", "--disable-extensions", "--no-first-run", "--no-default-browser-check",
  "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1",
  "--remote-debugging-port=0", "--user-data-dir=" + profile, "about:blank",
], { stdio: ["ignore", "ignore", "inherit"] });
let launchError;
chrome.on("error", (error) => { launchError = error; });
let ws;
try {
  const active = join(profile, "DevToolsActivePort");
  for (let i = 0; !existsSync(active) && i < 100; i++) {
    if (launchError) throw launchError;
    if (chrome.exitCode !== null) throw Error("Chrome exited before DevTools started");
    await sleep(100);
  }
  const port = readFileSync(active, "utf8").split("\n")[0];
  const target = await (await fetch("http://127.0.0.1:" + port + "/json/new?about:blank", { method: "PUT" })).json();
  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.addEventListener("open", resolve, { once: true }); ws.addEventListener("error", reject, { once: true }); });
  let id = 0;
  const pending = new Map();
  ws.addEventListener("message", (event) => {
    const data = JSON.parse(event.data);
    if (!pending.has(data.id)) return;
    const [ok, bad] = pending.get(data.id); pending.delete(data.id);
    if (data.error) bad(Error(JSON.stringify(data.error))); else ok(data.result);
  });
  const send = (method, params = {}) => new Promise((ok, bad) => {
    const key = ++id;
    pending.set(key, [ok, bad]);
    ws.send(JSON.stringify({ id: key, method, params }));
    setTimeout(() => { if (pending.delete(key)) bad(Error("DevTools timeout: " + method)); }, 15000).unref();
  });
  await send("Page.enable");
  const evaluate = async (expression) => {
    const result = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) throw Error(JSON.stringify(result.exceptionDetails));
    return result.result.value;
  };
  const pages = ["test-it-yourself/"];
  const manifest = [];
  for (const width of [375, 1280]) {
    await send("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: false });
    for (const path of pages) {
      const url = origin + "/" + path;
      await send("Page.navigate", { url });
      let ready = false;
      for (let i = 0; i < 100; i++) {
        await sleep(100);
        try { ready = await evaluate("location.href === " + JSON.stringify(url) + " && document.readyState === 'complete'"); } catch {}
        if (ready) break;
      }
      if (!ready) throw Error("Page did not load: " + path);
      await evaluate("document.fonts.ready.then(() => true)");
      const geometry = await evaluate("({ width: innerWidth, clientWidth: document.documentElement.clientWidth, scrollWidth: document.documentElement.scrollWidth, tableRight: document.querySelector('table').getBoundingClientRect().right, tableLeft: document.querySelector('table').getBoundingClientRect().left, height: innerHeight, pageHeight: document.documentElement.scrollHeight })");
      if (geometry.width !== width) throw Error("Unexpected viewport: " + JSON.stringify(geometry));
      const capture = async (name, clip) => {
        const { data } = await send("Page.captureScreenshot", { format: "jpeg", quality: 75, captureBeyondViewport: !!clip, ...(clip ? { clip } : {}) });
        const bytes = Buffer.from(data, "base64");
        writeFileSync(join(output, name), bytes);
        manifest.push({ file: name, path: "/" + path, ...geometry, clip: clip || null, sha256: createHash("sha256").update(bytes).digest("hex") });
      };
      const name = path.replace(/\/$/, "").replaceAll("/", "-") || "home";
      await capture(width + "-" + name + ".jpg");
      const clip = await evaluate("(() => { const table=document.querySelector('table'); const safety=document.querySelector('.self-test-safety'); const top=table.getBoundingClientRect().top; return {x:0,y:Math.floor(top),width:innerWidth,height:Math.ceil(safety.getBoundingClientRect().bottom-top),scale:1}; })()");
      await capture(width + "-table-and-safety.jpg", clip);
      const stepsClip = await evaluate("(() => { const start=document.querySelector('#self-test-steps'); const end=document.querySelector('#self-test-sources'); const top=start.getBoundingClientRect().top; return {x:0,y:Math.floor(top),width:innerWidth,height:Math.ceil(end.getBoundingClientRect().top-top),scale:1}; })()");
      await capture(width + "-steps-and-result.jpg", stepsClip);
      const last = await evaluate("(() => { const source=document.querySelector('#self-test-sources'); const top=source.getBoundingClientRect().top; return {x:0,y:Math.floor(top),width:innerWidth,height:Math.ceil(document.querySelector('#note-4').getBoundingClientRect().bottom-top),scale:1}; })()");
      await capture(width + "-source-notes.jpg", last);
      const anchors = await evaluate("Array.from(document.querySelectorAll('.self-test-ref,.self-test-back')).every(a=>document.getElementById(a.hash.slice(1)))");
      if (!anchors || geometry.scrollWidth > geometry.clientWidth || geometry.tableLeft < 0 || geometry.tableRight > geometry.clientWidth + 1) throw Error("Broken reference or horizontal overflow: " + JSON.stringify(geometry));
      await evaluate("document.querySelector('.self-test-ref').click()");
      if (!(await evaluate("location.hash === '#note-1'"))) throw Error("Footnote jump failed");
      await evaluate("document.querySelector('#note-1 .self-test-back').click()");
      if (!(await evaluate("location.hash === '#ref-1-1'"))) throw Error("Return jump failed");
      if (geometry.scrollWidth > width) console.warn("Horizontal overflow:", path, width, geometry.scrollWidth);
    }
  }
  writeFileSync(join(output, "manifest.json"), JSON.stringify({ kind: "static checkout only; no live server or providers", commit: process.env.GITHUB_SHA || null, images: manifest }, null, 2) + "\n");
  // The hosted runner needs no additional action or package. Log only public
  // static image bytes in numbered bounded lines for the review receipt.
  for (const { file } of manifest) {
    const encoded = readFileSync(join(output, file)).toString("base64");
    for (let i = 0; i < encoded.length; i += 12000)
      console.log("W129_PICTURE " + file + " " + (i / 12000) + " " + encoded.slice(i, i + 12000));
  }
  console.log("W129_MANIFEST " + Buffer.from(readFileSync(join(output, "manifest.json"))).toString("base64"));
  console.log("Captured " + manifest.length + " static page pictures at 375 and 1280 CSS pixels.");
} finally {
  ws?.close();
  if (chrome.exitCode === null && !launchError) {
    chrome.kill();
    await Promise.race([new Promise((resolve) => chrome.once("exit", resolve)), sleep(3000)]);
  }
  await new Promise((resolve) => server.close(resolve));
  rmSync(profile, { recursive: true, force: true });
}
