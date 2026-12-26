import { spawn } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { expect, it } from "vitest";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { ATLAS_READER_CSS, atlasReaderLayout, atlasResearchRequests, renderAtlasFinding } from "../apps/research-mcp/src/atlas/pages.js";
import { readerTextProblems, type AtlasReaderText } from "../apps/research-mcp/src/atlas/reader-texts.js";
import { personFinding, ruleReply } from "./helpers/atlas-person-fixtures.js";
import { applyPersonClaims, parsePersonReply, personBundleOf, personDigestOf } from "../apps/research-mcp/src/atlas/person-claims.js";
import { renderResearchRequestDetail } from "../apps/research-mcp/src/atlas/research-requests-page.js";

// Hosted Ubuntu's existing Chrome, actual rendered HTML and CSS, file only. Every finding and figure is fictional.
// Capture the one-off review pictures in the W143 job log, not in the product or every future CI run.
it.skipIf(process.env.GITHUB_ACTIONS !== "true")("W143 native fold fits, reads, prints and toggles at phone and desktop widths", async () => {
  const dir = await mkdtemp(join(tmpdir(), "atlas-fold-browser-"));
  const chrome = spawn("google-chrome", ["--headless", "--disable-gpu", "--no-sandbox", "--disable-dev-shm-usage",
    "--disable-background-networking", "--disable-extensions", "--disable-sync", "--no-first-run", "--no-default-browser-check",
    "--host-resolver-rules=MAP * ~NOTFOUND", "--remote-debugging-port=0", "--user-data-dir=" + join(dir, "profile"), "about:blank"],
    { stdio: ["ignore", "ignore", "pipe"] });
  let socket: WebSocket | undefined;
  try {
    const endpoint = await new Promise<string>((resolve, reject) => {
      let stderr = "";
      const timer = setTimeout(() => reject(Error("Chrome did not start")), 15_000);
      chrome.stderr.on("data", chunk => {
        stderr += String(chunk);
        const match = /DevTools listening on (ws:\/\/[^\s]+)/u.exec(stderr);
        if (match) { clearTimeout(timer); resolve(match[1]!); }
      });
      chrome.once("error", error => { clearTimeout(timer); reject(error); });
      chrome.once("exit", () => { clearTimeout(timer); reject(Error("Chrome exited")); });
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
    const markedWarning = "Invented Medicines Company hid reports.";
    const render = (text: AtlasReaderText) => {
      const finding = personFinding({ publicationNumber: "P-971043", reader: text,
        status: { kind: "checked", atlasNumber: "F-971043", checkedOn: "2026-12-24" }, numbers: [], certainty: "low",
        officialWarnings: [{ lines: ["The invented regulator reports an interaction.", markedWarning],
          link: "https://example.org/invented-label", linkText: "Read the label", readLabel: true }],
        sources: [{ title: "Invented study", year: 2026, identifiers: [{ scheme: "doi", value: "10.5555/synthetic.1" }] },
          { title: "Second invented study", year: 2026, identifiers: [{ scheme: "doi", value: "10.5555/synthetic.2" }] }] });
      const bundle = personBundleOf(finding, []);
      const parsed = parsePersonReply(ruleReply(bundle, sentence => sentence === markedWarning
        ? "organization|coi|-|-|-|n|n|n|-|Invented Medicines Company" : undefined), finding, bundle);
      if (!parsed.ok) throw Error("W150 fixture person reading: " + parsed.problem);
      const now = new Date("2026-12-26T12:00:00Z");
      const guarded = applyPersonClaims(finding, { since:"2026-11-19T10:00:00Z", now, removals:[], removedNames:[],
        reading:{publicationNumber:finding.publicationNumber,digest:personDigestOf(finding),sentences:parsed.sentences,
          readAt:now.toISOString(),model:"synthetic fixture",attemptDigest:null,attempts:0,parked:false} });
      if (guarded?.reader === undefined) throw Error("W150 fixture lost the unrelated reader text");
      return atlasResearchRequests.run(true, () => renderAtlasFinding({finding:guarded,
        siblings:[],participation:null,readerLayout:true,traditionLabels:[{section:"tcm",tradition:"Invented traditional label."}]}));
    };
    const extra = "The first invented study followed 200 adults and found 8% fewer flares, with a range from 20% fewer to 5% more. The second followed 160 adults and found 15% fewer, with a range from 28% to 2% fewer.";
    const phrase = "The fictional study did not measure sleep or daily activities.";
    const text: AtlasReaderText = { title: "Two small invented studies suggest fewer Velmor flares",
      question: "Did the invented treatment help adults with fictional Velmor syndrome?",
      howMuchLine: "Flares were 8% fewer in one study and 15% fewer in the other; the true effect is uncertain.",
      howMuch: "One study recorded 8% fewer flares and the other 15% fewer. The ranges were wide, so these studies do not settle the question.",
      howSureWhy: "Both studies were small. Participants knew which group they were in, and the reports measure visits rather than how people felt.",
      who: "Adults with the invented condition. Neither study included children.",
      studied: "Two fictional trials that followed adults over time and compared their reported flares.",
      means: "The results suggest a possible benefit, but they do not establish how much the treatment helps in daily life.",
      wouldChange: "A larger trial, with groups assigned at random and neither patients nor researchers knowing which treatment was given.",
      more: [{ under: "Study results", text: extra }, { under: "Other outcomes", text: phrase }],
      numbersFrom: ["doi:10.5555/synthetic.1", "doi:10.5555/synthetic.2"], written: "2026-12-26", checkedBy: "Invented fixture, not research.",
      studies: { scale: "change in the rate of fictional flares", rows: [
        { name: "First invented study", source: "doi:10.5555/synthetic.1", design: "randomized", people: 200,
          results: [{ group: "Adults", finding: "lower", percent: -8, low: -20, high: 5 }] },
        { name: "Second invented study", source: "doi:10.5555/synthetic.2", design: "randomized", people: 160,
          results: [{ group: "Adults", finding: "lower", percent: -15, low: -28, high: -2 }] },
      ] } };
    const noFold = { ...text, more: undefined, means: `${text.means} ${extra} ${phrase}` };
    expect(readerTextProblems(text)).toEqual([]);
    expect(readerTextProblems(noFold)).toEqual([]);
    const files = { fold: join(dir, "fold.html"), plain: join(dir, "plain.html"), request: join(dir, "request.html") };
    const request = atlasReaderLayout.run(true, () => atlasResearchRequests.run(true, () => renderResearchRequestDetail({
      id:"RR-1001",proposal:{legacy:true,question:"Synthetic methods question",category:"methods",importance:"Test importance",
        gap:"Test gap",design:"Test design",limitations:"Test limits"},createdAt:"2026-12-26T12:00:00Z",reviewed:true,
      votes:0,voted:false,owned:false,progress:{inProgress:0,completed:0,paused:0},ownProgress:null,updates:[],comments:[]
    },0)));
    for (const [name, body] of [["fold", render(text)], ["plain", render(noFold)], ["request",request]] as const) {
      expect(body).not.toContain("<script");
      await writeFile(files[name], body.replace(/<link rel="stylesheet" href="[^"]+">/u, () => `<style>${ATLAS_READER_CSS}</style>`));
    }
    const open = async (file: string) => {
      const loaded = new Promise<void>(resolve => events.set("Page.loadEventFired", resolve));
      await call("Page.navigate", { url: pathToFileURL(file).href });
      await loaded;
      await evaluate("document.fonts.ready.then(() => true)");
    };
    const key = async (key: string, code: string, virtualKey: number) => {
      const text = key === "Enter" ? "\r" : key === " " ? " " : undefined;
      await call("Input.dispatchKeyEvent", { type: text === undefined ? "rawKeyDown" : "keyDown", key, code,
        text, unmodifiedText: text, windowsVirtualKeyCode: virtualKey, nativeVirtualKeyCode: virtualKey });
      await call("Input.dispatchKeyEvent", { type: "keyUp", key, code, windowsVirtualKeyCode: virtualKey, nativeVirtualKeyCode: virtualKey });
      await evaluate("new Promise(resolve => requestAnimationFrame(() => resolve(true)))");
    };
    const axNodes = async () => (await call("Accessibility.getFullAXTree")).nodes.filter((n: any) => !n.ignored);
    const picture = async (name: string, width: number) => {
      if (!["f18-w143", "gpt/f22-w150-sixth-join"].includes(process.env.GITHUB_HEAD_REF ?? "")) return;
      const height: number = await evaluate("document.documentElement.scrollHeight");
      const { data } = await call("Page.captureScreenshot", { format: "png", captureBeyondViewport: true,
        clip: { x: 0, y: 0, width, height, scale: 1 } });
      for (let offset = 0; offset < data.length; offset += 6000) {
        console.log(`W143_PICTURE ${name} ${offset / 6000} ${data.slice(offset, offset + 6000)}`);
      }
      console.log(`W143_PICTURE_END ${name} ${width}x${height} ${data.length}`);
    };
    for (const width of [375, 1280]) {
      await call("Emulation.setDeviceMetricsOverride", { width, height: width === 375 ? 812 : 900,
        deviceScaleFactor: 1, mobile: width === 375, screenWidth: width, screenHeight: width === 375 ? 812 : 900 });
      await open(files.fold);
      expect(await evaluate(`(() => { const f = document.querySelector('details.reader-more'); const summary = f.querySelector('summary');
        return [innerWidth, document.documentElement.scrollWidth <= innerWidth, f.open, summary.getBoundingClientRect().height >= 44,
          f.getBoundingClientRect().top >= document.querySelector('.glance').getBoundingClientRect().bottom,
          f.getBoundingClientRect().bottom <= document.querySelector('#studies').getBoundingClientRect().top]; })()`)).toEqual([width, true, false, true, true, true]);
      expect(await evaluate(`(() => { const warning = document.querySelectorAll('section.official-warnings');
        const fold = document.querySelector('details.reader-more');
        return [warning.length, warning[0].getBoundingClientRect().bottom <= fold.getBoundingClientRect().top,
          document.body.innerText.split('Invented traditional label.').length - 1,
          document.body.innerText.includes('Invented study'),
          warning[0].innerText.split('It might be false.').length - 1,
          warning[0].innerText.split('Invented Medicines Company hid reports.').length - 1,
          document.querySelectorAll('header a[href="/atlas/research-requests"]').length]; })()`)).toEqual([1, true, 1, true, 1, 1, 2]);
      // The existing responsive header has two mutually exclusive navigation copies.
      // Open its mobile menu to show exactly one request link at either width.
      expect(await evaluate(`(() => {
        const menu = document.querySelector('details.phone-menu');
        menu.open = innerWidth === 375;
        const links = Array.from(document.querySelectorAll('header a[href="/atlas/research-requests"]'));
        const visible = links.filter(a => a.getClientRects().length > 0).length;
        menu.open = false;
        return visible;
      })()`)).toBe(1);
      const closed = await axNodes();
      expect(closed.some((n: any) => n.name?.value === "More from the studies" && n.properties?.some((p: any) => p.name === "expanded" && p.value?.value === false))).toBe(true);
      expect(closed.some((n: any) => n.name?.value?.includes(phrase))).toBe(false);
      await picture(`${width}-closed`, width);
      await evaluate("document.querySelector('details.reader-more summary').focus()");
      expect(await evaluate("document.activeElement.matches('details.reader-more summary')")).toBe(true);
      await key("Enter", "Enter", 13);
      expect(await evaluate("document.querySelector('details.reader-more').open")).toBe(true);
      const expanded = await axNodes();
      expect(expanded.some((n: any) => n.name?.value?.includes(phrase))).toBe(true);
      expect(expanded.some((n: any) => n.name?.value === "What would change this")).toBe(true);
      expect(await evaluate("document.documentElement.scrollWidth <= innerWidth")).toBe(true);
      await evaluate("scrollTo(0, 0)");
      await picture(`${width}-open`, width);
      await key(" ", "Space", 32);
      expect(await evaluate("!document.querySelector('details.reader-more').open")).toBe(true);
      // Native find (no application handler); text must be found even though the details started closed.
      const found = await evaluate(`window.find(${JSON.stringify(phrase)})`);
      expect(found, "native window.find must find the closed study text").toBe(true);
      // window.find is Chrome's in-page search API, not the toolbar's find UI. It finds the
      // closed text here but does not promise to expand the details in headless Chrome.
      await evaluate("new Promise(resolve => requestAnimationFrame(() => resolve(true)))");
      const openedByFind = await evaluate("document.querySelector('details.reader-more').open");
      await open(files.plain);
      expect(await evaluate("!document.querySelector('details.reader-more') && !!document.querySelector('#change') && document.documentElement.scrollWidth <= innerWidth")).toBe(true);
      await picture(`${width}-no-fold`, width);
      await open(files.request);
      expect(await evaluate(`(() => [document.documentElement.scrollWidth <= innerWidth,
        document.querySelector('h1').textContent, document.body.innerText.includes('Research progress'),
        document.body.innerText.includes('A vote expresses interest, not evidence of an effect.')])()`))
        .toEqual([true,"Synthetic methods question",true,true]);
      await picture(`${width}-request`,width);
      console.log(`W143 browser ${width}: closed/open/no-fold fit; native keyboard and accessibility, find=${found}, opened by window.find=${openedByFind}`);
    }
    // Closed details must not silently lose study text in the printed copy.
    await open(files.fold);
    expect(await evaluate("!document.querySelector('details.reader-more').open")).toBe(true);
    const pdf = await call("Page.printToPDF", { printBackground: true });
    // Use the same locked PDF reader that AskRigor uses for full texts, not a new package
    // or a runner-specific executable. Check the actual printed PDF, not just screen CSS.
    const pdfjs = dirname(createRequire(import.meta.url).resolve("pdfjs-dist/package.json"));
    const loading = getDocument({ data: Uint8Array.from(Buffer.from(pdf.data, "base64")),
      standardFontDataUrl: join(pdfjs, "standard_fonts") + "/", cMapUrl: join(pdfjs, "cmaps") + "/",
      cMapPacked: true, verbosity: 0, stopAtErrors: true, useSystemFonts: false, useWasm: false });
    const document = await loading.promise;
    try {
      const pages: string[] = [];
      for (let number = 1; number <= document.numPages; number++) {
        const content = await (await document.getPage(number)).getTextContent();
        pages.push(content.items.map(item => "str" in item ? item.str : "").join(" "));
      }
      // Chrome's PDF text splits typographic ligatures into separate items (e.g. "fi ctional").
      // Compare the actual characters in order, independent of extraction's added whitespace.
      const letters = (value: string) => value.normalize("NFKC").replace(/\s+/gu, "");
      const printed = letters(pages.join(" "));
      for (const part of ["More from the studies", ...text.more!.flatMap(entry => [entry.under, entry.text]),
        "What would change this", text.wouldChange]) expect(printed).toContain(letters(part));
    } finally {
      await loading.destroy();
    }
    console.log("W143 print: closed fold label, body and change text present in extracted PDF text");
  } finally {
    socket?.close();
    const exited = new Promise<void>(resolve => { if (chrome.exitCode !== null) resolve(); else chrome.once("exit", () => resolve()); });
    chrome.kill();
    await Promise.race([exited, new Promise(resolve => setTimeout(resolve, 1000))]);
    await rm(dir, { recursive: true, force: true });
  }
}, 90_000);
