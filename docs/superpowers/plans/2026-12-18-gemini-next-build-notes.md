# Gemini next-build notes, 18 December

Independent tier-2 draft from main 3fca76b5. This follows the coordinator's
verified minor findings in owner-pages askrigor/reviews/2026-12-17/gemini-680.md,
gemini-726.md and gemini-556.md. Do not reopen the already released comments
receipt or privacy wording fixes.

* #680 points 1–3, 9–12: preserve literal bare URLs through Markdown emphasis;
  trim HTML href whitespace, distinguish readable Unicode addresses from
  adjacent prose without confusing a Latin prefix for a different link,
  recognize multilingual punctuation and block boundaries, provide the
  bracket form for own-account-only answers, correct the unnecessary
  AskRigor-address note and give a recoverable overlength explanation.
  Registered final-check and rendered-link fixtures include each case.
* #680 points 4, 6–8: align tool/gate/panel audit labels, retain other-tool
  depth in the dev explorer, mark unnamed unread threads, combine the AI
  reading note and clarify zero-count wording, count checked Atlas sources,
  and describe a single video moment as partial (unchanged whole-video
  phrasing). Test rendered and receipt-driven cases.
* The coordinator's missing trial record finding: a successful individual
  registration fetch signs only the NCT ID, adds the exact record-reading
  guidance, and the check recognizes that specific trial. Failed lookups,
  different trial IDs and search listings get no read credit. No new
  published input/output/tool schema or protocol change.
* #726: restore the 20.6.54 version rewind assertion and the absence
  branch of full-text guidance without changing the accepted partial-page
  behavior. Historical intermediate commits remain untouched.
* #556 points 7, 12 and 13: correct the error-log wording and record owner
  539 1a; date-window sign-in details stay terminal-only, documented rather
  than broadening the coordinator output. The real disposable PostgreSQL
  acceptance uses the same SQL for both maintainer modes; test missing
  selector newline. No privilege change, privacy-page wording change,
  deployment or production access.

Deferred: redesign of login privilege separation (owner's 533 decision),
optional privilege hardening, owner judgment of whole-video wording, and
repeated guidance token-cost redesign. No change to approved protocols,
tool catalog or dependencies.
