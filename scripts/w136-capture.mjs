import { createServer } from "node:http";
import { createHash } from "node:crypto";
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, sep, extname } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const root = resolve(process.argv[2]);
const output = resolve(process.argv[3] || "/tmp/w136-pictures");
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
  const pages = ["auth0-with-learning", "auth0-without-learning", "gemini-with-learning", "gemini-without-learning", "account-with-choices", "account-default"];
  const manifest = [];
  for (const width of [375, 1280]) {
    await send("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: false });
    for (const name of pages) {
      if(width===1280&&!name.startsWith("account")) continue;
      const url = origin + "/" + name + ".html";
      await send("Page.navigate", { url });
      let ready = false;
      for (let i = 0; i < 100; i++) {
        await sleep(100);
        try { ready = await evaluate("location.href === " + JSON.stringify(url) + " && document.readyState === 'complete'"); } catch {}
        if (ready) break;
      }
      if (!ready) throw Error("Page did not load: " + name);
      await evaluate("document.fonts.ready.then(() => true)");
      const geometry = await evaluate("({ width: innerWidth, scrollWidth: document.documentElement.scrollWidth, height: innerHeight, pageHeight: document.documentElement.scrollHeight, headings: Array.from(document.querySelectorAll('main h1, main h2, main h3'), e=>e.textContent.trim()), boxes:Array.from(document.querySelectorAll('input[type=checkbox]'), e=>({name:e.name, checked:e.checked})) })");
      if (geometry.width !== width) throw Error("Unexpected viewport: " + JSON.stringify(geometry));
      if (!name.startsWith("account")) {
        if(geometry.boxes.some(box=>box.checked)) throw Error("A sign-in box starts checked");
        const expected=name.endsWith("with-learning")?2:1;
        if(geometry.boxes.length!==expected) throw Error("Wrong sign-in checkbox count: "+JSON.stringify(geometry));
      }
      const clip={x:0,y:0,width,height:geometry.pageHeight,scale:1};
      const { data } = await send("Page.captureScreenshot", { format: "jpeg", quality: 72, captureBeyondViewport:true, clip });
      const bytes = Buffer.from(data,"base64"), file=width+"-"+name+".jpg";
      writeFileSync(join(output,file),bytes);
      manifest.push({file,...geometry,sha256:createHash("sha256").update(bytes).digest("hex")});
    }
  }
  writeFileSync(join(output, "manifest.json"), JSON.stringify({ kind: "synthetic rendered sign-in and account pages; no actual sign-in, service or providers", commit: process.env.GITHUB_SHA || null, images: manifest }, null, 2) + "\n");
  // The hosted runner needs no additional action or package. Log only public
  // static image bytes in numbered bounded lines for the review receipt.
  for (const { file } of manifest) {
    const encoded = readFileSync(join(output, file)).toString("base64");
    for (let i = 0; i < encoded.length; i += 12000)
      console.log("W136_PICTURE " + file + " " + (i / 12000) + " " + encoded.slice(i, i + 12000));
  }
  console.log("W136_MANIFEST " + Buffer.from(readFileSync(join(output, "manifest.json"))).toString("base64"));
  console.log("Captured " + manifest.length + " synthetic page pictures at 375 and 1280 CSS pixels.");
} finally {
  ws?.close();
  if (chrome.exitCode === null && !launchError) {
    chrome.kill();
    await Promise.race([new Promise((resolve) => chrome.once("exit", resolve)), sleep(3000)]);
  }
  await new Promise((resolve) => server.close(resolve));
  rmSync(profile, { recursive: true, force: true });
}
