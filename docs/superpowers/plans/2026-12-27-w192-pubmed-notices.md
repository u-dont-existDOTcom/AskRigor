# W192 — PubMed publication notices

Base aab695e92; PLAN in #871 comment 8109196891; approved with amendments in 8109267569. Join the final #874 head before completion. No merge/release.

- Extract citation-level PubMed relations and publication types on verified EFetch. Bounded process memory only, exact DOI/PMID identity; reuse an already fetched record, even when it has no mark. No raw paper bytes or account data in the cache.
- Use W179's notice service and existing delivery/size limits: immediate record, settled acquisition/continuation, and verified key source at ordinary and Gemini final checks. Keep W179's two instructions unchanged. Same notice aliases merge only on exact identity; preserve uncertain links and version directions. For withdrawal and replacement, say that free copies can still be the old text; never assert which copy was fetched without evidence.
- Optional DOI-only lookup: exact DOI-field IDs-only search then exact XML identity check; PMID-only one EFetch. No retry or queued optional request; ESearch skips a busy shared NCBI pacing slot and EFetch polls for a free slot only inside the remaining deadline. Bounded deadline, no new check/round. Ordinary PubMed searches first: an already reserved foreground slot is never displaced. An optional request starting in a free slot still shares the normal inter-start spacing with a subsequent foreground arrival. No automatic lookup for each search hit.
- Explicit status: retain Crossref state, evidence and source tuple in every case except Crossref has no mark and PubMed has one: legacy unknown and explicit PubMed wording in both halves. Say not listed/not checked when appropriate. Leave internal Crossref status consumers (analysis staging, findings source checks, news paper) unchanged: the tool projection is a different layer. No change to standalone HTTP acquisition/continuation or the distinct Actions report controller; they do not carry these notices. Generic record/status Actions get only the structured result.
- A short correction-only row below withdrawal (including partial withdrawal)/concern, max three per result, remaining count. Existing Crossref confirmation rules still apply. Notices do not establish claim validity or invalidity. No tool-list/protocol change.
- Hosted tests using recorded/synthetic metadata only: version pair, wrong notice direction, preprint update, no identifier duplicates, exact merged registry provenance, busy pacer, absent/failed status exact, byte cap, late/next page/final, app presentations, existing tests. Number audit on own commits. No provider calls.

## Checklist
- [x] Attack and plan, owner approval
- [x] Build and recorded tests (hosted run required)
- [x] Bring in W191 head 2efb23a39; verify any subsequent changes before finishing.
- Hosted check and own-number audit results are reported on the draft, against the exact head.
