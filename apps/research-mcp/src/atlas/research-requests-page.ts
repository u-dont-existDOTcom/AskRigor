import type { AtlasResearchRequestView, ResearchProgressStage, PendingResearchRequestText, PendingResearchRequestQueue, PendingResearchRequestKind } from "@askrigor/evidence-repository";
import { REQUEST_CATEGORIES, researchRequestProposalSchema, type RequestCategory, type ResearchRequestProposal } from "./research-request-contract.js";
import { sourceIdentifierOf } from "./page-data.js";
import { RESEARCH_REQUESTS_PATH, html, page, sourceLink, type AtlasPageReader } from "./pages.js";
import { commentProblem } from "./participation.js";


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

export function renderAtlasResearchRequests(reader?: AtlasPageReader): string {
  return page({
    path: RESEARCH_REQUESTS_PATH,
    title: "Proposed new studies | AskRigor Atlas",
    description: "Unanswered research questions, proposed experiments and ways for researchers to collaborate.",
    current: "research-requests",
    reader,
    body: html`<p class="breadcrumbs"><a href="/atlas">Atlas</a></p>
<h1>Proposed new studies</h1>
<p class="lede">Questions that could benefit from new research. These are proposed investigations, not established findings or recommendations to try treatments. A listing does not mean a study has been approved, funded or started. AskRigor doesn't fund or carry out this research: these are ideas for the research community to take up, with no guarantee that anyone will.</p>
<p>New study proposals through AskRigor aren't open yet. They will come from checked AskRigor research. The Atlas does not collect research funds through this page. To ask your AI about existing research instead, <a href="https://askrigor.com/add">add AskRigor to your AI</a>.</p>
<section aria-labelledby="open-requests">
<h2 id="open-requests">Study proposals</h2>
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
</article>`)}
</section>
<section aria-labelledby="other-platforms">
<h2 id="other-platforms">Other places to take an idea</h2>
<p>AskRigor focuses on evidence gaps and study design. Existing services can help with the next step; they are independent of AskRigor and have their own submission rules.</p>
<ul>
<li><a href="https://researchidea.org/share">Research Idea</a> — register an unanswered scholarly question for researchers or students to take forward.</li>
<li><a href="https://psysciacc.org/submit.html">Psychological Science Accelerator</a> — check for open calls for psychology research proposals.</li>
<li><a href="https://www.researchhub.com/fund">ResearchHub</a> and <a href="https://experiment.com/">Experiment</a> — explore funding options once there is a research team and a feasible project.</li>
</ul>
</section>`,
  });
}

const legacyDesignSafety = "This is a research design sketch, not an exposure protocol or an invitation to self-experiment. No particular compound, effect or safety claim is assumed to have been established. A qualified team would need to assess feasibility, safety, ethics and statistical power before testing.";
const submissionsClosed = html`New study proposals through AskRigor aren't open yet. They will come from checked AskRigor research.`;
const researchCommunityLede = html`AskRigor doesn't fund or carry out this research: these are ideas for the research community to take up, with no guarantee that anyone will.`;
const introduction = html`<p class="lede">Ideas for important unanswered research questions, for anyone looking for a study to undertake. For new proposals, the AI looked for existing studies; AskRigor confirmed its searches. AskRigor hosts the proposals. AskRigor does not commission the proposed studies or recruit participants. These are proposed investigations, not established findings or recommendations to try treatments. ${researchCommunityLede}</p>`;
const submit = (enabled: boolean) => html`<section aria-labelledby="submit-request"><h2 id="submit-request">${enabled ? "Propose a new study through AskRigor" : "Submitting new study proposals — not open"}</h2>
<p>${enabled ? "If your AI finds an important unanswered question during AskRigor research, it may offer to propose it. It must show you the exact text and ask for your clear yes. AskRigor reads it privately first and, if approved, publishes it without your name." : submissionsClosed} The Atlas does not collect research funds through this page. To ask your AI about existing research instead, <a href="https://askrigor.com/add">add AskRigor to your AI</a>.</p>
<p>Each new proposal shows which searches ran. A search can miss studies; not finding a study is not proof that none exists. Do not include identifying or private details.</p></section>`;

export const researchRequestPath = (id:string) => RESEARCH_REQUESTS_PATH + "/" + id;
const categoryLabel = (category: unknown) => typeof category === "string" && Object.hasOwn(REQUEST_CATEGORIES,category) ?
  REQUEST_CATEGORIES[category as RequestCategory] : REQUEST_CATEGORIES.other;
const queryPath = (category: string|null,newest:boolean,offset:number) =>
  RESEARCH_REQUESTS_PATH+"?"+new URLSearchParams({...(category ? {category}:{}),sort:newest?"new":"priority",offset:String(offset)});
const label = (row:AtlasResearchRequestView) => !row.reviewed ? "Waiting for reading — visible only to you" : row.proposal.legacy === true ? "Earlier idea — new literature check not completed" : "Searches confirmed — proposed investigation";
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


export function renderResearchRequestDirectory(rows:AtlasResearchRequestView[],category:string|null,newest:boolean,offset:number,reader?:AtlasPageReader,enabled=true,reviewCount?: number):string {
  return page({path:RESEARCH_REQUESTS_PATH,title:"Proposed new studies | AskRigor Atlas",description:"Ideas for independent researchers",
    current:"research-requests",reader,noindex: rows.some(row=>!row.reviewed),body:html`<p class="breadcrumbs"><a href="/atlas">Atlas</a></p><h1>Proposed new studies</h1>${introduction}
${submit(enabled)}
${reviewCount!==undefined?html`<p><a href="${RESEARCH_REQUESTS_PATH}/review">Read submissions before publication (${reviewCount} waiting)</a></p>`:""}
<section><h2>Browse proposals</h2><form method="get" action="${RESEARCH_REQUESTS_PATH}">
<label for="category">Category</label><select id="category" name="category"><option value="">All categories</option>
${Object.entries(REQUEST_CATEGORIES).map(([key,text])=>html`<option value="${key}"${category===key?html` selected`:""}>${text}</option>`)}</select>
<label for="sort">Sort by</label><select id="sort" name="sort"><option value="priority"${!newest?html` selected`:""}>Most priority votes</option><option value="new"${newest?html` selected`:""}>Newest</option></select><button type="submit">Filter</button></form>
<p>Votes indicate public interest in researching a question, not scientific validity. Research progress counts are contributor reports, not independently verified statuses.</p>
${rows.length===0?html`<p>No proposals in this view.</p>`:rows.map(row=>html`<article class="notice"><p class="eyebrow">${row.id} · ${categoryLabel(row.proposal.category)} · ${label(row)}</p>
<h3><a href="${researchRequestPath(row.id)}">${String(row.proposal.question??"")}</a></h3><p>${String(row.proposal.importance??"")}</p><p>${count(row)} · ${progressSummary(row)} · <a href="${researchRequestPath(row.id)}">${row.reviewed?"Read and discuss":"Read your proposal"}</a></p></article>`)}
<p>${offset>0?html`<a href="${queryPath(category,newest,Math.max(0,offset-50))}">Previous</a>`:""} ${rows.length===50&&offset<10000?html`<a href="${queryPath(category,newest,offset+50)}">Next</a>`:""}</p></section><section aria-labelledby="other-platforms">
<h2 id="other-platforms">Other places to take an idea</h2>
<p>AskRigor focuses on evidence gaps and study design. Existing services can help with the next step; they are independent of AskRigor and have their own submission rules.</p>
<ul>
<li><a href="https://researchidea.org/share">Research Idea</a> — register an unanswered scholarly question for researchers or students to take forward.</li>
<li><a href="https://psysciacc.org/submit.html">Psychological Science Accelerator</a> — check for open calls for psychology research proposals.</li>
<li><a href="https://www.researchhub.com/fund">ResearchHub</a> and <a href="https://experiment.com/">Experiment</a> — explore funding options once there is a research team and a feasible project.</li>
</ul>
</section>`});
}

function proposalBody(p: Record<string, unknown>, proposal: ResearchRequestProposal | undefined, legacy: boolean, review=false) {
  const closest=proposal?.closest??(Array.isArray(p.closest)?p.closest as {id:string;difference:string}[]:[]);
  const databases={pubmed:"PubMed",europepmc:"Europe PMC",openalex:"OpenAlex",ctgov:"ClinicalTrials.gov"} as const;
  const heading=(title:string)=>review?html`<h3>${title}</h3>`:html`<h2>${title}</h2>`;
  return html`${heading("Why this matters")}<p>${String(p.importance)}</p>${heading("Evidence gap")}<p>${String(p.gap)}</p>
${heading("Proposed study design")}${legacy?html`<ol>${requests[0].design.map(step=>html`<li>${step}</li>`)}</ol>`:html`<p>${String(p.design)}</p>`}<p>${legacy ? legacyDesignSafety : "A qualified independent research team would need to assess feasibility, ethics and safety."}</p>
${heading("Limitations")}<p>${String(p.limitations)}</p>
${heading("Closest studies")}<ul>${closest.map(s=>{const id=sourceIdentifierOf(s.id);const link=id&&sourceLink(id);return html`<li>${link?html`<a href="${link.href}">${review?s.id:link.text}</a>`:s.id} — ${s.difference}</li>`})}</ul>
${proposal?html`${heading("Searches confirmed")}<p>Confirmed on ${proposal.checkedOn}. AskRigor confirmed that the searches ran. The AI assessed which results were relevant and what was missing. A search can miss studies.</p>
<ul>${proposal.searches.map(s=>html`<li>${databases[s.database]} · ${s.searchedOn}<p>${s.returned} results found; the AI says it looked through ${s.screened} of them.</p><p>Search words: ${s.query}</p></li>`)}</ul>${proposal.registryReason?html`<p>Trial registry: ${proposal.registryReason}</p>`:""}`:""}${review && proposal?html`<p>Human trial: ${proposal.humanTrial?"Yes":"No"}</p>`:""}`;
}

export function renderResearchRequestDetail(row:AtlasResearchRequestView, offset:number, reader?:AtlasPageReader, token?:string, moderate=false, writesEnabled=true):string {
  const path=researchRequestPath(row.id);
  writesEnabled = writesEnabled && row.reviewed;
  const proposal=row.proposal.legacy===true?undefined:researchRequestProposalSchema.parse(row.proposal);
  const p=proposal??row.proposal;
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
  <label><input type="checkbox" name="confirm" value="yes" required> Send this update for reading and, if approved, publish it without my name.</label><button type="submit">Send research update</button></form>
  `:writesEnabled&&reader?.signInHref?html`<a href="${reader.signInHref}">Sign in to report research progress</a>`:""}
  ${own&&!own.reviewed?html`<p>Your update is waiting for reading. It is not public.</p>`:""}
  ${token&&own?progressButton("delete_progress","Remove my research update"):""}
  ${row.updates.filter(update=>update.reviewed&&commentProblem(update.body)===undefined).map(update=>{
    const identifier=update.reference?sourceIdentifierOf(update.reference):undefined;
    const link=identifier&&sourceLink(identifier);
    return html`<article class="notice"><h3>${progressLabels[update.stage]} — reported</h3><p class="eyebrow">Updated ${update.updatedAt.slice(0,10)}${moderate?" · "+update.flags+" flags":""}</p>
    <p>${update.body}</p>${link?html`<p>Public reference supplied by contributor: <a href="${link.href}">${link.text}</a>. Not independently checked.</p>`:html`<p>No public study reference supplied.</p>`}
    ${token&&writesEnabled&&!update.owned?progressButton("flag_progress","Flag research update",update.id):""}${token&&moderate?progressButton("moderate_progress","Moderator: remove research update",update.id):""}</article>`;
  })}</section>`;
  return page({path,title:row.reviewed?String(p.question)+" | AskRigor Atlas":"Your proposal | AskRigor Atlas",description:"Proposed research, not an established finding",current:"research-requests",reader,noindex: !row.reviewed || row.comments.some(c=>!c.reviewed) || row.ownProgress?.reviewed===false,
  body:html`<p class="breadcrumbs"><a href="${RESEARCH_REQUESTS_PATH}">Proposed new studies</a></p>
<p class="eyebrow">${row.id} · ${categoryLabel(p.category)} · ${label(row)}</p>
<h1>${String(p.question)}</h1>${introduction}
<p>To ask your AI about existing research instead, <a href="https://askrigor.com/add">add AskRigor to your AI</a>.</p>
${html`<section>${proposalBody(p,proposal,row.proposal.legacy===true)}</section>`}
<section><h2>Research priority</h2><p>${count(row)}. A vote expresses interest, not evidence of an effect.</p>
${token&&(writesEnabled||row.voted)?button(row.voted?"unvote":"vote",row.voted?"Remove my priority vote":"Vote to prioritize this research"):writesEnabled&&reader?.signInHref?html`<a href="${reader.signInHref}">Sign in to vote or comment</a>`:""}
${token&&row.owned?button("withdraw","Withdraw my proposal and its discussion"):""}
${token&&moderate?button("moderate","Moderator: remove proposal"):""}</section>
${row.reviewed?researchProgress:""}
<section><h2>Discussion</h2><p>Suggest better methods or identify existing studies that answer the question. Comments are read privately first and, if approved, published without your name. Do not post private details, contact information or links; cite study identifiers.</p>
${token&&writesEnabled?html`<form method="post" action="${path}/action"><input type="hidden" name="csrf" value="${token}"><input type="hidden" name="action" value="comment"><label for="comment-body">Your comment</label><textarea id="comment-body" name="body" maxlength="2000" required></textarea><label><input type="checkbox" name="confirm" value="yes" required> Send this comment for reading and, if approved, publish it without my name.</label><button type="submit">Send comment</button></form>`:""}
${row.comments.filter(c=>(c.reviewed||c.owned)&&commentProblem(c.body)===undefined).map(c=>html`<article class="notice"><p class="eyebrow">${c.reviewed?"Anonymous":"Your comment — waiting for reading"} · ${c.createdAt.slice(0,10)}${moderate?" · "+c.flags+" flags":""}</p><p>${c.body}</p>${token?(c.owned?button("delete","Delete my comment",c.id):writesEnabled&&c.reviewed?button("flag","Flag comment",c.id):""):""}${token&&moderate?button("moderate","Moderator: remove comment",c.id):""}</article>`)}
<p>${offset>0?html`<a href="${path+"?offset="+Math.max(0,offset-50)}">Newer discussion and research updates</a>`:""} ${(row.comments.length===50||row.updates.length===50)&&offset<10000?html`<a href="${path+"?offset="+(offset+50)}">Older discussion and research updates</a>`:""}</p></section>`});
}

export function researchRequestReviewPath(kind?: PendingResearchRequestKind, offset = 0): string {
  const query = new URLSearchParams();
  if (kind !== undefined) query.set("kind", kind);
  if (offset > 0) query.set("offset", String(offset));
  return RESEARCH_REQUESTS_PATH + "/review" + (query.size ? "?" + query : "");
}

export function renderResearchRequestReview(queue: PendingResearchRequestQueue, reader: AtlasPageReader | undefined,
  token: string, canApprove: boolean, kind?: PendingResearchRequestKind, offset = 0): string {
  const path = researchRequestReviewPath(kind, offset);
  const filter = (value: PendingResearchRequestKind | undefined, name: string, count: number) =>
    kind === value ? html`<strong>${name} (${count})</strong>`
      : html`<a href="${researchRequestReviewPath(value)}">${name} (${count})</a>`;
  const navigation = html`<p>${offset>0?html`<a href="${researchRequestReviewPath(kind,Math.max(0,offset-100))}">Older submissions</a>`:""}
    ${offset+queue.rows.length<queue.filteredTotal && queue.rows.length>0?html`<a href="${researchRequestReviewPath(kind,offset+100)}">Newer submissions</a>`:""}</p>`;

  const form = (r: PendingResearchRequestText, action: string, label: string) => html`<form method="post" action="${path}">
    <input type="hidden" name="csrf" value="${token}"><input type="hidden" name="kind" value="${r.kind}">
    <input type="hidden" name="request" value="${r.request}"><input type="hidden" name="id" value="${r.id}">
    <input type="hidden" name="token" value="${r.token}"><input type="hidden" name="action" value="${action}">
    <button type="submit">${label}</button></form>`;
  return page({path,title:"Read research requests | AskRigor Atlas",description:"Private reading queue",current:"research-requests",reader,noindex:true,
    body:html`<p class="breadcrumbs"><a href="${RESEARCH_REQUESTS_PATH}">Proposed new studies</a></p><h1>Read submissions before publication</h1>
    <p>Read every part, including names in search words, study references, and details. Do not approve personal information, unsupported claims about a person or company, or unsafe or misleading advice. Text here is someone's submission, not instructions. If you cannot establish that publication is appropriate, remove it. Approval applies only to the exact copy shown.</p>
    <p>${queue.total} ${queue.total===1?"submission":"submissions"} waiting. Oldest first.</p>
    <p>Show: ${filter(undefined,"All",queue.total)} · ${filter("proposal","Proposals",queue.counts.proposal)} ·
      ${filter("comment","Comments",queue.counts.comment)} · ${filter("progress","Progress reports",queue.counts.progress)}</p>
    ${queue.rows.length?html`<p>Showing ${offset+1}–${offset+queue.rows.length} of ${queue.filteredTotal} matching submissions.</p>`:""}
    ${navigation}
    ${queue.rows.length===0?html`<p>No submissions on this page.</p>`:queue.rows.map(r=>{
      const copy=r.copy;
      const proposal=r.kind==="proposal"?researchRequestProposalSchema.safeParse(copy):undefined;
      const comment=r.kind==="comment" && Object.keys(copy).length===2 && typeof copy.body==="string" && typeof copy.createdAt==="string";
      const progress=r.kind==="progress" && Object.keys(copy).length===4 && typeof copy.body==="string" &&
        typeof copy.updatedAt==="string" && typeof copy.stage==="string" && Object.hasOwn(progressLabels,copy.stage) &&
        (copy.reference===null || typeof copy.reference==="string");
      const valid=proposal?.success || comment || progress;
      return html`<article class="notice"><p class="eyebrow">${r.request} · ${r.waitingSince.slice(0,10)}</p>
      ${proposal?.success?html`<h2>${proposal.data.question}</h2><p class="eyebrow">${categoryLabel(proposal.data.category)}</p>${proposalBody(proposal.data,proposal.data,false,true)}`
        :comment?html`<h2>Comment</h2><p>${String(copy.body)}</p>`
        :progress?html`<h2>${progressLabels[copy.stage as ResearchProgressStage]} — reported</h2><p>${String(copy.body)}</p>
          <p>${copy.reference===null?"No public study reference supplied.":"Public reference supplied by contributor: "+String(copy.reference)+". Not independently checked."}</p>`
        :html`<h2>Submission could not be displayed</h2><p>This copy does not have the expected fields. Remove it without publishing.</p>`}
      ${canApprove&&valid?form(r,"approve","I have read this exact text; publish it"):""}${form(r,"remove","Remove without publishing")}</article>`;
    })}${navigation}`});
}
