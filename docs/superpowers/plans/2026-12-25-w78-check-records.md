# W78 — final check reports what its records establish

Approved on draft #817, comment 8076565585. The opening commit is plan-only.
The owner narrowed point 1 to three attempted-access reasons, preserving search-outcome declarations.
Point 2 signs only family/group flag, more-authors flag and year; no title and only answer sources
in the summary. Conflict means the disputed value is omitted. No change to balanceLimits, package,
published tool definitions, blocking checks, or outside requests.

- [x] Point 1: red then green, push and comment at 99e139ecb. Four affected suites: 286 green;
  follow-up exact shared-host matching: 72 green.
- [x] Point 2: red (15 failing assertions) then green (178 tests across five affected suites, including
  byte-exact frozen tool definitions). Measure on 40 distinct fictional papers, 48 actual signed
  receipts (8 double registrations), including compound, accented, non-Latin, collective and absent
  families. 6,134 → 7,460 UTF-8 bytes, +1,326 total, mean 27.625/receipt, 33.15/paper,
  largest 89/receipt or paper. Summary structured JSON +5,704 bytes, summary cue text +4,437,
  two receipt wire transmissions plus one structured and text summary +12,793 bytes in that fixture.
  Below the owner's 3,000-byte receipt-only ceiling. The byte cap remains unchanged.
- [ ] Complete deterministic gate, inspect diff, and report the final head in the draft.

Public privacy notice already describes source/citation details and both account-controlled stores.
For explicit clarity, propose (do not publish without owner review): “Signed paper lookup receipts
may include the public first author's family name, whether more authors are listed, and the year,
or a group-author flag. Your AI can read them, and the final check can repeat these details to
help it cite a paper correctly. If you keep your full call log or research record, those copies
can include the same details.” No storage or retention change.
