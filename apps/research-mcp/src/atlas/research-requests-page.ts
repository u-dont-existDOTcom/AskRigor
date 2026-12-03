import type { AtlasResearchRequestView, ResearchProgressStage } from "@askrigor/evidence-repository";
import { REQUEST_CATEGORIES, researchRequestProposalSchema, type RequestCategory } from "./research-request-contract.js";
import { sourceIdentifierOf } from "./page-data.js";
import { RESEARCH_REQUESTS_PATH, html, page, sourceLink, type AtlasPageReader } from "./pages.js";
import { commentProblem } from "./participation.js";

const legacyDesignSafety = "This is a research design sketch, not an exposure protocol or an invitation to self-experiment. No particular compound, effect or safety claim is assumed to have been established. A qualified team would need to assess feasibility, safety, ethics and statistical power before testing.";
const submissionsClosed = html`New research requests will be proposed from checked AskRigor research; that route isn't open yet.`;

/**
 * First, deliberately small research-request directory: curated questions, not evidence records.
 * Requests are not taken by email (owner answer 465 2b, 3 Dec 2026).
 * No public submissions, new user records, automatic publication, payments or tracking are added.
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

const researchCommunityLede = html`AskRigor doesn't fund or carry out this research: these are ideas for the research community to take up, with no guarantee that anyone will.`;
const introduction = html`<p class="lede">Ideas for important unanswered research questions, for anyone looking for a study to undertake. AskRigor checks existing research and hosts proposals. AskRigor does not commission the proposed studies or recruit participants. These are proposed investigations, not established findings or recommendations to try treatments. ${researchCommunityLede}</p>`;
const submit = (enabled: boolean) => html`<section aria-labelledby="submit-request"><h2 id="submit-request">Propose a question through AskRigor</h2>
<p>${enabled ? "After researching in the AskRigor plugin, ask it to check whether an important question remains unanswered and propose a research request. It must check the literature and show you the exact anonymous public proposal for your explicit approval before submission. No email is needed." : submissionsClosed}</p>
<p>Search coverage is shown with each checked proposal. A search can miss studies; a checked gap is not proof that no relevant study exists anywhere. Do not include identifying or private details.</p></section>`;

export function renderAtlasResearchRequests(reader?: AtlasPageReader): string {
  return page({
    path: RESEARCH_REQUESTS_PATH,
    title: "Research requests | AskRigor Atlas",
    description: "Unanswered research questions, proposed experiments and ways for researchers to collaborate.",
    current: "research-requests",
    reader,
    body: html`<p class="breadcrumbs"><a href="/atlas">Atlas</a></p>
<h1>Research requests</h1>
<p class="lede">Questions that could benefit from new research. These are proposed investigations, not established findings or recommendations to try treatments. A listing does not mean a study has been approved, funded or started. ${researchCommunityLede}</p>
<section aria-labelledby="open-requests">
<h2 id="open-requests">Open research requests</h2>
${requests.map((request) => html`<article id="${request.id.toLowerCase()}" class="notice">
<p class="eyebrow">${request.id} · ${request.status}</p>
<h3>${request.title}</h3>
<h4>Why a new study may help</h4>
<p>${request.gap}</p>
<h4>Proposed design for researchers to evaluate</h4>
<ol>${request.design.map((step) => html`<li>${step}</li>`)}</ol>
<p>${legacyDesignSafety}</p>
<h4>Related studies</h4>
<ul>${request.references.map((ref) => html`<li><a href="${ref.href}">${ref.label}</a></li>`)}</ul>
</article>`)}
</section>
<section aria-labelledby="submit-request">
<h2 id="submit-request">Propose a question</h2>
<p>${submissionsClosed}</p>
</section>
<section aria-labelledby="other-platforms">
<h2 id="other-platforms">Other places to take an idea</h2>
<p>AskRigor focuses on evidence gaps and study design. Existing services can help with the next step; they are independent of AskRigor and have their own submission rules.</p>
<ul>
<li><a href="https://researchidea.org/share">Research Idea</a> — register an unanswered scholarly question for researchers or students to take forward.</li>
<li><a href="https://psysciacc.org/submit.html">Psychological Science Accelerator</a> — check for open calls for psychology research proposals.</li>
<li><a href="https://www.researchhub.com/fund">ResearchHub</a> and <a href="https://experiment.com/">Experiment</a> — explore funding options once there is a research team and a feasible project.</li>
</ul>
<p>The Atlas does not collect research funds through this page.</p>
</section>`,
  });
}

export const researchRequestPath = (id:string) => RESEARCH_REQUESTS_PATH + "/" + id;
const categoryLabel = (category: unknown) => typeof category === "string" && Object.hasOwn(REQUEST_CATEGORIES,category) ?
  REQUEST_CATEGORIES[category as RequestCategory] : REQUEST_CATEGORIES.other;
const queryPath = (category: string|null,newest:boolean,offset:number) =>
  RESEARCH_REQUESTS_PATH+"?"+new URLSearchParams({...(category ? {category}:{}),sort:newest?"new":"priority",offset:String(offset)});
const label = (row:AtlasResearchRequestView) => row.proposal.legacy === true ? "Earlier curated idea — new gap check not completed" : "Search coverage checked — proposed investigation";
const count = (row:AtlasResearchRequestView) => row.votes + (row.votes===1?" priority vote":" priority votes");
const progressLabels: Record<ResearchProgressStage,string> = {
  in_progress:"Being researched", completed:"Research completed", paused:"Research paused",
};
const progressSummary = (row:AtlasResearchRequestView) => {
  const {inProgress,completed,paused}=row.progress;
  return [
    ...(inProgress?[inProgress+" underway"]:[]), ...(completed?[completed+" completed"]:[]),
    ...(paused?[paused+" paused"]:[]),
  ].join(" · ") || "No research progress reported yet";
};


export function renderResearchRequestDirectory(rows:AtlasResearchRequestView[],category:string|null,newest:boolean,offset:number,reader?:AtlasPageReader,enabled=true):string {
  return page({path:RESEARCH_REQUESTS_PATH,title:"Research requests | AskRigor Atlas",description:"Ideas for independent researchers",
    current:"research-requests",reader,body:html`<p class="breadcrumbs"><a href="/atlas">Atlas</a></p><h1>Research requests</h1>${introduction}
${submit(enabled)}
<section><h2>Browse proposals</h2><form method="get" action="${RESEARCH_REQUESTS_PATH}">
<label for="category">Category</label><select id="category" name="category"><option value="">All categories</option>
${Object.entries(REQUEST_CATEGORIES).map(([key,text])=>html`<option value="${key}"${category===key?html` selected`:""}>${text}</option>`)}</select>
<label for="sort">Sort by</label><select id="sort" name="sort"><option value="priority"${!newest?html` selected`:""}>Most priority votes</option><option value="new"${newest?html` selected`:""}>Newest</option></select><button type="submit">Filter</button></form>
<p>Votes indicate public interest in researching a question, not scientific validity. Research progress counts are contributor reports, not independently verified statuses.</p>
${rows.length===0?html`<p>No proposals in this view.</p>`:rows.map(row=>html`<article class="notice"><p class="eyebrow">${row.id} · ${categoryLabel(row.proposal.category)} · ${label(row)}</p>
<h3><a href="${researchRequestPath(row.id)}">${String(row.proposal.question??"")}</a></h3><p>${String(row.proposal.importance??"")}</p><p>${count(row)} · ${progressSummary(row)} · <a href="${researchRequestPath(row.id)}">Read and discuss</a></p></article>`)}
<p>${offset>0?html`<a href="${queryPath(category,newest,Math.max(0,offset-50))}">Previous</a>`:""} ${rows.length===50&&offset<10000?html`<a href="${queryPath(category,newest,offset+50)}">Next</a>`:""}</p></section>`});
}

export function renderResearchRequestDetail(row:AtlasResearchRequestView, offset:number, reader?:AtlasPageReader, token?:string, moderate=false, writesEnabled=true):string {
  const path=researchRequestPath(row.id);
  const proposal=row.proposal.legacy===true?undefined:researchRequestProposalSchema.parse(row.proposal);
  const p=proposal??row.proposal;
  const closest=proposal?.closest??(Array.isArray(p.closest)?p.closest as {id:string;difference:string}[]:[]);
  const button=(action:string,title:string,comment?:string)=>html`<form method="post" action="${path}/action"><input type="hidden" name="csrf" value="${token??""}"><input type="hidden" name="action" value="${action}">${comment?html`<input type="hidden" name="comment" value="${comment}">`:""}<button type="submit">${title}</button></form>`;

  const progressButton=(action:string,title:string,id?:string)=>html`<form method="post" action="${path}/action"><input type="hidden" name="csrf" value="${token??""}"><input type="hidden" name="action" value="${action}">${id?html`<input type="hidden" name="progress" value="${id}">`:""}<button type="submit">${title}</button></form>`;
  const own=row.ownProgress;
  const researchProgress=html`<section><h2>Research progress</h2><p>${progressSummary(row)}.</p>
  <p>These are reports from signed-in contributors. AskRigor has not verified their identities, project status or conclusions. A completed study does not necessarily answer the question or remove the need for replication.</p>
  ${token&&writesEnabled?html`<form method="post" action="${path}/action"><input type="hidden" name="csrf" value="${token}"><input type="hidden" name="action" value="progress">
  <h3>${own?"Update your research report":"Report your research on this question"}</h3>
  <label for="progress-stage">Research status</label><select id="progress-stage" name="stage" required>${Object.entries(progressLabels).map(([key,label])=>html`<option value="${key}"${(own?.stage??"in_progress")===key?html` selected`:""}>${label}</option>`)}</select>
  <label for="progress-body">Details: study design, progress, limitations or results</label><textarea id="progress-body" name="body" maxlength="2000" required>${own?.body??""}</textarea>
  <label for="progress-reference">Optional public study registration, protocol, preprint or publication identifier (DOI, PMID, PMCID or NCT)</label><input id="progress-reference" name="reference" maxlength="400" value="${own?.reference??""}">
  <p>Only report your own team's work here. Do not include participant data, private details, contact information or recruitment requests. Use the discussion to suggest studies by other teams.</p>
  <label><input type="checkbox" name="confirm" value="yes" required> Publish this anonymous research update and its reference on Atlas.</label><button type="submit">Save public research update</button></form>
  `:writesEnabled&&reader?.signInHref?html`<a href="${reader.signInHref}">Sign in to report research progress</a>`:""}
  ${token&&own?progressButton("delete_progress","Remove my research update"):""}
  ${row.updates.filter(update=>commentProblem(update.body)===undefined).map(update=>{
    const identifier=update.reference?sourceIdentifierOf(update.reference):undefined;
    const link=identifier&&sourceLink(identifier);
    return html`<article class="notice"><h3>${progressLabels[update.stage]} — reported</h3><p class="eyebrow">Updated ${update.updatedAt.slice(0,10)}${moderate?" · "+update.flags+" flags":""}</p>
    <p>${update.body}</p>${link?html`<p>Public reference supplied by contributor: <a href="${link.href}">${link.text}</a>. Not independently checked.</p>`:html`<p>No public study reference supplied.</p>`}
    ${token&&writesEnabled&&!update.owned?progressButton("flag_progress","Flag research update",update.id):""}${token&&moderate?progressButton("moderate_progress","Moderator: remove research update",update.id):""}</article>`;
  })}</section>`;
  return page({path,title:String(p.question)+" | AskRigor Atlas",description:"Proposed research, not an established finding",current:"research-requests",reader,
  body:html`<p class="breadcrumbs"><a href="${RESEARCH_REQUESTS_PATH}">Research requests</a></p>
<p class="eyebrow">${row.id} · ${categoryLabel(p.category)} · ${label(row)}</p>
<h1>${String(p.question)}</h1>${introduction}
<section><h2>Why this matters</h2><p>${String(p.importance)}</p><h2>Evidence gap</h2><p>${String(p.gap)}</p>
<h2>Proposed study design</h2><p>${String(p.design)}</p><p>${row.proposal.legacy === true ? legacyDesignSafety : "A qualified independent research team would need to assess feasibility, ethics and safety."}</p>
<h2>Limitations</h2><p>${String(p.limitations)}</p>
<h2>Closest studies</h2><ul>${closest.map(s=>{const id=sourceIdentifierOf(s.id);const link=id&&sourceLink(id);return html`<li>${link?html`<a href="${link.href}">${link.text}</a>`:s.id} — ${s.difference}</li>`})}</ul>
${proposal?html`<h2>Checked search coverage</h2><p>Checked on ${proposal.checkedOn}. AskRigor verified the signed search records; the researching AI assessed relevance, screening and the gap. This is not an independent guarantee of novelty.</p>
<ul>${proposal.searches.map(s=>html`<li>${s.database} · ${s.searchedOn} · ${s.returned} records returned, ${s.screened} declared screened<br><code>${s.query}</code></li>`)}</ul>${proposal.registryReason?html`<p>Trial registry: ${proposal.registryReason}</p>`:""}`:""}</section>
<section><h2>Research priority</h2><p>${count(row)}. A vote expresses interest, not evidence of an effect.</p>
${token&&(writesEnabled||row.voted)?button(row.voted?"unvote":"vote",row.voted?"Remove my priority vote":"Vote to prioritize this research"):reader?.signInHref?html`<a href="${reader.signInHref}">Sign in to vote or comment</a>`:""}
${token&&row.owned?button("withdraw","Withdraw my proposal and its discussion"):""}
${token&&moderate?button("moderate","Moderator: remove proposal"):""}</section>
${researchProgress}
<section><h2>Discussion</h2><p>Suggest better methods or identify existing studies that answer the question. Comments are anonymous and public. Do not post private details, contact information or links; cite study identifiers.</p>
${token&&writesEnabled?html`<form method="post" action="${path}/action"><input type="hidden" name="csrf" value="${token}"><input type="hidden" name="action" value="comment"><label for="comment-body">Your comment</label><textarea id="comment-body" name="body" maxlength="2000" required></textarea><button type="submit">Post public comment</button></form>`:""}
${row.comments.filter(c=>commentProblem(c.body)===undefined).map(c=>html`<article class="notice"><p class="eyebrow">Anonymous · ${c.createdAt.slice(0,10)}${moderate?" · "+c.flags+" flags":""}</p><p>${c.body}</p>${token?(c.owned?button("delete","Delete my comment",c.id):writesEnabled?button("flag","Flag comment",c.id):""):""}${token&&moderate?button("moderate","Moderator: remove comment",c.id):""}</article>`)}
<p>${offset>0?html`<a href="${path+"?offset="+Math.max(0,offset-50)}">Newer discussion and research updates</a>`:""} ${(row.comments.length===50||row.updates.length===50)&&offset<10000?html`<a href="${path+"?offset="+(offset+50)}">Older discussion and research updates</a>`:""}</p></section>`});
}
