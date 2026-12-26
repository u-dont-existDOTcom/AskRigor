import { DEFAULT_ANSWER_PREFERENCES, PREFERENCE_SUBJECTS, answerPreferencesSchema,
  type AnswerPreferences, type SavedAnswerPreferences } from "@askrigor/evidence-repository";
import { ACCOUNT_PATH, hiddenFields, html, type SafeHtml } from "./pages.js";

export const PREFERENCES_PATH="/atlas/account/preferences";
export const PREFERENCES_LOG_NOTICE="If you keep your full call log or research record, those copies can include these choices.";
export interface PreferencesView {
  enabled:boolean;
  saved:SavedAnswerPreferences|null;
  failed?:boolean;
  minutes?:number;
  confirmClear:boolean;
  tokens:{save:string; clear:string; time:string};
}
function radio(name:string,value:string,selected:string,label:string,help:string): SafeHtml {
  return html`<label class="preference-choice"><input type="radio" name="${name}" value="${value}" ${selected===value?html`checked`:""}><span><strong>${label}</strong><small>${help}</small></span></label>`;
}
export function renderPreferences(view:PreferencesView):SafeHtml {
  const saved=view.saved, choices=saved?.choices??DEFAULT_ANSWER_PREFERENCES;
  if (view.failed) return html`<section id="preferences"><h2>Preferences</h2><p>AskRigor couldn't read your preferences. Reload this page to try again.</p></section>`;
  return html`<section id="preferences" class="preferences"><h2>Preferences</h2>
${view.enabled?html`<p>Choose how AskRigor explains things to you. Your AI gets your saved choices when it checks in with AskRigor at the start of research. In a chat that is already open, ask it to check in with AskRigor again. These choices don't change the evidence AskRigor looks for, the checks it makes, or what it needs to tell you about risks and uncertainty.</p>
<form method="post" action="${PREFERENCES_PATH}">
${hiddenFields(view.tokens.save,ACCOUNT_PATH)}
<input type="hidden" name="revision" value="${saved?.revision??""}">
<fieldset><legend>How terms are explained</legend>
${radio("terms","plain",choices.terms,"Plain words (recommended)","Use everyday words and explain technical terms when they matter. For example, say “one person was studied” rather than “N=1”.")}
${radio("terms","more",choices.terms,"More explanation","Give a little more explanation and an example when it helps.")}
</fieldset>
<fieldset><legend>Answer length</legend>
${radio("length","concise",choices.length,"Concise","Keep it brief, without leaving out anything that changes the answer.")}
${radio("length","standard",choices.length,"Standard (recommended)","Enough detail to understand the answer.")}
${radio("length","detailed",choices.length,"Detailed","Include more of the reasoning and evidence.")}
</fieldset>
<fieldset><legend>Answer layout</legend>
${radio("layout","automatic",choices.layout,"Automatic (recommended)","Choose the clearest format for the question.")}
${radio("layout","paragraphs",choices.layout,"Prefer paragraphs","Mostly ordinary paragraphs.")}
${radio("layout","bullets",choices.layout,"Prefer bullets","Mostly short lists.")}
</fieldset>
<fieldset><legend>Subjects I know</legend>
<p>Tick any subject you know something about. For each one, tick the example terms you could explain in your own words. It is fine to tick none. This is not a test.</p>
${Object.keys(choices.subjects).length===0?html`<p>No subjects selected. AskRigor will explain unfamiliar terms when they matter.</p>`:""}
${PREFERENCE_SUBJECTS.map(s=>html`<div class="preference-subject-row">
<input class="preference-subject" type="checkbox" name="subject" id="pref-${s.id}" value="${s.id}" ${choices.subjects[s.id]!==undefined?html`checked`:""}>
<label for="pref-${s.id}">${s.label}</label>
<fieldset class="preference-terms"><legend>Which of these terms do you know?</legend>
${s.terms.map(([id,label])=>html`<label class="preference-choice"><input type="checkbox" name="term-${s.id}" value="${id}" ${choices.subjects[s.id]?.includes(id)?html`checked`:""}> <span>${label}</span></label>`)}
</fieldset></div>`)}
<p>Unticking a subject and saving clears its example terms.</p></fieldset>
<p>AskRigor keeps these choices and gives them to your AI app each time you start research with AskRigor. That app has its own privacy rules. ${PREFERENCES_LOG_NOTICE} You can clear your choices here at any time. <a href="https://askrigor.com/privacy">Privacy</a>.</p>
<p>You can still ask for a different style for just one answer. In ChatGPT or Claude, you can also ask to remember a different term style, answer length or layout for future answers. Confirm the change before it is saved. You change your subjects, or clear everything, on this page.</p>
<button type="submit">Save answer preferences</button></form>`:""}
${saved?view.confirmClear?html`<form method="post" action="${PREFERENCES_PATH}/clear">
${hiddenFields(view.tokens.clear,ACCOUNT_PATH)}<input type="hidden" name="revision" value="${saved.revision}">
<p>Clear your answer length, layout, term choices and selected subjects? New research will use the defaults. Your check-back time and research record will not change.</p>
<button type="submit" name="confirm" value="yes">Clear preferences</button> <a href="${ACCOUNT_PATH}#preferences">Keep my choices</a></form>`:
html`<p><a href="${ACCOUNT_PATH}?clear-preferences=1#preferences">Clear saved answer preferences</a></p>`:
html`<p>No saved answer preferences.</p>`}
${view.enabled?html`<h3>Check-back time</h3>
${view.minutes===undefined?html`<p>You can change your check-back time when research access is active.</p>`:
html`<form method="post" action="${PREFERENCES_PATH}/time">
${hiddenFields(view.tokens.time,ACCOUNT_PATH)}<input type="hidden" name="previous" value="${view.minutes}">
<label for="check-back-minutes">Check back after about</label>
<input type="number" name="minutes" id="check-back-minutes" min="1" max="120" step="1" required value="${view.minutes}"> minutes (1–120).
<p>AskRigor will try to tell you how the research is going around then. It may finish a step first. This is not a time limit or permission to skip checks.</p>
<button type="submit" class="quiet">Save check-back time</button></form>`}`:""}</section>`;
}

