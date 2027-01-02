# Private-map leak check

The owner keeps per-video YouTube comment maps on a private page (owner-pages, `askrigor/comment-maps-*.md`). AskRigor
told YouTube their counts would never appear on public pages (owner answers 175, 208b and 212b), and this repository is
public. The check refuses a push that would publish a number or an ID from those maps. It is exact code, not a judgment:
it compares what the pushed commits add with values read from the maps, and prints only the file and line of a match,
never the value.

## What it refuses

For each map, in the added lines of every pushed commit, in the names of the files it changes and in its commit message:

| Rule | A match is |
|---|---|
| Video ID | the map's video ID, unless the remote's branches already hold it. A mapped video's ID is a test fixture and a registry entry, so only a new appearance is news. |
| Comment total | the map's comment total when it has four digits or more, written with any common group separator (`7413`, `7,413`, `7.413`, `7 413`, `7_413`, no-break spaces) or in other scripts' digits. Only a privately approved exact line, described below, can except a single bare year-shaped match. |
| Counts | at least three different counts of two digits or more from one map (sample, total, the numbers of its "Tried it" line), or all of that line's numbers, within 8 lines of each other in the new file, when they are at least 60% of the numbers of two digits or more there. |

Small numbers alone pass: a sample of 400 or 20 people is ordinary code. A table, a SQL parameter list or a run of audit
results holds many numbers; three matching ones among them are not a map, which is what the 60% share is for.

Limits. It compares digits. Words ("four hundred"), rounded or derived figures (a rate, "about 1,200") and paraphrases
pass. Two-parent merge changes are read against Git's reconstructed merge; unsupported merges, shallow history and unreadable merge differences are refused. Percentages are not compared. A coincidence is possible,
mostly among invented two-digit numbers in a fixture; the fix is to change an invented number, as the owner's rule for
fixtures asks (invent numbers that match no private map).

## When a reader has verified a year

There is no automatic exception for years. For an invented total such as 1987, a match in a citation, title,
date, table, code or data is still refused unless an authorized person has read the exact line and added it
to the private year-line list. Only the owner or a person the owner names may add an entry. Never put the
list in this repository.

The optional file `comment-map-year-lines.json` sits beside the private maps. It is a JSON array of entries,
each with exactly four fields: `path` (exact repository-relative file path), `sha256` (64 lowercase hexadecimal
characters), `date` (the review date in ISO YYYY-MM-DD form), and `reader` (who made the decision). The entry
does not hold the number. A missing list leaves the strict rule unchanged. An unreadable or invalid list,
including an unknown field, disables all approvals; it does not make an otherwise refused line pass.

Run `npm run check:private-maps -- year-lines origin/main..HEAD` privately. It performs the usual check and
also prints one JSON object with the path and SHA-256 of each distinct, eligible refused line on standard
output; the ordinary refusal locations and status remain on standard error. Use those locations to read the
source line. If and only if it holds a year rather than a private total, copy the path and digest into the
private array, adding the date and reader yourself. The helper writes nothing. Keep the list and helper
output private. Paths that themselves match a private value or are ambiguous are never offered for approval.

The check compares the exact path and UTF-8 bytes of the added line in the Git blob, including LF, CRLF,
or absence of a final newline. Changing one space, letter, Unicode spelling, line ending or path invalidates
the entry. Moving the same bytes within the same file does not; a rename needs a new entry. Quoted or
undecodable paths and undecodable lines cannot qualify. Only one matched comment-total occurrence, ungrouped
and between 1900 and 2099, may pass on such a line. Other years that do not match a map total do not block
approval. A second matched total (even the same number twice) cannot qualify; the list does not say which is the year.
File names and commit messages cannot qualify. Every video ID and count-cluster check still runs with all
tokens, including the number on an approved line. The normal output counts how many listed line occurrences
were excepted from the total rule, not how many lines were cleared of every possible match.

A digest verifies bytes, not meaning, identity, or context. A careless authorized reader can approve a
line that really gives an isolated bare total, and a previously approved byte-identical line copied to
another place in the same file can acquire a different meaning. The check cannot prevent either case with
this list; a person must review the use, not just a number that looks like a year. Existing limits above
still apply.

## Where the maps are

`ASKRIGOR_PRIVATE_COMMENT_MAPS` names a file, a folder of `comment-maps-*.md` pages and its `comment-maps.json` store, or
several of them separated by the platform's path delimiter. Unset, the check reads `~/claude-work/owner-pages/askrigor`, so pull that checkout after a map is
added. Where no map is found or readable (CI, another computer, a sandbox that cannot reach the folder) the check says it
was skipped and passes. Where pages are there but no map is recognized, it refuses: the layout may have changed and
nothing would be protected. The page reader starts a map at each line that links a video and takes "comments read: 400 of
1,234" (or "all 87") and the numbers on the "Tried it" line, leaving rates out. The store (schema
`askrigor.comment-maps.v1`, which the owner's private Atlas view is rendered from) is read as well, so a page's layout
can't hide a map: on 5 Nov 2026 six maps written on a page as one summary table, without video links, went unread
until that was noticed; `tests/private-map-leaks.test.ts` re-reads
the real pages on a machine that has them and fails if a map no longer has a sample and its outcome numbers.

## Using it

- `npm run check:private-maps -- range origin/main..HEAD` checks any commits by hand, for example before pushing a branch
  whose fixtures hold invented numbers. `range main` replays all of history.
- `.githooks/pre-push` runs it on every `git push` once `git config core.hooksPath .githooks` is set. The setting lives in
  the clone's shared git config, so it applies to every worktree whose branch holds `.githooks/pre-push`. It is off until
  the owner turns it on (owner question 228). Turn it off with `git config --unset core.hooksPath`.
- A refusal exits with status 1 and lists the commit, file and line. If a match is a coincidence the owner decides:
  `git push --no-verify` skips the check.

## Evidence for the settings

`docs/superpowers/plans/2026-11-03-private-map-leak-check.md` records the replay of this repository's history and the
trials of the numbers above. To repeat the synthetic year-line case comparison and history timing, use
`node scripts/replay-private-map-years.mts` on a full checkout with `origin/main`; it does not read private maps.
