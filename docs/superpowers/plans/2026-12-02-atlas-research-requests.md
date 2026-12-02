# Atlas research requests — first version

## Outcome

Help people turn unresolved questions into investigations, without duplicating
existing research registries or crowdfunding platforms. Unlike Atlas findings,
requests are hypotheses, not established evidence or medical recommendations.

## Existing systems and choice

- Research Idea (https://researchidea.org/share) registers scholarly questions.
- Psychological Science Accelerator (https://psysciacc.org/submit.html) runs
  proposal calls; the general call was closed when checked on 2 December 2026.
- ResearchHub and Experiment offer research funding pathways for project teams.
- Atlas findings, dossiers and participant reports have their own consent and
  evidence contracts. The existing evidence-gap intake is for a specific
  observational case contribution, not a general research request.
- Reuse Atlas navigation, page renderer, HTTP guards and existing public support
  email. Keep external registries and funding as complementary destinations.
  No new databases, public write endpoint, account role, AI calls, tool schema,
  money handling, analytics or automatic publication in this first version.

## First version

- Public `/atlas/research-requests` with stable anchors and explicit status,
  a reviewed research-design sketch, related primary studies, private email
  intake and collaboration links. Generalize submissions; do not expose
  contact information, personal stories or raw private research.
- Mail opens in the visitor's client; the site does not receive the submission.
  Review incoming questions privately, check existing evidence, merge duplicate
  questions, and obtain explicit permission for the exact de-identified wording
  before adding it to the curated list. Do not automatically publish email.
- Seed a single proposed question about attention/expectations and minimally
  detectable inhaled stimuli. No tested exposure or safety assertion is assumed;
  a qualified research team must design safe exposure and seek ethics approval.
- Link to public project/result URLs only after confirming their meaning and
  status. No implication that a researcher has committed unless documented.

## Acceptance

The Atlas page uses its existing HTML escaping, security headers, route
switch, method restrictions, and caching discipline. Test navigation, GET/HEAD,
POST refusal, disabled Atlas, no echo of arbitrary query text and page guard.
Build and test with Node 24.18.0. Run hosted CI on draft PR. No live changes
without approval of the reviewed public feature.

## Later, only after demand is demonstrated

A moderated in-site intake queue, public filters and research request voting,
researcher interest tracking, public result/status linkage and attribution
settings could follow. Use existing Atlas sign-in and abuse controls if adopted.
Any new stored personal data or funding integration requires a separate design
and explicit approval. Do not promise research or collect money on behalf of a
researcher in this version.
