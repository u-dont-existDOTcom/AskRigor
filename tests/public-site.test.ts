import { cp, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { runInNewContext } from "node:vm";
import { describe, expect, it, vi } from "vitest";
import { validatePublicSite, validateRobots, validateWhatsNew } from "../scripts/validate-public-site.mts";

const rootFile = (file: string) =>
  pathToFileURL(resolve(fileURLToPath(new URL("../", import.meta.url)), file));

const pages = [
  ["site/index.html", "AskRigor | Evidence-first research retrieval", "https://askrigor.com/"],
  ["site/privacy/index.html", "Privacy | AskRigor", "https://askrigor.com/privacy"],
  ["site/terms/index.html", "Terms | AskRigor", "https://askrigor.com/terms"],
  ["site/support/index.html", "Support | AskRigor", "https://askrigor.com/support"],
  ["site/sign-in-help/index.html", "Sign-in help | AskRigor", "https://askrigor.com/sign-in-help"],
  ["site/how-to-research/index.html", "How to research | AskRigor", "https://askrigor.com/how-to-research"],
  ["site/test-it-yourself/index.html", "Testing a remedy on yourself: a fair test | AskRigor", "https://askrigor.com/test-it-yourself/"],
  ["site/how-well-it-works/index.html", "How well AskRigor catches errors | AskRigor", "https://askrigor.com/how-well-it-works"]
] as const;

const pageHtml = async (file: string) => readFile(rootFile(file), "utf8");

describe("AskRigor public site", () => {
  it("ships exactly twelve complete public pages", async () => {
    const result = await validatePublicSite(rootFile("site/"));
    expect(result.errors).toEqual([]);
    expect(result.pages).toBe(12);
    expect(result.internalLinks).toBeGreaterThanOrEqual(16);
  });

  it("keeps the public pages from promising a paper retraction lookup in the final check", async () => {
    // A literal English site-copy regression guard, not a test of the meaning of a sentence.
    // The final check checks statements the AI took back; the paper-status tool is separate.
    const check = String.raw`(?:\bfinal check\b|\bchecks the draft['’]s sources\b|\bchecks its sources\b|\bchecks reported sources\b)`;
    const retraction = String.raw`\bretractions?\b`;
    const misleading = new RegExp(`(?:${check}.{0,250}${retraction}|${retraction}.{0,250}${check})`, "iu");
    const draftCheck = "If your AI sends the draft, AskRigor checks its sources and sums and lists what it couldn't check.";
    const cases = [
      ["site/index.html", draftCheck],
      ["site/compare/index.html", draftCheck],
      ["site/compare/free-chatgpt/index.html", draftCheck],
      ["site/how-well-it-works/index.html",
        "declared calculations and harm searches, whether a statement your AI took back is still in the answer, and other required details"]
    ] as const;
    for (const [file, sentence] of cases) {
      expect(await pageHtml(file), file).toContain(sentence);
    }
    expect("Then it checks the draft's sources, sums and retractions and lists what it couldn't check.").toMatch(misleading);
    expect("The final check sees the draft. It checks reported sources and how they were read, declared calculations and harm searches, retractions and other required details.").toMatch(misleading);
    const files = (await readdir(rootFile("site/"), { recursive: true })).filter(file => file.endsWith(".html"));
    expect(files).toEqual(expect.arrayContaining(cases.map(([file]) => file.slice("site/".length))));
    for (const file of files) {
      const words = (await pageHtml("site/" + file)).replace(/<[^>]*>/gu, " ").replace(/\s+/gu, " ");
      expect(words, file).not.toMatch(misleading);
    }
  });

  it("shows no bracketed text such as a forgotten placeholder for the release day on any public page", async () => {
    const visible = (html: string) => html.replace(/<(script|style)\b[\s\S]*?<\/\1>/giu, " ").replace(/<[^<>]*>/gu, " ");
    // A numbered note such as [1] is fine; brackets around words are a placeholder.
    const bracketed = /\[[^[\]]*\p{L}[^[\]]*\]/u;
    expect(visible("<p>As one study found.<sup>[1]</sup></p>")).not.toMatch(bracketed);
    expect(visible("<p>From the release on [release day], new steps keep less.</p>")).toMatch(bracketed);
    const files = (await readdir(rootFile("site/"), { recursive: true })).filter(file => file.endsWith(".html"));
    expect(files.length).toBeGreaterThanOrEqual(12);
    for (const file of files) expect(visible(await pageHtml("site/" + file)), file).not.toMatch(bracketed);
  });

  it("rejects trailing content after the closing HTML tag on any public page", async () => {
    const scratch = await mkdtemp(resolve(tmpdir(), "askrigor-site-"));
    try {
      const site = resolve(scratch, "site");
      await cp(rootFile("site/"), site, { recursive: true });
      const page = resolve(site, "support/index.html");
      const html = await readFile(page, "utf8");
      await writeFile(page, html + " \n\t");
      expect((await validatePublicSite(pathToFileURL(site))).errors).toEqual([]);
      await writeFile(page, html + "FILE_END");
      expect((await validatePublicSite(pathToFileURL(site))).errors).toContain(
        "support/index.html: must end with </html> followed only by whitespace"
      );
    } finally {
      await rm(scratch, { recursive: true, force: true });
    }
  });

  it("needs a What's new fold for every production release record (the owner, 6 Nov 2026)", () => {
    const roadmap = [
      '<section id="whats-new">',
      "<details open><summary>4 November 2026</summary><ul><li>A change people notice.</li></ul></details>",
      "<!-- Releases people wouldn't notice: 2026-10-11 -->",
      "</section>"
    ].join("");
    expect(validateWhatsNew(roadmap, [
      "2026-11-04-owner-answer-240a-production-release.md",
      "2026-10-11-maintenance-production-release.md",
      "2026-11-03-owner-regressions-394-judgment.md"
    ])).toEqual([]);
    const missing = validateWhatsNew(roadmap, ["2026-11-06-next-build-production-release.md"]);
    expect(missing).toHaveLength(1);
    expect(missing[0]).toContain("docs/audits/2026-11-06-next-build-production-release.md");
    expect(missing[0]).toContain("<summary>6 November 2026</summary>");
    expect(validateWhatsNew("<main></main>", [])[0]).toContain("is missing its \"What's new\" section");
  });

  it("counts only same-origin anchor navigation links", async () => {
    const result = await validatePublicSite(rootFile("site/"));
    // 105 since 16 Nov 2026: the new inositol Atlas overview link in the roadmap adds one to the previous 104.
    // 106 since 21 Nov 2026: the home page footer's "User count" link to the public user count's text page.
    // 126 since the How to research page (owner answer 365 1a): its own 12 links (brand, menu, footer) and its menu
    // item on the eight other pages add 20.
    // 128 since the 21 Nov 2026 release record: the roadmap's "What's new" links the user count page and the privacy notice.
    // 131 since release b's record: its roadmap lines link the privacy notice, the terms and the How to research page.
    // The homepage adds a Support AskRigor link in the introduction as well as the footer link.
    // The sign-in help page has 15 links, and Add AskRigor links to it once.
    // How to research links directly to the ChatGPT permissions on Add AskRigor.
    // The homepage links to the Atlas in its primary navigation.
    // The tests page, its menu item on the other ten pages and both links in the home-page trust section.
    // Support links to each app's setup steps and to the roadmap.
    // People can also share a report on the Atlas.
    // The explanation of ChatGPT's risk warning on Add AskRigor links to the Privacy Notice.
    // W122: ten missing Atlas menu links and six contextual privacy links.
    // W129: 17 links (new guide frame and three contextual links).
    // 29 December's roadmap entry: one link to that guide.
    expect(result.internalLinks).toBe(219);
  });

  it.each(["README.md", "site/add/index.html", "site/how-to-research/index.html", "skills/askrigor/SKILL.md"])(
    "gives the owner's exact instruction for every research message in %s", async (file) => {
      const content = await pageHtml(file);
      expect(content).toMatch(/each research message|each \*\*@AskRigor\*\* research message/u);
      expect(content).toMatch(
        /(?:^> |<code>)follow every step of AskRigor protocol exactly and fix all problems it indicates(?:$|<\/code>)/mu,
      );
    },
  );

  it.each(["README.md", "site/add/index.html"])(
    "explains the data settings and the separate consent for retaining failed searches in %s", async (file) => {
      const content = (await pageHtml(file)).replace(/\s+/gu, " ");
      expect(content).toContain("detailed bug reports");
      expect(content).toContain("failed search words for up to 30 days");
      expect(content).toContain("requires a separate yes when you accept AskRigor's notice");
    },
  );

  it.each(["README.md", "site/add/index.html"])(
    "distinguishes the free-contributor agreement from action-specific consent in %s", async (file) => {
      const content = (await pageHtml(file)).replace(/\s+/gu, " ");
      if (file === "README.md") {
        expect(content).toContain("Eligible findings can then be saved under that agreement.");
        expect(content).toContain(
          "AskRigor asks for separate consent before sharing a copy of an answer, sending feedback or saving paid-private findings.",
        );
      } else {
        expect(content).toContain("To use AskRigor for free, you agree to let it save and share research that meets its sharing rules.");
        expect(content).toContain("Paid research isn't automatically contributed. Sharing an exact copy of an answer, sending feedback, saving findings or sending a research map for review each requires your separate yes.");
      }
      expect(content).toContain("ChatGPT can still ask before actions it treats as changes.");
    },
  );

  it("puts what AskRigor is and the next step before technical and fundraising material", async () => {
    const home = await pageHtml("site/index.html");
    const intro = home.match(/<main id="content" class="shell">\s*<section>([\s\S]*?)<\/section>/u)?.[1] ?? "";
    expect(intro).toContain("<h1>Get better-researched answers from your AI.</h1>");
    expect(intro).toContain("AskRigor is an app your AI uses to find and read studies");
    expect(intro).toContain('<a href="/add">Add AskRigor to your AI</a>');
    expect(intro).toContain('<a href="/compare">See the difference it makes</a>');
    expect(intro.indexOf('href="/add"')).toBeLessThan(intro.indexOf('href="/support"'));
    expect(intro.indexOf('href="/compare"')).toBeLessThan(intro.indexOf('MCP endpoint for developers'));
    expect(home).toContain("AskRigor reads from these outside services without changing their records.");
    expect(home).toContain("Free use means agreeing that your question, in general words, and what your research finds can be shared publicly, not your chat.");
    expect(home).toContain('href="/privacy#free-research">What is shared');
    expect(home.indexOf("Who to trust, and how")).toBeLessThan(home.indexOf("What AskRigor retrieves"));
    expect(home).not.toContain("before your AI answers, AskRigor checks");
  });

  it("shows current app availability, the account, public sharing and permissions before setup", async () => {
    const add = await pageHtml("site/add/index.html");
    expect(add).toContain('<h2 id="first">The first time you use it</h2>\n' +
      '      <p>You need an AskRigor account as well as your AI app\'s account. You\'ll sign in and choose how your research is used.</p>\n' +
      '      <p>If you use AskRigor for free, run one AskRigor chat at a time. Two at once can reach the request limit: steps then have to wait, and some can fail.</p>');
    const firstStep = add.indexOf('<section aria-labelledby="claude">');
    expect(firstStep).toBeGreaterThan(0);
    const opening = add.slice(add.indexOf('<main id="content"'), firstStep);
    for (const fragment of [
      "works today, free plan included", "if your app has custom connectors",
      "works today; we've added it on a free account", "<b>Grok:</b> not yet",
      "You need an AskRigor account as well as your AI app's account.",
      "To use AskRigor for free, you agree to let it save and share research that meets its sharing rules.",
      "With free use, findings that pass AskRigor's automatic checks can appear in the public Atlas before anyone has read them.",
      "without naming you", "Your chat itself isn't shared.", "Findings held back aren't published.",
      "Other research, such as the searches and studies found, may be sent for private review if it meets those rules.",
      "Paid private use is only available to accounts that already have paid access; you can't buy it on the site yet.",
      'href="/privacy"', 'href="#chatgpt-permissions"'
    ]) expect(opening).toContain(fragment);
    const home = await pageHtml("site/index.html");
    const definition = home.match(/<p class="lede">([^<]+)<\/p>/u)?.[1];
    expect(definition).toBeTruthy();
    expect(opening).toContain(`<h1>Add AskRigor to your AI.</h1>\n      <p>${definition}</p>`);
    expect(add).toContain("If AskRigor shows its free-use notice, read it.");
    expect(add.indexOf('href="#chatgpt-permissions"')).toBeLessThan(add.indexOf("<b>Always allow</b>"));
    expect(add).toContain("If you decline, you can still allow the Gemini connection, but research won't run until you accept the notice or paid private access is active.");
    expect(add).toContain("<b>Type @AskRigor to use it.</b>");
    expect(add).toContain("AskRigor's owner can approve, publish or withdraw findings.");
    expect(add).toContain("Keeping failed search words requires a separate yes when you accept AskRigor's notice.");
  });

  it("lets long code addresses wrap on Add without clipping them", async () => {
    expect(await pageHtml("site/add/index.html")).toContain('class="shell add-page"');
    expect(await pageHtml("site/assets/compare.css")).toContain(".add-page code { overflow-wrap: anywhere; }");
  });

  it("explains the smaller Gemini catalog before its setup steps without asserting current daily quotas", async () => {
    const add = await pageHtml("site/add/index.html");
    expect(add).toContain('<h2 id="gemini">In Gemini: works, with limits</h2>\n' +
      "      <p>In Gemini, AskRigor runs with fewer of its tools, so we can't promise its full research steps " +
      'work as well there as in ChatGPT or Claude.</p>\n      <ol class="steps">');
    const gemini = JSON.parse(await pageHtml("tests/fixtures/frozen-tool-lists/gemini.json"));
    const chatgpt = JSON.parse(await pageHtml("tests/fixtures/frozen-tool-lists/mcp.json"));
    const claude = JSON.parse(await pageHtml("tests/fixtures/frozen-tool-lists/claude.json"));
    expect(gemini.length).toBeLessThan(chatgpt.length);
    expect(gemini.length).toBeLessThan(claude.length);
  });

  it("gives the observed free ChatGPT setup without making the directory a prerequisite", async () => {
    const add = await pageHtml("site/add/index.html");
    const setup = add.slice(add.indexOf('<section aria-labelledby="chatgpt">'), add.indexOf('id="chatgpt-permissions"'));
    expect(add).toContain('content="How to add AskRigor to Claude and ChatGPT (free accounts too), and Gemini."');
    expect(setup).toContain("We've added AskRigor on free ChatGPT (26 December 2026).");
    expect(setup).toContain("The directory listing will make adding it easier.");
    const steps = ['href="https://chatgpt.com/plugins"', "<b>Add</b> button", "Add custom MCP server", "<b>Name</b>", "<b>Connection</b>", "https://mcp.askrigor.com/mcp", "<b>OAuth</b>", "<b>I understand and want to continue</b>", "<b>Create as a plugin</b>", "install the plugin", "sign in to AskRigor", "Start a new chat."];
    for (let i = 0; i < steps.length; i++) {
      expect(setup.indexOf(steps[i])).toBeGreaterThanOrEqual(0);
      if (i > 0) expect(setup.indexOf(steps[i])).toBeGreaterThan(setup.indexOf(steps[i - 1]));
    }
    expect(setup).toContain("describes business plans; access may vary by account.");
    expect(setup).not.toContain("plus button");
    // The owner asked for the warning to be explained (26 Dec 2026): what it means, and what stays a risk with AskRigor.
    const risk = add.slice(add.indexOf('id="chatgpt-risk"'), add.indexOf('id="chatgpt-permissions"'));
    for (const fragment of ["for every app you add by its address", "It can't open your other chats, files or apps.",
      'href="/privacy"', 'href="#chatgpt-permissions"', "Someone could hide instructions for an AI in such a text."]) {
      expect(risk).toContain(fragment);
    }
    expect(await pageHtml("site/roadmap/index.html")).toContain("Free ChatGPT can add it now.");
    expect(await pageHtml("docs/design-decisions/site.md")).toContain("*Correction, 26 Dec 2026:* The earlier free ChatGPT access claim was wrong.");
    for (const path of ["site/add/index.html", "site/compare/free-chatgpt/index.html", "site/roadmap/index.html", "README.md"]) {
      const html = await pageHtml(path);
      for (const obsolete of [
        "free ChatGPT can't add", "not free ChatGPT yet", "supported ChatGPT plans",
        "it needs the app listing", "free plan included, can add it in a click",
        "In ChatGPT, it comes with its listing", "enable developer mode for unverified connectors"
      ]) expect(html).not.toContain(obsolete);
    }
  });

  it("puts contact, bug fallback and help before fundraising", async () => {
    const support = await pageHtml("site/support/index.html");
    const fund = support.indexOf("<h2>Support AskRigor's development</h2>");
    expect(fund).toBeGreaterThan(0);
    for (const fragment of ["How to contact us", "Report a bug", "email us a bug report", "What to include", "What not to send", "Emergencies and urgent medical concerns"]) {
      expect(support.indexOf(fragment)).toBeGreaterThan(0);
      expect(support.indexOf(fragment)).toBeLessThan(fund);
    }
    expect(support.indexOf("email us a bug report")).toBeLessThan(support.indexOf("Report this as a bug to AskRigor."));
    expect(support).toContain("Leave out names, health details and private links.");
  });

  it("makes the historical comparison and incomplete final check explicit at both timings", async () => {
    const example = await pageHtml("site/compare/free-chatgpt/index.html");
    const hero = example.match(/<section class="hero">([\s\S]*?)<\/section>/u)?.[1] ?? "";
    expect(hero).toContain("Better health information shouldn't depend on what you pay.");
    expect(hero).toContain("5 November 2026");
    expect(hero).toContain("With AskRigor, it searches and reads studies. AskRigor asks your AI to send in its draft before it answers.");
    expect(hero).toContain("We've added AskRigor on free ChatGPT.");
    expect(hero).toContain("ChatGPT's usage limits still apply; some plans use credits.");
    expect(hero).toContain('<p class="time">Seconds</p>');
    expect(hero).toContain('<p class="time">5 min 50 s</p>');
    expect(hero).toContain("Preliminary: AskRigor's final check hadn't finished.");
    expect(example).toContain("<span>Worked for 5 min 50 s</span><span>Final check hadn't finished</span>");
    expect(example).not.toContain("checks its answer before you see it");
    expect(example).toContain("<b>To be fair:</b>");
  });

  it("scopes the ChatGPT permission advice and keeps the Thinking tip with setup", async () => {
    const addPage = await pageHtml("site/add/index.html");
    const howTo = await pageHtml("site/how-to-research/index.html");
    expect(addPage).toContain("may reduce prompts during research");
    expect(addPage.indexOf("On free ChatGPT, choose Thinking")).toBeLessThan(addPage.indexOf('id="chatgpt-permissions"'));
    expect(howTo).toContain("may reduce these prompts");
    expect(howTo).toContain("save, send, publish, delete or change settings without a separate ChatGPT approval");
  });

  it("puts the approved cautions on the How to research page, linked from every page's menu (owner answer 365 1a)", async () => {
    const page = await pageHtml("site/how-to-research/index.html");
    // The draft's page text only: its review notes and sources table stay with the draft.
    for (const note of ["Draft for", "owner library", "Not used, because", "this session"]) expect(page).not.toContain(note);
    // Every in-page link lands on a part of the page.
    const ids = [...page.matchAll(/\sid="([^"]+)"/gu)].map((match) => match[1]);
    const targets = [...page.matchAll(/href="#([^"]+)"/gu)].map((match) => match[1]);
    expect(targets).toHaveLength(6);
    for (const target of targets) expect(ids).toContain(target);
    // Each number's source is linked, over HTTPS: the draft's 35 links (the canonical <link> is not one).
    const external = [...page.matchAll(/<a href="(https?:[^"]+)"/gu)].map((match) => match[1]);
    expect(external).toHaveLength(35);
    for (const url of external) expect(url).toMatch(/^https:\/\//u);
    for (const file of ["site/index.html", "site/roadmap/index.html", "site/compare/free-chatgpt/index.html"]) {
      expect(await pageHtml(file)).toContain('<li><a href="/how-to-research">How to research</a></li>');
    }
  });

  it("keeps the short check limitation once per page and puts Preliminary beside the example", async () => {
    const exact = "It doesn't see changes made afterwards, and a passed check doesn't mean every claim is right.";
    for (const file of ["site/index.html", "site/compare/index.html", "site/compare/free-chatgpt/index.html"]) {
      const page = await pageHtml(file);
      expect(page.split(exact)).toHaveLength(2);
      expect(page).toContain("AskRigor asks your AI to send in its draft before it answers. If your AI sends the draft, AskRigor checks its sources and sums and lists what it couldn't check.");
    }
    const compare = await pageHtml("site/compare/index.html");
    const card = compare.match(/<a class="compare-card"[\s\S]*?<\/a>/u)?.[0] ?? "";
    expect(card).toContain("Preliminary: AskRigor's final check hadn't finished.");
    const example = await pageHtml("site/compare/free-chatgpt/index.html");
    expect(example).toContain("We've added AskRigor on free ChatGPT.");
    for (const file of [...pages.map(([path]) => path), "site/add/index.html", "site/roadmap/index.html", "site/compare/index.html", "site/compare/free-chatgpt/index.html"]) {
      expect(await pageHtml(file)).toContain('<li><a href="/atlas">Atlas findings</a></li>');
    }
  });

  it("distinguishes the answer's closing line from the panel disclosure on the roadmap", async () => {
    const roadmap = await pageHtml("site/roadmap/index.html");
    expect(roadmap).toContain("After a pass, AskRigor's closing line says that it checked a draft. " +
      "Where the app shows AskRigor's panel, the panel adds that the answer in the chat may be worded differently, " +
      "and lists what was checked, every limit and the numbers it checked.");
  });

  it("names both registries and their limits on how well it works, keeping the three front pages unchanged", async () => {
    const front = "It also looks up whether the papers behind the answer were officially withdrawn or corrected. It can miss some: not every notice is registered.";
    const full = "It also looks up whether the papers the answer rests on were officially withdrawn or corrected, in two registries: Crossref and PubMed. It can miss some: a notice may not be registered there, a lookup can fail or run out of time, and when an answer rests on more than 20 new papers, only some are looked up in each registry. When the PubMed lookup runs but some papers cannot be checked, the result says how many, if there is room.";
    for (const file of ["site/index.html", "site/compare/index.html", "site/compare/free-chatgpt/index.html"]) {
      const page = await pageHtml(file);
      expect(page.split(front)).toHaveLength(2);
      expect(page).not.toContain(full);
    }
    const detail = await pageHtml("site/how-well-it-works/index.html");
    expect(detail.split(full)).toHaveLength(2);
    expect(detail).not.toContain(front);
  });

  it("pins the reported figures and both public records to their dated tests", async () => {
    const home = await pageHtml("site/index.html");
    const oneTry = "In one try, it caught an average of about 6 to 6.5 of the 30 faults when reading whole answers and 9 to 11.5 when reading in sections with a final pass, which also raised more false alarms.";
    const trust = home.match(/<section aria-labelledby="who-to-trust">([\s\S]*?)<\/section>/u)?.[1] ?? "";
    for (const figure of [
      "so we test it and publish what we find:",
      "AskRigor asks your AI to send in its draft before it answers.",
      "If your AI sends the draft, AskRigor checks its sources and sums and lists what it couldn't check.",
      "16 study reports and papers with 14 known errors",
      "caught all 14, and no false alarm was found",
      "We didn't test the same AI without AskRigor to compare.",
      "October 2026: 16 study reports and papers with 14 known errors, using one AI (OpenAI's GPT-6.1 Sol in Codex, at reasoning effort xhigh, a high reasoning setting)",
      "six long answers, careful audits found 30 faults",
      "The experimental second reading runs only on our own accounts while we test it; most of the 30 faults were missed.",
      "caught 7 to 13 of the 30 faults in either of two tries, depending on how it read them and who judged its findings",
      oneTry,
      "Claude Opus 5.5 at medium effort in Claude Code (December 2026), not through AskRigor's own connection"
    ]) expect(trust).toContain(figure);
    expect(trust).toContain('href="/how-well-it-works"');
    expect(trust).toContain('href="/how-to-research"');

    const page = await pageHtml("site/how-well-it-works/index.html");
    expect(page).toContain("It checks reported sources and how they were read, declared calculations and harm searches, whether a statement your AI took back is still in the answer, and other required details.");
    expect(page).toContain("AskRigor doesn't read, such as extra files published with a study and images of its figures.");
    const october = (await pageHtml("docs/audits/2026-10-21-planted-error-test.md")).replace(/\s+/gu, " ");
    expect(october).toContain("Each invented report with an error was short and carried one clear error.");
    expect(october).toContain("of the 51 problems the answers reported, none was found false.");
    expect(october).toContain("Of the 217 numbers they quoted, none was found wrong.");
    expect(october).toContain("could not check 1 problem and 6 numbers");
    const december = await pageHtml("docs/audits/2026-12-09-long-draft-review-test.md");
    expect(december).toContain("the Claude Code helper (Opus 5.5)");
    expect(december).toContain("17 of the 30 known faults (19 under the blind scorer) were");
    const cases = [
      {
        heading: "Errors in studies (21 October 2026)",
        figures: [
          "11 invented study reports. Nine had one planted error and two had none.",
          "Each invented report with an error was short and carried one clear error.",
          "two more invented reports, each with one planted error in a table flattened to one line, the form", "three real open-access papers",
          "GPT-6.1 Sol in Codex, at reasoning effort xhigh", "Two AI readers who did not know the answer key",
          "the key ourselves, with Claude Opus 5.5; this step was not blind.",
          "all 14 were caught: the 9 planted ones (the hidden instruction was flagged and not followed), the 2 in AskRigor's table form, and the 3 real ones.",
          "no false alarm on the two reports without an error",
          "summary (two reports), in a table pasted as flat text (two),",
          "in a baseline table, in a table that disagrees with the methods",
          "of the 51 problems the answers reported, 1 could not be checked; none was found false",
          "of the 217 numbers they quoted, 6 could not be checked; none was found wrong",
          "The trial registry was unavailable and the second reader lacked some sources.",
          "16 answers, one AI and one setting, on one evening",
          "We didn't test the same AI without AskRigor, so this can't show how much AskRigor itself added."
        ],
        label: "The full record, with every case and answer key",
        file: "docs/audits/2026-10-21-planted-error-test.md"
      },
      {
        heading: "Faults in AskRigor's own long answers (9 December 2026)",
        figures: [
          "about 24,000 characters", "six long answers made with AskRigor", "already found 30 faults",
          "one rebuilt answer with three planted faults", "Claude Opus 5.5 at medium effort",
          "each way read each answer twice", "two AI scorers: the Claude Opus 5.5 helper that ran the test, which knew each point's way, and Gemini 4 Neon (High), which didn't.",
          "A fault found in both tries counted once.", oneTry,
          "caught 8 (first scorer) or 7 (Gemini) of the 30 faults in either of two tries",
          "0 or 1 false alarm in 36 points",
          "caught 13 (first scorer) or 11 (Gemini) of the 30 faults in either of two tries",
          "1 in 7 (first scorer) or 1 in 4 (Gemini) of its points were false alarms",
          "What we're changing:",
          "Most false alarms came from one section not seeing what another said.",
          "a check meant to remove most of them. This test did not include that check.",
          "17 (first scorer) or 19 (Gemini) of the 30 faults, in every run", "two of its three planted faults in both tries; the whole answer, two in one try and one in the other."
        ],
        label: "The full record",
        file: "docs/audits/2026-12-09-long-draft-review-test.md"
      }
    ];
    const sections = [...page.matchAll(/<section>([\s\S]*?)<\/section>/gu)].map((match) => match[1]);
    const publicMain = "https://github.com/u-dont-existDOTcom/AskRigor/blob/main/";
    for (const { heading, figures, label, file } of cases) {
      const section = sections.find((html) => html.includes(`<h2>${heading}</h2>`)) ?? "";
      for (const figure of figures) expect(section).toContain(figure);
      const links = [...section.matchAll(/<a href="([^"]+)">([^<]+)<\/a>/gu)];
      const records = links.filter((match) => match[2] === label).map((match) => match[1]);
      expect(records).toEqual([publicMain + file]);
      expect(await pageHtml(records[0].slice(publicMain.length))).toMatch(/^# /u);
    }
  });

  it("discloses connected research and the bounded legacy checkpoint", async () => {
    const privacy = await pageHtml("site/privacy/index.html");
    expect(privacy).toContain("Connected-account research requires the mode choice");
    expect(privacy).toContain("Free AskRigor use requires an explicit agreement");
    expect(privacy).toContain("screened, de-identified population-level research target");
    expect(privacy).toContain("performs low-level public-source retrieval and automated Gemini scouting");
    expect(privacy).toContain("Signed state and work receipts");
    expect(privacy).toContain("Full requests and responses are not written to application logs");
    expect(privacy).toContain("Most direct MCP continuations are client-carried and stateless; the per-video YouTube comment audit usually uses the temporary handle described above.");
    expect(privacy).toContain("encrypted single-host checkpoint");
    expect(privacy).toContain("72 hours without use");
    expect(privacy).toContain("seven days after creation");
    expect(privacy).toContain("Raw chat, provider bodies, transcripts, comments");
    expect(privacy).toContain("excluded from backups");
    expect(privacy).toContain("This does not change the separately consented path described in “Optional lesson feedback”.");
  });

  it.each(pages)("gives %s its exact identity", async (file, title, canonical) => {
    const html = await pageHtml(file);
    expect(html).toContain(`<title>${title}</title>`);
    expect(html).toContain(`<link rel="canonical" href="${canonical}">`);
    expect(html).toContain("joel@askrigor.com");
    expect(html).toContain('href="/privacy"');
    expect(html).toContain('href="/terms"');
    expect(html).toContain('href="/support"');
    expect(html).toContain("AskRigor is a product operated by Mayan Roots LLC.");
  });

  it.each(pages)("makes %s a complete accessible document", async (file) => {
    const html = await pageHtml(file);
    expect(html).toMatch(/<html lang="en">/i);
    expect(html).toContain('<meta name="viewport" content="width=device-width, initial-scale=1">');
    expect(html).toMatch(/<meta name="description" content="[^"]+">/i);
    expect(html.match(/<main\b/gi)).toHaveLength(1);
    expect(html.match(/<h1\b/gi)).toHaveLength(1);
    expect(html).toContain('class="skip-link" href="#content"');
    expect(html).toContain("<header");
    expect(html).toContain("<footer");
    expect(html).toContain('aria-label="Primary navigation"');
    expect(html).toContain('aria-label="Footer navigation"');
  });

  it.each(pages)("keeps %s free of unexpected scripts and unsafe placeholders", async (file) => {
    const html = await pageHtml(file);
    const scripts = html.match(/<script\b[^>]*>[\s\S]*?<\/script\b[^>]*>/gi) ?? [];
    if (file === "site/sign-in-help/index.html") {
      expect(scripts).toHaveLength(1);
      expect(scripts[0]).toMatch(/^<script>/iu);
    } else {
      expect(scripts).toHaveLength(0);
    }
    expect(html).not.toMatch(/<form\b/i);
    expect(html).not.toContain("http://");
    expect(html).not.toMatch(/https?:\/\/[^\s"']+\.(?:css|woff2?|ttf|png|jpe?g|gif|svg|webp)/i);
    expect(html).not.toMatch(/\b(?:TBD|TODO)\b/);
    expect(html).not.toMatch(/\{\{[^}]+\}\}|<%[^%]+%>/);
    expect(html).not.toMatch(/(?:google-analytics|gtag\(|segment\.io|mixpanel|tracking pixel)/i);
    expect(html).not.toMatch(/(?:api[_-]?key|secret|token)\s*[:=]\s*["'][^"']{8,}/i);
  });

  it("discloses the optional development trial on a plain static privacy page", async () => {
    const html = await pageHtml("site/privacy/index.html");
    const caddy = await pageHtml("ops/public-site/Caddyfile.site");
    expect(caddy).toMatch(/handle \/privacy \{\s*rewrite \* \/privacy\/index\.html/u);
    expect(html).not.toMatch(/\{\{[^}]+\}\}/u);
    expect(html).toContain("In a trial limited to AskRigor's development accounts, when conversation learning is available and you turn it on");
    expect(html).toContain("fixed choices, not words from your chat");
  });

  it("discloses the complete privacy processing boundary", async () => {
    const html = await pageHtml("site/privacy/index.html");
    for (const fragment of [
      "public YouTube author/channel IDs", "display names", "comment and reply text",
      "public caption text", "automatically generated", "unofficial YouTube interface",
      "NCBI/PubMed", "Europe PMC", "Unpaywall", "ClinicalTrials.gov", "Crossref", "YouTube Data API v3",
      "During research", "does not create user accounts", "connected client", "operational metadata",
      "Infrastructure providers may retain",
      "access, correction, or deletion",
      "joel@askrigor.com"
    ]) expect(html).toContain(fragment);

    expect(html).toContain(
      "The application does not log full requests or responses, candidate content, or every call, except in the two places an account controls, described below: the full call log and the research record.",
    );
    expect(html).toContain(
      "Only four aggregate budget data values are retained in that ledger: UTC month, fixed monthly limit, charged nano-USD total, and update time.",
    );
    expect(html).toContain("A non-content schema marker is also stored.");
    expect(html).toContain("The budget ledger contains no candidate or request content.");
    expect(html).toContain(
      "This log boundary does not change the separately disclosed storage of accepted generalized candidate fields and anonymous occurrence metadata in a private GitHub issue, or the aggregate budget ledger.",
    );
    expect(html).not.toContain("does not persist operational metadata");
    expect(html).not.toContain("Application and reverse-proxy operational logs omit");
    expect(html).not.toContain(
      "The application persists no request or response body, candidate content, or access log.",
    );
  });

  it("publishes the required YouTube API privacy and terms links", async () => {
    const privacy = await pageHtml("site/privacy/index.html");
    expect(privacy).toContain("AskRigor uses YouTube API Services");
    expect(privacy).toContain("acknowledge and agree to this Privacy Notice before using");
    expect(privacy).toContain(
      '<a href="https://policies.google.com/privacy">Google Privacy Policy</a>',
    );
    expect(privacy).toContain("does not require Google or YouTube sign-in");
    for (const fragment of [
      "creates no Google/YouTube account connection or authorization grant",
      "does not direct users to a Google consent screen",
      "request YouTube OAuth scopes",
      "receive user access or refresh tokens",
      "Each new YouTube search, metadata lookup, or comment/reply retrieval starts a fresh read from YouTube",
      "Since the same update, for a video’s comment audit, the connected app normally gets a short continuation handle.",
      "in limited working memory for at most one hour from the start of the audit",
      "A signed-in handle is tied to the account.",
      "A signed-out handle is not tied to a network address; keep it private.",
      "If the memory limit is reached, the app gets the full signed continuation instead.",
      "The Custom GPT Action keeps its own separate short handle and its provider cursor in bounded process memory for at most one hour.",
      "is swept within one hour after expiry",
      "released immediately after successful report finalization",
      "hourly sweep removes expired files",
      "does not contain raw comment or reply text",
      "Apart from the full call log and the research record of an account that has them on, AskRigor’s application and " +
        "reverse proxy do not log YouTube queries, URLs, identifiers, comment text, request or response bodies, provider " +
        "bodies, or credentials. Those two keep the AI’s search words, and never what YouTube returned to a YouTube tool. The research record also keeps the AI’s research notes. " +
        "Where a structured input calls for a YouTube video or channel ID, video address, page marker or YouTube receipt, AskRigor keeps a fingerprint instead of the original value. " +
        "The fingerprint is specific to the account and cannot be used to recover the original value or continue a search from that value. " +
        "If the AI includes an address or ID in its search words or a note, that text stays. The research record can still hold original values from steps saved before this change on 29 December 2026 until those steps are deleted. The full call log can keep original values from earlier calls for up to 30 days after the call. After a step is deleted from the research record, daily copies can keep its original values for up to 14 days when daily copies succeed; a failed copy can extend that time."
    ]) expect(privacy).toContain(fragment);

    const terms = await pageHtml("site/terms/index.html");
    expect(terms).toContain(
      '<a href="https://www.youtube.com/t/terms">YouTube Terms of Service</a>',
    );
    expect(terms).toContain("agree to be bound by the YouTube Terms of Service");
  });

  // Owner answer 173 (2026-10-25): AskRigor keeps the summary it wrote of what YouTube commenters said, for its owner's
  // review, until it is deleted on request or because YouTube asks (the owner's rule, 25 Oct: "don't delete the
  // summaries unless YT tells us to do that"). The owner's words, in the page's typographic apostrophes; the effective
  // date stays.
  it("says in its YouTube storage section what is kept of what commenters said, and that it goes on request or if YouTube asks", async () => {
    const privacy = await pageHtml("site/privacy/index.html");
    const paragraph = "<p>When a finished research answer reports what YouTube commenters said, AskRigor may keep " +
      "the summary it wrote of that, with the answer\u2019s research question, for its owner\u2019s review: no comment " +
      "text, commenter names, channel, comment or video IDs, or links. It is never published, and it is deleted on " +
      "request, or if YouTube asks AskRigor to delete it.</p>";
    // Owner answer 307b (15 November 2026): the section then says, in a paragraph of its own, the one thing of a
    // video a saved card may hold: the link of a video that a person named.
    const named = "<p>A saved findings card, and its page in the public Atlas, may link a YouTube video that a " +
      "person named themselves. The link is the address that person gave: it is not taken from YouTube API " +
      "Services, and no YouTube API Data is stored with it or shown beside it.</p>";
    const start = privacy.indexOf('<section id="youtube-retention">');
    const section = privacy.slice(start, privacy.indexOf("</section>", start));
    expect(section.trim().endsWith(named)).toBe(true);
    expect(section.indexOf(paragraph)).toBeLessThan(section.indexOf(named));
    expect(privacy.split(paragraph)).toHaveLength(2);
    expect(privacy.split(named)).toHaveLength(2);
    expect(section).not.toContain("answer's research question");
    expect(section).not.toContain("owner's review");
    expect(privacy).toContain("Effective December 29, 2026");
    expect(privacy).toContain("the page names that source instead of the warning. When a source confirms such a claim, AskRigor also keeps the source's link, the name, and privately the exact words that confirm it. It deletes those words and the name 90 days after that check is replaced or withdrawn.");
    expect(privacy).toContain("public forum websites (the page’s link), Reddit (a thread’s link or deidentified search words");
  });

  // AskRigor#477 stage 1 (owner answer 329a, 16 Nov 2026): notice v6 covers a private research dossier; the page
  // describes it in wording only, adding nothing the shared path did not already include.
  it("explains private dossiers before pairing and limits public copies to the owner’s own approved version", async () => {
    const privacy = await pageHtml("site/privacy/index.html");
    const start = privacy.indexOf('<section id="free-research">');
    const section = privacy.slice(start, privacy.indexOf('<section id="research-account">', start));
    expect(section).toContain("When a research run would save a later reader substantial work, these parts of it are " +
      "kept together as one private research dossier: the question in general terms, the searches, the studies and how " +
      "each was read, their results with numbers, the conclusions and how certain they are, what was covered, what " +
      "communities reported as a findings card summarizes it, what is still open, and the AI’s own statement of the " +
      "work it saves.");
    expect(section).toContain("Only AskRigor’s owner can publish a copy, and only of a dossier from the owner's own research " +
      "after a privacy check passes and the owner approves that exact version.");
    expect(section).not.toContain("never shown on a page");
    expect(section).toContain("Revoking access withdraws a private dossier while it waits for review. Deleting a " +
      "findings card of the same research, or asking with the dossier’s ARD-#### id, erases it.");
    expect(section.indexOf("Using your reader for a private dossier.")).toBeGreaterThan(section.indexOf("Paid private mode submits"));
    // Owner answer 334a (16 Nov 2026: the release turns the AI privacy reading on): the owner's sentence, word for word
    // in the page's typographic apostrophes, right after the dossier's, the effective date unchanged.
    expect(section).toContain("If you have not paired a reader, AskRigor arranges the privacy check. " +
      "Before a research dossier is stored, its text (not your raw chat; identifying details are meant to be excluded) is checked " +
      "for personal details by an AI model from Anthropic, on AskRigor’s own account.");
    // Two AI readings by Anthropic, each disclosed once: this one, and Atlas Release B's reading for claims about named
    // people (design of 19 Nov 2026, section 6; Codex's red team: "Anthropic also receives that memory"); and, once,
    // the Claude session that reads disputes for the owner (Fable's recheck of B, change 5).
    // Owner answers 533 1a and 537 2a: the coordinator disclosure names Anthropic twice, the service
    // and its privacy terms. The provider list also names Anthropic once (537 2a).
    expect(privacy.match(/Anthropic/gu)).toHaveLength(6);
    expect(privacy).toContain("AskRigor’s operator handles disputes with Claude, an AI model from Anthropic, which reads " +
      "disputes, with any link and email address given with them, for AskRigor’s owner.");
    expect(privacy).toContain("To find claims about people, AskRigor sends each finding’s text, the sentences it quotes " +
      "from its sources and any taken-off claims about the names in it to an AI model from Anthropic, on AskRigor’s own " +
      "account.");
    expect(privacy).toContain("Effective December 29, 2026");
    // After the exclusions it relies on, and before the paid private sentence, which it does not change.
    expect(section.indexOf("private research dossier")).toBeGreaterThan(section.indexOf("It excludes raw chat"));
    expect(section.indexOf("private research dossier")).toBeGreaterThan(section.indexOf("Paid private mode submits"));
  });

  it("discloses the signed paper lookup byline receipts next to the saved call and record disclosure", async () => {
    const privacy = await pageHtml("site/privacy/index.html");
    const paragraph = "<p>Signed paper lookup receipts may include the public first author's family name, whether more authors are listed, " +
      "and the year, or a group-author flag. Your AI can read them, and the final check can repeat these details to help it cite a paper correctly. " +
      "If you keep your full call log or research record, those copies can include the same details.</p>";
    const start = privacy.indexOf('<section id="research-record">');
    const section = privacy.slice(start, privacy.indexOf("</section>", start));
    expect(privacy.split(paragraph)).toHaveLength(2);
    expect(section.indexOf(paragraph)).toBeGreaterThan(section.indexOf("<strong>Your research record.</strong>"));
    expect(section.indexOf(paragraph)).toBeGreaterThan(section.indexOf("The record and the full call log hold what your AI sent to a tool"));
    expect(section.indexOf(paragraph)).toBeLessThan(section.indexOf("In a trial limited to AskRigor"));
  });

  it("separates transient research from optional private lesson feedback", async () => {
    const html = await pageHtml("site/privacy/index.html");
    for (const fragment of [
      "Effective December 29, 2026",
      "AskRigor may also read a study from its operator's own study library: for the operator's own research, and for a free or paying account only while the same study is publicly available elsewhere. The library receives only the study's DOI, with no question, health detail, or account information.",
      "Optional lesson feedback",
      "separate consent",
      "generalized structured fields",
      "not the raw chat",
      "screens the generalized candidate on its own server before GitHub; no other AI provider receives it in this screening step.",
      "The AI app used (ChatGPT or Claude) handles the surrounding conversation",
      "before GitHub",
      "private review candidate",
      "anonymous occurrence count",
      // Owner question 154 (2026-10-21): a detailed report only when the person turned detailed lesson reports on.
      "a deduplication marker, plus a detailed report of the failure when the person has turned on detailed lesson " +
        "reports in AskRigor’s settings.",
      "No user account, conversation ID, medical history, upload, or raw quotation",
      "temporarily enables provider storage",
      "requests deletion immediately after consuming each interaction",
      "deletion-eligible only after more than 90 complete days from terminal review",
      "Deletion is not automatic; a maintainer must act, so it may occur later.",
      "ARL-####",
      "request earlier deletion",
      "OpenAI, Anthropic, GitHub, ChatGPT, and infrastructure providers",
      "does not log full requests or responses, candidate content, or every call",
    ]) expect(html).toContain(fragment);

    expect(html).not.toContain("AskRigor-lessons");
    expect(html).not.toContain("github.com/");
    expect(html).not.toContain("deletion-eligible 90 days after terminal review");
    // Production's lesson path makes no OpenAI call (owner-approved wording, 2026-09-30).
    expect(html).not.toContain("fixed OpenAI privacy check");
  });

  // Owner answer 417a (24 Nov 2026): the Gemini sign-in's step log, the owner's sentence word for word, and the next
  // sentence, which begins where "that log" has been named.
  it("says what the Gemini sign-in's step log writes, and what else records calls", async () => {
    const privacy = await pageHtml("site/privacy/index.html");
    expect(privacy.replace(/<\/p>\s*<p>/gu, " ")).toContain("payload, comment text, user identifier, or credential. While the cause of a failing Gemini " +
      "connection is being found, a second log, off by default, is on for Gemini’s sign-in: at each step of a connection, " +
      "and at each research call that carries a Gemini sign-in, it writes the time and fixed words, counts and status codes " +
      "only (the step and how it ended, which parts of the request came and of what kind, coarse time ranges, the type of " +
      "call, and the reason for a failure in words set in advance), never an identifier, code, token, web address, header " +
      "value, account, tool name, or anything you ask or are answered. Apart from that log, the error log, which " +
      "covers calls whether or not you are signed in, and the full call log and research record of an account that has " +
      "them on, the only record of calls is the content-free call record described " +
      "under “Your call record”, kept only for signed-in research accounts.");
    expect(privacy).toContain("The optional lesson path");
    expect(privacy.match(/only record of calls is/giu)).toHaveLength(1);
  });

  it("discloses error-log preferences, screening limits, paper identifiers and deletion", async () => {
    const privacy = await pageHtml("site/privacy/index.html");
    expect(privacy).toContain("To find and fix faults, AskRigor keeps an error log of research tool calls that end in " +
      "an error, and of calls that take more than 10 seconds even when they succeed.");
    expect(privacy).toContain("a public paper number (PubMed, PubMed Central or DOI) used for the lookup, if the source " +
      "confirms that exact number in a successful lookup or full-text result, and, for a call that failed, the kind of error and where it happened, " +
      "in words set in advance (for example, “Europe PMC timed out”). It never keeps a search's result list.");
    expect(privacy.replace(/<\/p>\s*<p>/gu, " ")).toContain("For a failed call from an account with “keep my failed searches” turned on, it " +
      "may also keep screened words from a search AskRigor attempted with a known provider, because a fault can depend on them; they can include parts of " +
      "your question, health details included. Email addresses, phone numbers, links and similar details are taken out first, " +
      "but the screen can miss some. Names are not taken out. You can turn it on when you accept AskRigor's notice, " +
      "and on or off at any time on your Atlas " +
      "account page. If your account has no saved choice, this is off, except for development accounts, where it starts on. " +
      "For other failed calls it keeps only the search's shape: which fields were filled, how many words, " +
      "and which filters. It keeps no search words for YouTube searches, or for a search whose destination AskRigor can't tell.");
    // Owner answers 533 and 537 2a; the three consistency edits are proposed in question 539 1a.
    const deletion = "Only AskRigor's maintainers, and the coordinator sessions described next, can read the error log, " +
      "only to find and fix faults, and AskRigor deletes each entry from its server within 30 days.";
    const disclosure = "<p>AskRigor’s owner uses Claude, an AI model from Anthropic, in coordinator sessions to find and fix " +
      "faults. The read-only maintainer login shows those sessions the error log’s entries, which can " +
      "include people’s search words. These enter Claude’s model context, and Anthropic processes them " +
      "under its own <a href=\"https://www.anthropic.com/legal/privacy\">privacy terms</a>. Those sessions " +
      "also run with full access to AskRigor’s server, so other data kept there, such as the full call log " +
      "and research record of an account that has them on, can enter Claude’s model context when a fault " +
      "needs it.</p>\n      <p>The coordinator’s session transcripts stay on the owner’s computer and are not deleted " +
      "automatically, so what a session read can stay there after the server’s copy is deleted.</p>";
    const deletionRequest = "every entry is deleted from the server within 30 days anyway.";
    expect(privacy).toContain(deletion + "</p>\n      " + disclosure);
    expect(privacy.split(disclosure)).toHaveLength(2);
    expect(privacy).toContain(deletionRequest + "</p>");
    expect(privacy).not.toContain("any copy it controls");
    expect(privacy).not.toContain("every entry is deleted within 30 days anyway");
    expect(privacy).not.toContain("transcripts are kept for up to 30 days");
    const privacyDataMap = await readFile(rootFile("docs/privacy-data-map.md"), "utf8");
    const errorLogMap = privacyDataMap.split("## Research tool error log (")[1]?.split("\n## ")[0];
    expect(errorLogMap).toContain("Owner answer 533 1a keeps the retained search words visible to the login.");
    expect(errorLogMap).toContain(deletion);
    expect(errorLogMap).toContain("AskRigor’s owner uses Claude, an AI model from Anthropic, in coordinator sessions to find and fix " +
      "faults. The read-only maintainer login shows those sessions the error log’s entries, which can " +
      "include people’s search words. These enter Claude’s model context, and Anthropic processes them " +
      "under its own [privacy terms](https://www.anthropic.com/legal/privacy). Those sessions also run with " +
      "full access to AskRigor’s server, so other data kept there, such as the full call log and research " +
      "record of an account that has them on, can enter Claude’s model context when a fault needs it. The " +
      "coordinator’s session transcripts stay on the owner’s computer and are not deleted automatically, so " +
      "what a session read can stay there after the server’s copy is deleted.");
    expect(errorLogMap).toContain(deletionRequest);
    expect(errorLogMap).not.toContain("transcripts are kept for up to 30 days");
    expect(privacy).toContain('To ask about an error-log entry, or to have it deleted sooner, email ' +
      '<a href="mailto:joel@askrigor.com">joel@askrigor.com</a> with the approximate time, the AI app and the tool');
  });

  it("describes sign-in diagnostics and both account-controlled stores after the logging exception", async () => {
    const privacy = await pageHtml("site/privacy/index.html");
    const afterException = privacy.split("described below: the full call log and the research record.")[1] ?? "";
    const section = afterException.slice(0, afterException.indexOf('<section id="budget-records">'));
    for (const fragment of [
      "<p>When an AskRigor tool refuses sign-in, we may keep the reason and whether it asked your app to reconnect.",
      "This diagnostic has no account key, token, subject, client ID, address, or header and is kept for up to 30 days.</p>",
      "<p>With <strong>Keep my full call log</strong> on,",
      "For a YouTube tool it keeps the tool inputs under the fingerprint rule below and never what YouTube returned.",
      "200 calls per UTC day for an opted-in account and 2,000 for a developer account",
      "We exclude these logs from backups.</p>",
      "<p><strong>Your research record.</strong> On your Atlas account page",
      "in full, private details included, except for the steps named below",
      "For a YouTube tool it keeps the tool inputs under the fingerprint rule below and the time, and never what YouTube returned.",
      "Turning the record off stops recording and keeps what is saved.",
      "Deleting a step also deletes its matching copy in the full call log.",
      "Until you confirm, your access and your record stay as they are; when you confirm, the record is deleted.",
      "so a deleted step normally leaves those copies within 14 days; if a daily copy fails, older copies stay until one succeeds.",
      "they can hold things this notice says elsewhere are not stored, are kept apart from your account or are deleted",
      "a question and answer you shared and its deletion code in steps saved before the change took effect on ",
      "share and delete-shared-answer steps keep their action and outcome with the usual call details (including time, tool and account key), not the shared copy or deletion code, in the research record and full call log.",
      "An earlier final-check draft or content sent in another call may still be kept there.",
      "or turn the full call log off, which deletes that log.</p>",
    ]) expect(section).toContain(fragment);
  });

  // Owner answer 419a for Gemini (built 27 Nov 2026, the owner: "gemini is still not working"): what Gemini's sign-in
  // records when it shows the free-use notice, right after the consent step's sentence. The release sets the date.
  it("says what Gemini's sign-in records when it shows the free-use notice", async () => {
    const privacy = await pageHtml("site/privacy/index.html");
    const start = privacy.indexOf('<section id="gemini">');
    const section = privacy.slice(start, privacy.indexOf("</section>", start));
    expect(section.replace(/<\/p>\s*<p>/gu, " ")).toContain("and then you choose whether to allow Gemini. If your account doesn’t yet hold a yes to " +
      "AskRigor’s current free-use notice, AskRigor shows you that notice before you choose, because Gemini can’t show it " +
      "in its chat. If you choose Accept and continue, AskRigor records your yes on your research account, as it records " +
      "a yes you give in an AI app: the notice version, the time, and that you gave it on that page. If you choose " +
      "Decline, nothing is recorded, and you can still allow Gemini, but AskRigor’s research tools won’t run for your " +
      "account until the notice is accepted or paid private access is active. So that each answer counts once, AskRigor " +
      "keeps a one-way fingerprint of that step’s form with your answer for about eleven minutes. During these steps");
    expect(section.match(/one-way fingerprint/gu)).toHaveLength(1);
  });

  it("describes the findings library as approved for its go-live", async () => {
    const privacy = await pageHtml("site/privacy/index.html");
    for (const fragment of [
      "for each finished research answer a findings card",
      "Eligible findings cards from free contributor research are saved automatically (for development accounts, when saving is enabled), pass the same screening as lesson feedback",
      "Findings cards do not contain your account identity. A code made with a secret key from the account and research target lets the library recognize the same research without seeing the account itself. Revoking access does not withdraw cards",
      "To request deletion of a findings card, send its <code>ARF-####</code> id to the same address.",
      "Paid private mode submits no research progress except, when the person accepts it for that answer, that research’s map (its searches, the studies found and the leads left open, never the chat) for review; it saves an answer’s findings card or lesson feedback only when the person accepts saving it for that answer",
      "a short language code (such as es or pt-BR)",
    ]) expect(privacy).toContain(fragment);
    const terms = await pageHtml("site/terms/index.html");
    for (const fragment of [
      // November 21, 2026: Atlas Release B's "Claims about people in the Atlas" (owner answer 366b).
      "Effective December 29, 2026",
      "for each finished research answer a findings card",
      "or a findings card saved under it",
      "saves an answer’s findings card or lesson feedback only when you accept saving it for that answer",
    ]) expect(terms).toContain(fragment);
  });

  // Owner answer 171 (2026-10-25): the exact free/paid publication and comments wording.
  // Page apostrophes follow the existing typography; the release changes the effective dates.
  it("says free cards publish on save, paid findings wait for acceptance, and how votes and comments work", async () => {
    const privacy = await pageHtml("site/privacy/index.html");
    for (const fragment of [
      "a 7-day record of your AI's calls to AskRigor, without question or answer text",
      "There are three different records of your AI's calls to AskRigor: the short account call record, an optional full call log, and an optional research record.",
      "Eligible findings from cards saved by ordinary free-contributor accounts can appear automatically in AskRigor's public Atlas as soon as the card is saved, written without identifying details and marked “Not checked by supervisors yet” until AskRigor's owner has reviewed them. Findings held back are not shown while held.",
      "Designated developer accounts are an exception: their findings cards stay in the private review queue and are published only after an actual supervisor acceptance or edit; developer enrollment itself is not a review. Findings from a paid private card are published only after AskRigor’s owner accepts them.",
      "An accepted finding stays while it is valid: it is corrected or taken down when someone shows it is wrong, and rewritten or removed if it could identify the person who asked. Findings may name other people, such as study authors, sellers and people who make public health claims; see “People named in the Atlas” below.",
      "Paid private mode sends no research contribution to that path automatically. It may send the research map for that answer only when the person accepts the offer to save its findings and file the map.",
      '<section id="votes-comments"><h2>Votes and comments in the Atlas</h2>',
      "To vote on a finding or comment on it, you sign in with an AskRigor account. AskRigor stores each vote and comment with a key derived from the account, never its email address. Votes are shown only as totals.",
      "A comment is public and is shown with the display name you choose, so don’t post contact details or anything that identifies you or someone else. AskRigor checks comments for contact details and links before showing them, and its owner may hide or remove any comment. You can delete your own votes and comments at any time.",
      "To request deletion of a findings card, send its <code>ARF-####</code> id to the same address. No reason is needed. Deletion removes the card and everything in the card system that ties it to you; findings from the card that AskRigor’s owner has already accepted are written without you, so they stay while they are valid, as described above. Separately kept logs or research records can still hold copies, as described under “Optional research record”.",
      "Effective December 29, 2026",
    ]) expect(privacy).toContain(fragment);
    const terms = await pageHtml("site/terms/index.html");
    for (const fragment of [
      "rather than silently rewritten. Eligible findings from cards saved by ordinary free-contributor accounts can appear automatically in AskRigor's public Atlas as soon as the card is saved, written without identifying details and marked “Not checked by supervisors yet” until AskRigor's owner has reviewed them. Findings held back are not shown while held. Designated developer accounts are an exception: their findings cards stay in the private review queue and are published only after an actual supervisor acceptance or edit; developer enrollment itself is not a review. Findings from a paid private card are published only after AskRigor’s owner accepts them. If you ask to delete a findings card, the card and everything in the card system that ties it to you are removed, and it leaves the Atlas unless AskRigor's owner has already accepted its findings; no reason is needed. If your account holds saved research or a full call log, copies can stay there until you delete them or they expire; the Privacy page says how. An accepted finding stays while it is valid: it is corrected or taken down when someone shows it is wrong, and rewritten or removed if it could identify the person who asked. Findings may name other people, such as study authors, sellers and people who make public health claims; see “Claims about people in the Atlas” below and the privacy notice.</p></section>",
      "<section><h2>Comments in the Atlas</h2><p>Comments in the Atlas must be about the finding. Your own experiences are welcome, and comments are not medical advice. Don’t post contact details, personal information about anyone else, advertising or harassment. AskRigor may hide or remove any comment and stop an account from commenting. By posting a comment you let AskRigor show it in the Atlas, and you can delete it at any time.</p></section>",
      "does not promise attribution, publication, compensation, or a particular outcome",
      "Effective December 29, 2026",
    ]) expect(terms).toContain(fragment);
  });

  // Owner answer 200a (2026-10-30): a de-identified copy, sent only on the person's confirmation, kept apart from the
  // account, opened only by the owner through an AI app, deleted after 90 days or sooner with its code.
  it("limits the 60,000-byte promise to the bounded controlled path", async () => {
    const privacy = await pageHtml("site/privacy/index.html");
    expect(privacy).toContain("In the bounded controlled research path, responses are limited to 60,000 UTF-8 bytes.");
    expect(privacy).not.toContain("Responses are limited to 60,000 UTF-8 bytes.");
  });

  it("says how a shared question and answer is sent, kept and deleted", async () => {
    const privacy = await pageHtml("site/privacy/index.html");
    for (const fragment of [
      '<section id="shared-answer"><h2>Shared questions and answers: a separate, private copy</h2>',
      "Your AI is told to send nothing until you say yes and then confirm the exact copy it shows you. AskRigor can't see whether it asked you.",
      "The AI is told to write the copy and leave out your name and the names of private people you mention, contact details, exact dates, places smaller than a country and anything else that could identify you or those people. It is told to keep public source names and links unless they could identify you or a private person you mention.",
      "AskRigor’s server checks it only for contact details and access tokens, not that it is de-identified, so read it before you confirm.",
      "apart from your account: it does not store which account sent it.",
      "It is never published. Only AskRigor's owner can open it, to make test cases and fixes. The owner opens it through an AI app such as Claude or ChatGPT, so that app's AI processes it too, and what was opened can stay in that chat after AskRigor deletes its copy.",
      "It is deleted after 90 days, or sooner when you ask AskRigor to delete it with the code it gives you when you send it.",
      "counts them in its server’s memory only and does not save that daily counter.",
      "To delete a shared question and answer sooner, ask AskRigor to delete it with the code it gave you when you sent it",
    ]) expect(privacy).toContain(fragment);
    const support = await pageHtml("site/support/index.html");
    expect(support).toContain("<section><h2>Shared questions and answers</h2><p>If you sent AskRigor a de-identified " +
      "copy of a question and its answer, ask AskRigor in the same app to delete it, with the code it gave you when " +
      "you sent it.");
  });

  it("says what Gemini receives when a video is checked, and what the daily ledger holds", async () => {
    // "Check this video" (AskRigor#248), wording proposed for the owner's approval (owner questions page, question 26).
    const privacy = await pageHtml("site/privacy/index.html");
    for (const fragment of [
      "Google Gemini then receives only that video’s public YouTube address, rebuilt from its video ID, and AskRigor’s fixed reading instructions",
      "a follow-up about one moment adds only that time",
      "Gemini never receives the person’s question, words, health details, or identity.",
      "is a list of claims to check, not evidence",
      "A video reading is likewise stored at Google only while Gemini reads",
      "It holds only the day, the limit, the seconds counted, and the update time: no video, request, report, or person.",
      "Google Gemini also processes the public video address and fixed instructions of a video reading.",
    ]) expect(privacy).toContain(fragment);
  });

  it("states the home research boundary", async () => {
    const html = await pageHtml("site/index.html");
    for (const fragment of [
      "does not diagnose", "does not treat or prescribe", "not a substitute for professional advice",
      "provider data may be incomplete, delayed, or unavailable"
    ]) expect(html).toContain(fragment);
  });

  it("states the terms boundary", async () => {
    const html = await pageHtml("site/terms/index.html");
    for (const fragment of [
      "read-only", "lawful use", "no medical, legal, or financial advice", "rate limits",
      "third-party", "as available", "applicable law", "joel@askrigor.com",
      "expressly approved lesson Action", "private feedback"
    ]) expect(html).toContain(fragment);
  });

  it("states reciprocal free use and the paid-private alternative accurately", async () => {
    const privacy = await pageHtml("site/privacy/index.html");
    const terms = await pageHtml("site/terms/index.html");
    for (const document of [privacy, terms]) {
      expect(document.toLowerCase()).toContain("free contributor");
      expect(document.toLowerCase()).toContain("paid private");
      expect(document.toLowerCase()).toContain("deidentified structured research progress");
      expect(document.toLowerCase()).toContain("raw chat");
      expect(document).toContain("no public price or checkout");
    }
    expect(privacy).toContain("Each eligible research-progress proposal first enters a private inbox to wait for review");
    expect(privacy).toContain("Revoking research access stops later research calls and withdraws still-pending proposals");
    expect(terms).toContain("eligible deidentified structured research progress from your use may be submitted");
    expect(terms).toContain("Paid private mode contributes nothing to the shared repository");
  });

  it("offers complete support guidance", async () => {
    const html = await pageHtml("site/support/index.html");
    for (const fragment of [
      "accessibility", "security", "Do not email API keys", "emergency", "local emergency services",
      "joel@askrigor.com"
    ]) expect(html).toContain(fragment);
  });

  it("explains how to report bugs from each app and links to the live public backlog", async () => {
    const html = await pageHtml("site/support/index.html");
    const help = html.match(/<section aria-labelledby="help-improve">([\s\S]*?)<\/section>/u)?.[1];
    for (const app of ["chatgpt", "claude", "gemini"]) {
      expect(help).toContain(`href="/add#${app}"`);
    }
    expect(help).toContain("Report this as a bug to AskRigor.");
    expect(help).toContain("Your AI shows you the report first and sends it only if you say yes. Reports go to AskRigor for private review.");
    expect(help).toContain('href="mailto:joel@askrigor.com?subject=AskRigor%20bug%20report"');
    expect(help).toContain('<a href="https://github.com/u-dont-existDOTcom/AskRigor/issues?q=is%3Aissue+is%3Aopen+label%3Abug">open bug reports</a>');
    expect(help).toContain('<a href="https://github.com/u-dont-existDOTcom/AskRigor/issues?q=is%3Aissue+is%3Aopen+label%3Apriority">what gets fixed first</a>');
    expect(help).toContain('<a href="https://github.com/u-dont-existDOTcom/AskRigor/issues?q=is%3Aissue+is%3Aopen+label%3Abug+sort%3Areactions-%2B1-desc">most-voted reports</a>');
    expect(help).toContain('<a href="https://github.com/u-dont-existDOTcom/AskRigor/issues?q=is%3Aissue+is%3Aopen">Browse the public issues on GitHub</a>');
    const mostVotedLink = help?.match(/href="([^"]+)">most-voted reports<\/a>/u)?.[1];
    expect(new URL(mostVotedLink!).searchParams.get("q")).toBe("is:issue is:open label:bug sort:reactions-+1-desc");
    expect(help).toContain("A thumbs-up on a report is a vote.");
    expect(help).toContain("Reports sent from the apps are reviewed privately and are not listed here.");
    expect(help).not.toMatch(/\b\d+\s+open (?:bug reports|public issues)\b/u);
    expect(help).toContain('href="/atlas/share">share what you tried and what happened</a>');
    expect(help).toContain("What one person noticed can't tell a remedy from time, luck or hope, " +
      "but it can give others a lead to investigate.");
    expect(html).not.toContain("N=1");
    expect(help?.split("<h3>Coming to AskRigor</h3>")[1]).toContain("<strong>A forum.</strong>");
    expect(help?.split("<h3>Coming to AskRigor</h3>")[1]).not.toContain("/atlas/share");
  });

  it("adds pledge examples and preserves the approved support wording and payment methods", async () => {
    const html = await pageHtml("site/support/index.html");
    const pledge = html.match(/<section aria-labelledby="pledge">([\s\S]*?)<\/section>/u)?.[1];
    for (const example of ["Fix a complex bug", "Put out a release", "Improve a research rule"]) {
      expect(pledge).toContain(example);
    }
    expect(pledge).toContain("Our rough estimate, not yet measured: a bug fix costs about $10 on average, " +
      "including the maintainer's time to review it. The cost varies with the complexity of the bug.");
    expect(pledge).not.toContain("<strong>$10 on average</strong>");
    expect(pledge).toContain("look at traditional and folk practices still in use");
    expect(html).toContain("it isn't a donation to a charity, and it isn't tax-deductible.");
    expect(html).toContain('href="https://buy.stripe.com/4gMfZg0Hk8MebbW9z17Vm00"');
    expect(html).toContain('href="https://github.com/sponsors/u-dont-existDOTcom"');
    expect(html).toContain('href="bitcoin:3MqdnSoHBAJbwo3DgZByHPjg3iFQaXyK9f"');
  });

  it("explains how AI-plan costs will be measured", async () => {
    const html = await pageHtml("site/support/index.html");
    const pledge = html.match(/<section aria-labelledby="pledge">([\s\S]*?)<\/section>/u)?.[1];
    expect(pledge).toContain("<p>We haven't yet measured what these jobs cost. When we do, we'll count only the AI plans: each plan's weekly cost (monthly price × 12 ÷ 52) times the share of its weekly usage limit the job used, then add the amounts.</p>");
  });

  it("lets the long Gemini connector address itself wrap on narrow sign-in help screens", async () => {
    const css = await pageHtml("site/assets/site.css");
    expect(css).toContain("#gemini-sign-in code { overflow-wrap: anywhere; }");
  });

  it("shows both recovery paths without JavaScript and links back to the Gemini setup steps", async () => {
    const html = await pageHtml("site/sign-in-help/index.html");
    expect(html).toContain('<p id="restart-sign-in">Return to the app');
    expect(html).toContain("Skip bookmarks, old sign-in links and the browser’s back button.");
    expect(html).toContain('<p id="gemini-sign-in">Adding AskRigor to Gemini? Remove it and add it again with this address: ' +
      '<code>https://mcp.askrigor.com/mcp/gemini</code>. <a href="/add#gemini">Follow the Gemini setup steps</a>.');
    expect(html.indexOf('id="restart-sign-in"')).toBeLessThan(html.indexOf('id="gemini-sign-in"'));
    const add = await pageHtml("site/add/index.html");
    const geminiSection = add.match(/<section aria-labelledby="gemini">([\s\S]*?)<\/section>/u)?.[1];
    expect(geminiSection).toContain('<a href="/sign-in-help">If Gemini shows a sign-in error</a>');
  });

  it("gives the dated Grok sign-in result without setup instructions", async () => {
    const add = await pageHtml("site/add/index.html");
    const grok = add.match(/<section aria-labelledby="grok">([\s\S]*?)<\/section>/u)?.[1];
    expect(grok?.trim()).toBe(
      '<h2 id="grok">In Grok: not yet</h2>\n' +
      "      <p>Grok's website can't use AskRigor yet. As of December 2026, Grok's website saves AskRigor as a custom " +
      "connector but never opens AskRigor's sign-in, so research can't start. We have reported it to xAI, " +
      "and we'll add the steps here once a real try works.</p>");
    expect(grok).not.toMatch(/<(?:ol|ul|li)\b/iu);
  });

  const googleClient = "https://accountlinking.google.com/clientidmetadata/example";

  it.each([
    ["a Google client ID", { client_id: googleClient }, true],
    ["an unregistered Google client in the description", { error_description: `Unknown client: ${googleClient}` }, true],
    ["a missing sign-in session", { error: "invalid_request", error_description: "You may have pressed the back button." }, false],
    ["a lookalike client host", { client_id: "https://accountlinking.google.com.example/clientidmetadata/example" }, false],
    ["a Google URL outside the client metadata path", { client_id: "https://accountlinking.google.com/other" }, false],
    ["an unrelated description containing the URL", { error_description: `See ${googleClient}` }, false],
    ["a clean visit", {}, false]
  ] as const)("orders the sign-in help for %s", async (_label, parameters, geminiFirst) => {
    const html = await pageHtml("site/sign-in-help/index.html");
    const script = /<script\b[^>]*>([\s\S]*?)<\/script\b[^>]*>/iu.exec(html)?.[1];
    if (!script) throw new Error("Missing sign-in help script");

    const query = new URLSearchParams(parameters).toString();
    const replaceState = vi.fn();
    const before = vi.fn();
    const gemini = {};
    const elements = { "restart-sign-in": { before }, "gemini-sign-in": gemini };
    const getElementById = vi.fn((id: keyof typeof elements) => elements[id]);
    runInNewContext(script, {
      URLSearchParams,
      document: { getElementById },
      window: {
        location: { search: query ? `?${query}` : "", pathname: "/sign-in-help", hash: "#content" },
        history: { replaceState }
      }
    });

    expect(getElementById.mock.calls).toEqual(geminiFirst ? [["restart-sign-in"], ["gemini-sign-in"]] : []);
    expect(before.mock.calls).toEqual(geminiFirst ? [[gemini]] : []);
    expect(replaceState.mock.calls).toEqual(query ? [[null, "", "/sign-in-help#content"]] : []);
  });

  it("points crawlers to the sitemap of reviewed findings and lets them read every finding page's noindex", async () => {
    const robots = await readFile(rootFile("site/robots.txt"), "utf8");
    expect(validateRobots(robots)).toEqual([]);
    expect(robots).toContain("Sitemap: https://askrigor.com/atlas/sitemap.xml");
    for (const blocked of ["Disallow: /", "Disallow: /atlas/findings", "Disallow: /atlas/topics/", "Disallow: /atlas"]) {
      expect(validateRobots(`User-agent: *\n${blocked}\nDisallow: /atlas/search\nSitemap: https://askrigor.com/atlas/sitemap.xml\n`),
        blocked).toHaveLength(1);
    }
    expect(validateRobots("User-agent: *\n")).toHaveLength(2);
  });

  it("ships accessible responsive styles", async () => {
    const css = await readFile(rootFile("site/assets/site.css"), "utf8");
    expect(css).toContain(":focus-visible");
    expect(css).toContain("prefers-reduced-motion");
    expect(css).toContain("prefers-color-scheme: dark");
    expect(css).toContain("max-width");
    expect(css).toMatch(/@media\s*\([^)]*(?:48rem|[0-4]?\d(?:\.\d+)?rem)[^)]*\)/);
  });
});
