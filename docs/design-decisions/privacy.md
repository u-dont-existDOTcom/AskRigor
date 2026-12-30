## Privacy and safety

<a id="precaution-tradeoffs"></a>

**When precautionary advice matters, compare what happens when people act and when they wait.**\
Why: people without the suspected condition can face unnecessary tests or treatment, and people with it can lose time. Give urgent instructions first. Use matching evidence for false-alarm rates and for any estimate of when benefits would balance harms. Name the important unknowns. The research plan includes the comparison, and the model checks its draft against it. · Decided: 1 Dec 2026.

<a id="conversation-privacy"></a>

**AskRigor keeps nothing of people's conversations by default: no request log (only a startup line), no copy of the quick answer (only signed fingerprints of its claims, which the AI carries), and no reading history on the Atlas.**\
Why: the privacy page promises it, and keeping people's health text would need a new promise and a retention period.\
Not done: even a one-line error log without a privacy-page change; keeping real users' answers to learn from. · Decided: 3 Oct 2026 (owner question 31); 25 Oct (reading history); 2 Nov (quick answer). The content-free call record below is the one exception, with its own privacy-page change (9 Nov).

<a id="account-call-history"></a>

**A record of the calls AskRigor receives from each signed-in account, without their content, kept 7 days and shown only to that account.**\
Why: the owner's report AskRigor#434: twice a free ChatGPT account answered without calling AskRigor, and nothing could tell "never called" from "called and refused". Each entry holds the tool, the time, the route, whether ChatGPT's signals came with it, the outcome and the time taken.\
Not done: arguments, results, IP addresses, user agents or tokens; calls without a valid sign-in; showing it to anyone but the account, the owner included; keeping it past 7 days. · Decided: 9 Nov 2026 (owner answer 280a); privacy page changed first; built and released 9 Nov.

<a id="notice-renewal"></a>

