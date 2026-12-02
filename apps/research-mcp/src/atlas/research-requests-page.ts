import { RESEARCH_REQUESTS_PATH, html, page, type AtlasPageReader } from "./pages.js";

/**
 * First, deliberately small research-request directory: curated questions, not evidence records.
 * New questions and offers of collaboration go to the existing public support mailbox. No
 * public submissions, new user records, automatic publication, payments or tracking are added.
 */
const requests = [
  {
    id: "RR-0001",
    status: "Proposed — seeking a research team",
    title: "Can attention and expectations change awareness of effects from minimally detectable inhaled stimuli?",
    gap: "Studies have examined awareness of an ambient coffee smell, mood during chamomile exposure, and expectations during active pain treatment. These are related questions, not a direct test of whether attention masks an independently established effect when people cannot readily detect the exposure.",
    design: [
      "First establish a reproducible, practically meaningful effect against a matched sham in an independent sample, including the proportion of responders. Select a stimulus with an established safety basis for the exposure route, measurable delivery and minimal detectable sensory cues. Being odorless does not establish that a substance is airborne or safe to inhale.",
      "In a new sample, randomly vary actual exposure (active or sham), attention and expectations. Match tasks, breathing and delivered dose, cover stories and all accompanying procedures. Use appropriate ethics review, informed consent for any incomplete disclosure, and debriefing.",
      "Collect unprompted descriptions of bodily or mental changes first, then standardized ratings, relevant objective outcomes and checks of actual exposure awareness. Prespecify comparisons that separate awareness or reporting from changes in the response itself.",
    ],
    references: [
      { label: "Forster and Spence (2018) — awareness of an unexpected coffee odor", href: "https://pubmed.ncbi.nlm.nih.gov/30067445/" },
      { label: "Moss and colleagues (2006) — Roman chamomile and expectancy", href: "https://doi.org/10.1016/j.ijat.2006.04.002" },
      { label: "Bingel and colleagues (2011) — expectations during active analgesia", href: "https://pubmed.ncbi.nlm.nih.gov/21325618/" },
    ],
  },
] as const;

const mailbox = "joel@askrigor.com";
const proposalMail = (subject: string, body: string) =>
  `mailto:${mailbox}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
const submitHref = proposalMail("Atlas research request", [
  "Research question:",
  "Why does it matter?",
  "What existing research is relevant? (public citations only)",
  "What would a study need to compare or measure?",
  "May AskRigor publish a de-identified version after review? (yes/no)",
].join("\n\n"));

export function renderAtlasResearchRequests(reader?: AtlasPageReader): string {
  return page({
    path: RESEARCH_REQUESTS_PATH,
    title: "Research requests | AskRigor Atlas",
    description: "Unanswered research questions, proposed experiments and ways for researchers to collaborate.",
    current: "research-requests",
    reader,
    body: html`<p class="breadcrumbs"><a href="/atlas">Atlas</a></p>
<h1>Research requests</h1>
<p class="lede">Questions that could benefit from new research. These are proposed investigations, not established findings or recommendations to try treatments. A listing does not mean a study has been approved, funded or started.</p>
<section aria-labelledby="open-requests">
<h2 id="open-requests">Open research requests</h2>
${requests.map((request) => html`<article id="${request.id.toLowerCase()}" class="notice">
<p class="eyebrow">${request.id} · ${request.status}</p>
<h3>${request.title}</h3>
<h4>Why a new study may help</h4>
<p>${request.gap}</p>
<h4>Proposed design for researchers to evaluate</h4>
<ol>${request.design.map((step) => html`<li>${step}</li>`)}</ol>
<p>This is a research design sketch, not an exposure protocol or an invitation to self-experiment. No particular compound, effect or safety claim is assumed to have been established. A qualified team would need to assess feasibility, safety, ethics and statistical power before testing.</p>
<h4>Related studies</h4>
<ul>${request.references.map((ref) => html`<li><a href="${ref.href}">${ref.label}</a></li>`)}</ul>
<p><a href="${proposalMail(`Atlas research collaboration: ${request.id}`, "I would like to discuss, critique, or investigate this research request.\n\nPublic research or institutional information (optional):")}">Contact AskRigor about this request</a></p>
</article>`)}
</section>
<section aria-labelledby="submit-request">
<h2 id="submit-request">Propose a question</h2>
<p>Describe the unanswered question, why it matters, existing research, and the comparison or outcome that could resolve it. We review requests before listing them and seek explicit permission to publish a de-identified version. Please do not send health records, identifying stories, private research data or credentials.</p>
<p><a href="${submitHref}">Email a research request</a> to ${mailbox}. This opens your own email program; nothing is submitted or stored by this page. Sending email reveals your sender address to AskRigor. No request is automatically published.</p>
<p>Already have a researcher or a public proposal? Send its public link so the listing can point to the original instead of duplicating it. If evidence answers a question, send the public study citation so its status can be reviewed.</p>
</section>
<section aria-labelledby="other-platforms">
<h2 id="other-platforms">Other places to take an idea</h2>
<p>AskRigor focuses on evidence gaps and study design. Existing services can help with the next step; they are independent of AskRigor and have their own submission rules.</p>
<ul>
<li><a href="https://researchidea.org/share">Research Idea</a> — register an unanswered scholarly question for researchers or students to take forward.</li>
<li><a href="https://psysciacc.org/submit.html">Psychological Science Accelerator</a> — check for open calls for psychology research proposals.</li>
<li><a href="https://www.researchhub.com/fund">ResearchHub</a> and <a href="https://experiment.com/">Experiment</a> — explore funding options once there is a research team and a feasible project.</li>
</ul>
<p>There is no fee to email a request to AskRigor, no funding commitment, and no guarantee a researcher will take it up. The Atlas does not collect research funds through this page.</p>
</section>`,
  });
}