export function revisionOf(form:URLSearchParams):string|null|undefined {
  const revisions=form.getAll("revision");
  if (revisions.length!==1) return undefined;
  return revisions[0]===""?null:/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/u.test(revisions[0]!)?revisions[0]:undefined;
}
export function preferencesOf(form:URLSearchParams):AnswerPreferences|undefined {
  const fields=["csrf","return","revision","terms","length","layout","subject",...PREFERENCE_SUBJECTS.map(s=>"term-"+s.id)];
  if ([...form.keys()].some(k=>!fields.includes(k))) return undefined;
  if (["csrf","return","revision","terms","length","layout"].some(k=>form.getAll(k).length!==1)) return undefined;
  const chosen=form.getAll("subject");
  if (new Set(chosen).size!==chosen.length || chosen.some(id=>!PREFERENCE_SUBJECTS.some(s=>s.id===id))) return undefined;
  const subjects:Record<string,string[]>={};
  for (const s of PREFERENCE_SUBJECTS) {
    const ticks=form.getAll("term-"+s.id);
    if (new Set(ticks).size!==ticks.length || ticks.some(id=>!s.terms.some(t=>t[0]===id))) return undefined;
    if (chosen.includes(s.id)) subjects[s.id]=ticks;
  }
  const parsed=answerPreferencesSchema.safeParse({terms:form.get("terms"),length:form.get("length"),layout:form.get("layout"),subjects});
  return parsed.success?parsed.data:undefined;
}
export function checkBackValue(value:string|null):number|undefined {
  if (!value || !/^[0-9]{1,3}$/u.test(value)) return undefined;
  const n=Number(value);
  return n>=1 && n<=120?n:undefined;
}
