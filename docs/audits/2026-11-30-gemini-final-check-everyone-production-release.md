# Production release, 2026-11-30 (Gemini's slim final check for everyone)

- **Owner decision** — The owner typed “Yes, for everyone” in the coordinator’s chat. The coordinator first read it at
  03:03 UTC on 30 November 2026, after the owner tested the check in Gemini at 22:10 UTC on 29 November. The check had
  shipped for the owner’s account in release 442, whose records merged in PR #564.
  [Release 442 record](2026-11-29-owner-answer-442-production-release.md)
- **What changed for people** — Every signed-in Gemini user now gets AskRigor’s slim final check, which verifies the
  receipts for the sources Gemini cites. The check uses no paid model call. Gemini keeps the tool list it received when
  AskRigor was added, so people who already connected AskRigor need to remove it and add it again once.
- <a id="gemini-final-check"></a>**Server** — At 03:05 UTC the release backed up the server’s settings and changed exactly one line,
  `ASKRIGOR_GEMINI_FINAL_CHECK=dev` to `ASKRIGOR_GEMINI_FINAL_CHECK=on`. The most recent research call was 397 seconds
  earlier. The release recreated the research service on the same image, build `62832e9a`, deployed by an earlier
  release at about 02:56 UTC. The service came back healthy and reported `ASKRIGOR_GEMINI_FINAL_CHECK=on` from inside
  the container.
- **Rollback** — Restore the backed-up settings file. Use the release’s Docker Compose options and recreate the
  research service with `up -d --no-deps --force-recreate --pull never research-mcp`.