**A new free-use notice asks again only when it collects or publishes more than the one a person accepted; a wording-only version carries their yes forward, and the owner's own login accepts each new version by the owner's standing instruction.**\
Why: the owner, 6 Nov: "can we make it so that i don't have to keep accepting the askrigor notice every time you update? that's annoying". Each version declares in code, reviewed with it, whether it is material; the record keeps what was accepted, when and how (by the person, carried forward, or by the owner's instruction).\
Not done: treating dev accounts or any login but the one the owner's review admits as the owner's; enrolling, reactivating or switching a login for the owner; judging materiality from the notice's words; writing over a revoke or a switch to paid made at the same moment (the acceptance saves only onto the row as read). · Decided: 6 Nov 2026 (the owner); built 7 Nov, released 9 Nov.

Decided 30 December 2026 (owner answer 606a): the Privacy page is sufficient for the direct comment reader's ten-minute in-memory replay copy with numbered authors. No one is asked to accept again for that copy. It goes with the third release only after a real app reads a long thread to its end. The separate one-hour audit continuation retains no comment text or author names. Nothing changes in the general notice-renewal rule.

Candidate clarification of card deletion: card-system copies tied to the person are removed; accepted Atlas findings may remain, and separately saved research and full call logs follow their own deletion and expiry rules. No new collection or publication. The owner chose to carry v6 forward without a fresh yes (593a, 28 December 2026 at 00:26 UTC). · Built 27 Dec 2026, not released.

<a id="notice-after-sign-in"></a>

**The free-use notice is accepted on AskRigor's own page right after a person's first sign-in, from any app: Accept records the yes as accepting in an AI app does, noted as given on that page; Decline ends the sign-in and keeps nothing.**\
Why: the owner, 25 Nov: "can we have a better way like creating the account is how they accept the terms of use i think tha't show like every other website does it", after an AI app never showed notice v6 and asked (question 419): acceptance in the chat depended on every AI doing as told. The page sits between Auth0's post-login Action and Auth0's `/continue`, so every app's interactive sign-in reaches it, Gemini's link included.\
Not done: a page on a token renewal or a silent sign-in (Auth0 cannot redirect them; the research tools' refusal stays the backstop); asking an account whose yes covers the current notice, the owner's own login (the standing instruction above) or an active paid private account, which the page never switches to free use; dropping `accept_free_contributor`, which apps that never sign in again still need. · Decided: 26 Nov 2026 (owner answer 419a, in chat); built on a branch, not released; each Auth0 change waits for the owner's yes. Plan: `docs/superpowers/plans/2026-11-25-terms-at-sign-up.md`.

<a id="gemini-notice"></a>

**Gemini's link shows the free-use notice on AskRigor's own sign-in step, after the login and before Allow, to an account whose yes doesn't cover the current notice; Accept records it as the terms page does, and Decline records nothing but still lets the person connect Gemini.**\
Why: the owner, 27 Nov 2026: "gemini is still not working ... can you pls fix that". Gemini can't show the notice in its chat, so an account used only through Gemini could never accept it, and every research call there was refused. Decline doesn't end the connection there, so a later yes or paid private use needs no new link; the research tools keep refusing until then.\
Not done: the notice on the consent page itself (each page asks one thing, and the consent page and its Allow path stay as they were); asking an account the terms page asks nothing of; any change for ChatGPT or Claude. · Built: 27 Nov 2026 for the owner's request that day, on a branch; not released, and the release waits for the owner's yes. Plan: `docs/superpowers/plans/2026-11-25-terms-at-sign-up.md`.

<a id="improvement-consent"></a>

**A question and answer are shared for improvement only when the person says yes and confirms the exact de-identified copy, which is kept encrypted with nothing naming the account, for 90 days, and deleted sooner with its code.**\
Why: the owner, 30 Oct: "we aren't logging every question/answer but just the ones users send for improvement".\
Decided: 30 Oct 2026 (owner answer 200a). The original offer was “Send this de-identified question & answer to AskRigor for improvements? If yes, optionally specify what should be improved.” In the implementation, the AI is instructed to wait for confirmation; the server checks its declaration, not the person's actual confirmation.

Decided, 30 December 2026 (owner answer 605 2a): the shorter offer in `SHARE_OFFER_LINE` with the preview sentence; the confirmation and retention rules are unchanged.

<a id="source-access-limits"></a>

**AskRigor never gets past bot checks, CAPTCHAs, logins or paywalls, and respects robots.txt; a page that refuses stays unread.**\
Why: it is a standing safety rule, and the owner agrees such passes are "impossible per AI safety rules".\
Not done: unlocking or scraping services that get past these checks. · Decided: 7 Oct 2026 (owner question 45); 1 Nov (owner answer 213b).

<a id="bug-report-consent"></a>

**A bug report is shown to the person first and sent only after their yes, with no personal details; a longer report only from people who turn it on.**\
Why: a report goes out on the person's behalf, so they see it and say yes first, and the owner didn't want long reports in chat unless the person turns them on.\
Decided: 12 Oct 2026 (owner answer 78a); 17 Oct (109a); 21 Oct (154).

<a id="one-report-per-incident"></a>

**One report per incident: a defect that can be debugged gets one detailed bug report, and a preference, feature request or style feedback one lesson, never both.**\
Why: the owner, in AskRigor#431: "Use one reporting path per problem; do not duplicate the same incident as both a bug report and a lesson candidate", after a run proposed both for one failure.\
Not done: changing the protocols or the skill for it without the owner's approval (the rule is in AskRigor's results and docs). · Decided: 7 Nov 2026 (the owner, AskRigor#431); released 9 Nov.

<a id="rare-harm-search"></a>

**Serious rare harms are searched by name, apart from common side effects, and a harm not searched is reported as not checked, never as absent.**\
Why: the owner, 20 Oct, on making it optional: "wouldn't that basically make it optional and then someone might die?"\
Decided: 20 Oct 2026 (owner answer 128b); a harm search behind safety claims is one of the six stopping checks since 29 Oct.

<a id="external-service-data"></a>

**Outside services get only what they need: Google's Gemini gets a public video link or a screened description of a group of people, never a person's name, question or health details.**\
Why: Google's terms say not to send personal information to its free services, and its reviewers may read free-tier requests.\
Not done: tests on Gemini's free tier. · Decided: 27 Sep 2026 (names in scout searches); 3 Oct ("check this video"); 21 Oct (155).

<a id="sign-up-privacy"></a>

**Sign-up never reveals whether an email already has an account; the message points to "Log in" instead.**\
Why: for a health research tool, having an account says something about a person.\
Not done: turning off Auth0's generic sign-up message. · Decided: 27 to 28 Sep 2026 (the owner set it up).

<a id="research-privacy-level"></a>

**One overall research privacy level, with separate, unticked conversation learning.**\
Why: the owner on 20 December asked for an overall privacy slider determining how much users share for better answers, and separately said the learning box starts unticked (553a). Minimal is the conservative default, including existing accounts; Balanced also permits closed-list rule names and reasons for follow-up gaps, Personalized additionally permits manual passage selection from already saved answers. None enables any other account choice. The old source-first planning continuation is not on the current accepted line; its glossary default is not inferred to change other defaults, including the separate menu-choice Learn Mode. Ask the owner whether he wants any different default before activation. The receipt distinctions from #762 are stored as fixed reason codes, not automatic findings. New general lessons use the separate explicit approval route. · Built for review W124, both switches off; no release. #838 must be live first.
