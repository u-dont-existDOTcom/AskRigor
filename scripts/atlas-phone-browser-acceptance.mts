/** W71: run with CHROMIUM=/path/to/chromium npx tsx scripts/atlas-phone-browser-acceptance.mts.
 * A real local browser, no package, provider, network resource or persistent browser profile. */
import { spawn } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { ATLAS_READER_CSS, renderAtlasFinding } from "../apps/research-mcp/src/atlas/pages.js";
import type { AtlasReaderText } from "../apps/research-mcp/src/atlas/reader-texts.js";
import { personFinding } from "../tests/helpers/atlas-person-fixtures.js";
import { atlasReaderRefreshScenario } from "../tests/helpers/atlas-reader-refresh-scenario.js";

const executable = process.env.CHROMIUM;
if (!executable) throw new Error("Set CHROMIUM to the existing local Chromium executable.");
const dir = await mkdtemp(join(tmpdir(), "atlas-phone-"));
const chrome = spawn(executable, ["--headless", "--disable-gpu", "--no-sandbox", "--no-first-run",
  "--remote-debugging-port=0", "--user-data-dir=" + join(dir, "profile"), "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
const failures: string[] = [];
const check = (pass: unknown, message: string) => { if (!pass) failures.push(message); };
let socket: WebSocket | undefined;
try {
  const endpoint = await new Promise<string>((resolve, reject) => {
    let stderr = "";
    const timer = setTimeout(() => reject(Error("Chromium did not start")), 15_000);
    chrome.stderr.on("data", chunk => {
      stderr += String(chunk);
      const match = /DevTools listening on (ws:\/\/[^\s]+)/u.exec(stderr);
      if (match) { clearTimeout(timer); resolve(match[1]!); }
    });
    chrome.once("error", error => { clearTimeout(timer); reject(error); });
    chrome.once("exit", () => { clearTimeout(timer); reject(Error("Chromium exited")); });
  });
  const origin = endpoint.replace(/^ws:/u, "http:").split("/devtools/")[0];
  const targets = await (await fetch(origin + "/json/list")).json() as Array<{ type: string; webSocketDebuggerUrl: string }>;
  socket = new WebSocket(targets.find(target => target.type === "page")!.webSocketDebuggerUrl);
  await new Promise<void>((resolve, reject) => {
    socket!.addEventListener("open", () => resolve(), { once: true });
    socket!.addEventListener("error", reject, { once: true });
  });
  let id = 0;
  const pending = new Map<number, { resolve: (value: any) => void; reject: (error: Error) => void }>();
  const events = new Map<string, () => void>();
  socket.addEventListener("message", event => {
    const message = JSON.parse(String(event.data));
    if (message.id) {
      const waiter = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) waiter?.reject(Error(JSON.stringify(message.error)));
      else waiter?.resolve(message.result);
    } else if (events.has(message.method)) {
      events.get(message.method)!();
      events.delete(message.method);
    }
  });
  const call = (method: string, params: object = {}) => new Promise<any>((resolve, reject) => {
    pending.set(++id, { resolve, reject });
    socket!.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async (expression: string) => {
    const result = await call("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) throw Error(JSON.stringify(result.exceptionDetails));
    return result.result.value;
  };
  await call("Page.enable");
  await call("Runtime.enable");
  await call("Network.enable");
  await call("Network.setBlockedURLs", { urls: ["http://*", "https://*"] });
  const size = (width: number, height = 667) => call("Emulation.setDeviceMetricsOverride",
    { width, height, deviceScaleFactor: 1, mobile: width < 640, screenWidth: width, screenHeight: height });
  let count = 0;
  const open = async (body: string, css = ATLAS_READER_CSS) => {
    const file = join(dir, `${++count}.html`);
    await writeFile(file, body.replace(/<link[^>]*stylesheet[^>]*>/u, `<style>${css}</style>`));
    const loaded = new Promise<void>(resolve => events.set("Page.loadEventFired", resolve));
    await call("Page.navigate", { url: pathToFileURL(file).href });
    await loaded;
    await evaluate("document.fonts.ready.then(() => true)");
  };
  const measure = () => evaluate(`(() => {
    const visible = e => !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility === "visible";
    const rect = e => { if (!visible(e)) return null; const r = e.getBoundingClientRect(); return {top:r.top,bottom:r.bottom,height:r.height,right:r.right,left:r.left}; };
    const crisis = [...document.querySelectorAll('header a[href="#help"]')].filter(visible);
    const menu = document.querySelector('.phone-menu');
    const one = s => [...document.querySelectorAll(s)].filter(visible).map(rect);
    const targets = [...document.querySelectorAll('.phone-header a,.phone-menu summary,.phone-menu input,.phone-menu button')].filter(visible);
    return {width:document.documentElement.scrollWidth, viewport:innerWidth, header:rect(document.querySelector('header')),
      title:rect(document.querySelector('h1')), status:rect(document.querySelector('.label-line,.status')),
      big:rect(document.querySelector('.big-line')), cue:rect(document.querySelector('.big-line .cue')),
      scope:rect(document.querySelector('.certainty-scope')), grade:rect(document.querySelector('.certainty-scope strong')),
      glance:rect(document.querySelector('.glance')), question:one('.question'), crumbs:one('.breadcrumbs'), jumps:one('.jump-links'),
      crisis:crisis.map(rect), menu:rect(menu?.querySelector('summary')), open:menu?.open ?? null,
      targetHeights:targets.map(e=>rect(e).height), hasScript:!!document.querySelector('script')};
  })()`);
  const text: AtlasReaderText = {
    title: "One small invented trial: a long treatment name modestly reduced Velmor flare symptoms",
    question: "Does invented zentarine improve symptoms in adults with fictional Velmor syndrome, compared with an inactive tablet?",
    howMuchLine: "After three months, 60 in 100 on invented zentarine reported no flares, against 17 in 100 on the inactive tablet",
    howMuch: "The fictional result does not establish a benefit beyond this trial.",
    howSureWhy: "One invented trial, uncertainty remains.", who: "Invented adults.", studied: "A fictional trial.",
    means: "The trial reported a difference, not a general result.", wouldChange: "An invented replication.",
    numbersFrom: ["doi:10.5555/synthetic.1"], written: "2026-12-01", checkedBy: "Invented fixture.",
  };
  const source = { title: "Invented paper", year: 2026, identifiers: [{ scheme: "doi", value: "10.5555/synthetic.1" }] };
  const cases = [
    ["long title", { kind: "checked", atlasNumber: "F-971001", checkedOn: "2026-12-24" }],
    ["lead", { kind: "lead", atlasNumber: "F-971002", checkedOn: "2026-12-24" }],
    ["unreviewed", { kind: "unreviewed" }],
  ] as const;
  const scope = "the invented trial cannot establish that the treatment prevents flares";
  const rendered = [false, true].flatMap(scoped => cases.map(([name, status]) => ({
    name: scoped ? name + " with object" : name, scoped, body: renderAtlasFinding({
      finding: personFinding({ publicationNumber: "P-971001", status, reader: scoped ? { ...text, sureOf: scope } : text, sources: [source],
        topic: { key: "invented", label: "An invented long topic name for a narrow phone screen" } }),
      siblings: [], participation: null, readerLayout: true,
    }) })));
  for (const width of [375, 320]) {
    await size(width);
    for (const {name, body, scoped} of rendered) {
      await open(body);
      const m = await measure();
      const label = `${name} at ${width}`;
      console.log(label, JSON.stringify(m));
      check(m.width <= width && m.viewport === width, `${label}: horizontal overflow`);
      check(m.header?.bottom <= 80 && m.menu && m.open === false, `${label}: compact closed menu`);
      check(m.crisis.length === 1 && m.crisis[0].bottom <= 667 && m.crisis[0].height >= 44, `${label}: crisis visible and tappable`);
      if (!process.argv.includes("--header-only")) {
        check(m.title && m.status && m.big && m.title.bottom <= m.status.top && m.status.bottom <= m.big.top &&
          m.big.bottom <= 667 && (scoped ? m.scope && m.grade && m.grade.bottom <= 667 && !m.cue && m.scope.top >= m.big.bottom : m.cue),
          `${label}: headline, full status and big line with scoped certainty after result or old cue`);
        if (scoped) {
          const ax = await call("Accessibility.getFullAXTree");
          const names = ax.nodes.filter((n: any) => !n.ignored && n.role?.value === "StaticText").map((n: any) => n.name?.value ?? "");
          const resultIndex = names.findIndex((name: string) => name.includes("60 in 100 on invented zentarine"));
          const scopeIndex = names.findIndex((name: string) => name.includes("How sure are we that " + scope));
          check(resultIndex !== -1 && scopeIndex > resultIndex, `${label}: accessibility tree reads result before named rating`);
        }
      }
      if (!process.argv.includes("--header-only")) check([m.question, m.crumbs, m.jumps].every(list => list.length === 1 && list[0].top >= m.glance.bottom),
        `${label}: exactly one visible question, breadcrumb and jump list after the glance`);
      check(!m.hasScript && m.targetHeights.every((height: number) => height >= 44), `${label}: controls >=44px; no scripts`);
    }
  }
  const key = async (key: string, code: string, virtualKey: number) => {
    const text = key === "Enter" ? "\r" : key === " " ? " " : undefined;
    await call("Input.dispatchKeyEvent", { type: text === undefined ? "rawKeyDown" : "keyDown", key, code,
      text, unmodifiedText: text, windowsVirtualKeyCode: virtualKey, nativeVirtualKeyCode: virtualKey });
    await call("Input.dispatchKeyEvent", { type: "keyUp", key, code, windowsVirtualKeyCode: virtualKey, nativeVirtualKeyCode: virtualKey });
    await evaluate("new Promise(resolve => requestAnimationFrame(() => resolve(true)))");
  };
  const next = async () => { await key("Tab", "Tab", 9); return evaluate("document.activeElement?.textContent?.trim()"); };
  for (const width of [375, 320]) {
    await size(width);
    await open(rendered[1]!.body);
    const initial: string[] = [];
    for (let i = 0; i < 4; i++) initial.push(await next());
    check(initial.join("|") === "Skip to content|AskRigor Atlas|Crisis help|Menu", `closed menu keyboard order: ${initial.join("|")}`);
    if (await evaluate("document.activeElement?.matches('.phone-menu summary')")) {
      await key("Enter", "Enter", 13);
      check(await evaluate("document.querySelector('.phone-menu').open"), "Enter opens menu");
      const ax = await call("Accessibility.getFullAXTree");
      const names = ax.nodes.filter((n: any) => !n.ignored).map((n: any) => [n.role?.value,n.name?.value]);
      check(names.some(([role,name]: string[]) => role === "link" && name === "Atlas home") &&
        names.some(([role,name]: string[]) => (role === "searchbox" || role === "textbox") && name === "Search findings"),
      "open menu exposes navigation and labelled search to accessibility tree");
      const m = await measure();
      check(m.width <= width && m.targetHeights.every((h: number) => h >= 44), "open menu fits; targets >=44px");
      const focused = [];
      for (let i = 0; i < 15; i++) {
        await key("Tab", "Tab", 9);
        focused.push(await evaluate("document.activeElement?.id || document.activeElement?.textContent?.trim()"));
      }
      check(focused.includes("atlas-phone-query") && focused.includes("Search") && focused.includes("All findings"), "keyboard reaches links, search input and button");
      // Close by Space and confirm collapsed descendants leave the accessibility tree.
      await evaluate("document.querySelector('.phone-menu summary').focus()");
      await key(" ", "Space", 32);
      check(await evaluate("!document.querySelector('.phone-menu').open"), "Space closes menu");
      const closed = await call("Accessibility.getFullAXTree");
      check(!closed.nodes.some((n: any) => !n.ignored && n.name?.value === "Search findings"), "closed menu hides search from accessibility tree");
    } else failures.push("menu summary cannot be reached by keyboard");
  }
  await size(375);
  // Real HTTP-dispatch fixture: every reader HTML page family has the shared visible header.
  const responses = await atlasReaderRefreshScenario(true, true);
  const css = responses["public /atlas/atlas.css"]!.body;
  let familyCount = 0;
  for (const [path, response] of Object.entries(responses)) {
    if (!response.body.startsWith("<!doctype html>")) continue;
    await open(response.body, css);
    const m = await measure();
    check(m.menu && m.open === false && m.crisis.length === 1 && m.crisis[0].bottom <= 667 &&
      m.header.bottom <= 80, `${path}: common reader phone header and visible crisis link`);
    familyCount++;
  }
  check(familyCount === 77, "all 77 HTML page responses exercised");
  // Wide header must remain expanded, without a duplicate focusable menu or help link.
  await size(1024, 768);
  await open(rendered[0]!.body);
  const wide = await measure();
  check(wide.menu === null && wide.crisis.length === 1 && wide.title && wide.big, "desktop has only original expanded navigation");
  check(wide.crumbs.length === 1 && wide.question.length === 1 && wide.jumps.length === 1 &&
    wide.crumbs[0].bottom <= wide.title.top && wide.question[0].bottom <= wide.title.top && wide.jumps[0].bottom <= wide.glance.top,
    "desktop retains question, breadcrumb and jump-list order");
  if (failures.length) throw Error(failures.join("\n"));
  console.log(`PASS: ${process.argv.includes("--header-only") ? "header only; " : ""}six invented findings (with and without certainty object) at 375 and 320, keyboard and accessibility, ${familyCount} HTTP-rendered Atlas pages, desktop header`);
} finally {
  socket?.close();
  chrome.kill();
  if (chrome.exitCode === null && chrome.signalCode === null) await new Promise<void>(resolve => chrome.once("exit", () => resolve()));
  await rm(dir, { recursive: true, force: true });
}
