# Atlas Research Requests — production release, 2 December 2026

**Status at 2 December 2026: deployed and verified.** The curated research-request page was live at https://askrigor.com/atlas/research-requests and linked from the Atlas navigation. It displayed the proposed investigation RR-0001; it did not state that a study has started or that a therapeutic effect is established. Intake and collaboration used the existing support mailbox; no new web submission endpoint, payment collection, database migration, automatic publishing, or model API spend was introduced.

## Release timeline

- PR #618 was merged at 21:26:52 UTC and deployed at 21:36 UTC on 2 December 2026 with `ASKRIGOR_ATLAS_RESEARCH_REQUESTS=enabled`, before the owner had approved the page wording. This was contrary to the PR description, which said the switch “stays off until you approve the wording.” [PR #618 description](https://github.com/u-dont-existDOTcom/AskRigor/pull/618)
- At about 22:55 UTC the owner said “yes publish research requests page”.
- Release 460a replaced this image at 23:21 UTC and kept the page on at the owner's request. The public site was published in full at 23:22 UTC without the proposed roadmap entry. This dated historical record makes no change to the public site. [Release 460a record](2026-12-02-owner-answer-460a-production-release.md)

## Exact release identity and gates

- PR #618 merged as `efecca0f860da656e0ce97808b70333d29d18d44`; reviewed head `159ce63f9f78c1458e1e071900ecbad94bc1d63d`; identical tree `899b6ba769d7149b2a7b996e195529e334831e64`.
- All seven reviewed-head checks passed, including deterministic verification and workflow policy; no unresolved review threads. The post-merge duplicate verification was initially still running after a bounded wait. Deployment used the already green exact-tree result. The post-merge deterministic verification (run 46974426777), workflow policy and CodeQL subsequently all passed.
- Image `sha256:939a81592cf8902c093c753f27762255c503d83fe051b72c884c7abb04618e29`, built from the exact merged Git archive; transfer archive SHA-256 `e6f14ab526fc24b9a214b8870144af4a508595b678f6c64379d8eac587889e95`. Loaded image identity matched the build.
- Prior healthy build `bc194af210336687f06785a5141e4d410aec22cc`. Quiet-window checks passed; prior image and runtime settings retained in a restricted rollback snapshot. Only the backend service, build selector, and `ASKRIGOR_ATLAS_RESEARCH_REQUESTS=enabled` changed. Compose, database, static site and proxy configuration were not changed. Rollback was prepared; no rollback was needed.

## Live acceptance

- Public page returned HTTP 200, RR-0001 and the expected title; Atlas navigation linked the page. Backend health reported healthy and public version readback named the deployed commit. The promotion service succeeded once, timer active and enabled, next trigger observed at 21:40 UTC.
- Connected read-only manifest probe returned the deployed build, HRP 20.6.49, Universal 20.5.47 and ready research access. All 35 in-image tool definitions exactly matched the frozen MCP catalog. Protocol hashes unchanged. Installed package receipt matched the prior audited eight-file package; source files match except the existing installed manifest version stamp. No tool-list refresh or plugin reinstall needed. No Custom GPT editor mutation or fresh GUI model-behavior test performed; installation artifacts unchanged.
- Lesson status before release: 93 open candidates, 24 needing review, 33 accepted not incorporated, 47 incorporated/closed, 4 deletion eligible; no unrecorded lane items or PRs. Categories may overlap. No unrelated lessons changed.
- All started task processes had exited at the post-release check.

At that date the feature release was closed as deployed; automated intake, voting, and collaboration/status tracking were outside its scope.
