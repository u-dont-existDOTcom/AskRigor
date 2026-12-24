## Spending and models

<a id="own-ai-planner-trial"></a>

**Compare the paid planner with the person's ChatGPT using AskRigor's planning rules.**\
The owner approved building the comparison on 30 November 2026. The switch starts off and applies only in a
signed-in development account's test window. AskRigor checks submitted plans, gives the AI a chance to repair
them, and falls back to the ordinary screen when needed. The ChatGPT arm makes no paid planning call.
The comparison uses the owner's private saved questions and a blind answer check, with planning time and cost
measured separately. Release, enabling the switch and running the comparison each need the owner's yes.
On 10 December 2026 the owner added a third way (answer 497b): ChatGPT plans, then the paid planner adds what
the plan is missing, marked as its additions. On 12 December 2026 he decided how it is compared (his answer "504
1b 2b 3a"). The additions run on top of ChatGPT's own tasks, and the comparison reports the extra time beside
quality; not chosen: fitting them into the time ChatGPT's tasks leave, or letting them compete for it. A quality
gain counts even if the research takes longer, up to a maximum extra time he sets before any run (his question
506; until then no pass or fail is declared), and the comparison also measures the minutes spent on research the
question did not need, which he named as the main thing to avoid. The comparison's settings stay available
through drafts #664 and #650, with the trial switched off, regression-tested, and with the rollback setting
still working.
Protocol: `docs/superpowers/plans/2026-11-30-own-ai-planner-trial.md`.


<a id="research-test-runner"></a>

**Research tests run in the runner, on the owner's ChatGPT plan by default, with Claude where it proves needed or to check GPT.**\
Why: the owner, 16 Nov 2026: "for future run every research in the runner unless you're specifically testing the plugin or regular ai answers. and run on my chatgpt plan since i have more chatgpt credits, unless we find that claude is so much smarter that it's required for certain questions, or to check gpt". The owner also wants a setting for which AI checks which, and for how many rounds (or until a check finds no major flaws).\
Not done: until the runner has GPT as a provider, its runs use Claude. · Decided: 16 Nov 2026 (the owner, in the Inbox).

<a id="approved-paid-calls"></a>

**AskRigor spends nothing on paid model calls of its own, except uses the owner approves one by one: today the meaning judge, the planning call (with, in the planner comparison's third way, its additions to the plan a person's own AI made), the two small readings of a research dossier, and the review of a draft on the owner's monthly Claude API credit, whose daily caps together stay within USD 7 a day, and Gemini for videos under AskRigor's own monthly cap.**\
Why: every cost is the owner's call, made in advance with a ceiling, and paid users' own model use, once payments exist, is theirs to pay.\
Not done: paid paths a coding worker proposes on its own; spending beyond the credit. · Decided: by 1 Sep 2026 (spending policy); Gemini, 27 Sep; paid users, 29 Oct; 2 Nov (owner answer 221, USD 3 a day); the planning call, 13 Nov (298b); the review and the ceiling raised to USD 7 a day, 13 Nov (301a); the planner's additions, counted against the planning call's caps, 10 Dec (497b); the dossier's readings without the planning call, counted against its daily cap, 24 Dec (563a).

<a id="dossier-readings-alone"></a>

**While the dossier's privacy reading is on, it and the conflict comparison run without the planning call.**\
Why: on 23 December 2026 the owner had the planning call and the draft review switched off ("No need to pay just use my actual ai plan(s)"). The privacy reading that every dossier needs before it is stored could only run while the planning call was on, so no dossier could be saved. The reading decides what may become public, so it is not left to the AI that wrote the dossier. Both use the smallest Claude model under the planning call's daily cap: at most about 0.7 US cents for a privacy reading, and 2 US cents held for each call of the comparison, which needs more than one call only when many public dossiers are on the same subject.\
Not done in #778: using the person's own reader or saving a dossier unread. · Decided: 24 Dec 2026 (owner answer 563a). Status: built 23 Dec 2026, released with "save my dossier" (#778).

**Only the designated owner may publish their own dossier after their own reader passes it and they explicitly approve that exact version.**\
Why: pairing identifies the reader connection. AskRigor cannot verify which AI read the text or whether it did. The owner accepts that limit for their own work. The fixed checks run again. The page says “The author's own reader checked it for personal details.” With no matching public dossiers there is nothing to compare. Otherwise the copy stays private as `conflict_check_pending`. AskRigor pays for neither reading on this route.\
Not done: automatic publication, publication for another account, carrying a decision to a changed version, saving an unread dossier, or using a paid comparison as a fallback. · Decided: 24 Dec 2026 (owner decision on public copies, #786). Status: built 24 Dec 2026, off by default, awaiting review.

<a id="subscription-model-work"></a>

**Model work runs on the owner's subscription plans; paid API calls only for what a real product would have to pay.**\
Why: the owner, 2 Nov, after a costly pilot: "make sure before you spend so much that it's actually worthwhile", and "why we need to use the api credits if there's no web app".\
Not done: spending before a free check of the setup, or in one big run instead of stages with a stop rule set beforehand. · Decided: 2 to 3 Nov 2026 (owner answer 226b).

<a id="plugin-first"></a>

**The plugin in people's own AI apps is the product; there is no AskRigor web app for now.**\
Why: a web app pays for every answer's model use, the owner doubts "anyone will pay that much", and a trial found its answers about level with the ChatGPT app's.\
Not done: a hosted app on people's own ChatGPT plans until OpenAI approves (the owner applied 30 Oct, 202a). · Decided: 30 Oct 2026 (the owner); trial ended 3 Nov (226).

<a id="personal-logins"></a>

**Personal logins stay off servers: no ChatGPT or Codex subscription login on AskRigor's server.**\
Why: a subscription is for one person's use, not for serving AskRigor's users, and a bug or break-in on the server could act as that account.\
Decided: 17 Oct 2026 (owner question 118); 2 Nov (221).

<a id="paid-feature-disclosure"></a>

**Free users are told what a paid feature would add, only where the paid version really does it on their app; ChatGPT answers say what they couldn't check and link a page, without naming another app or plan.**\
Why: the owner, 2 Oct: free users should "know that they are missing out on paid features whenever they are", and OpenAI's rules cover what the plugin itself says.\
Not done: silently dropping paid features; a line about anything nobody can buy or use there. · Decided: 2 Oct 2026 (owner question 22); 3 Oct (32: B).
