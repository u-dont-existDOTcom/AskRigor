# Atlas reader pages: each finding said for a reader

Plan of 1 Dec 2026. Branch `claude/atlas-readable-20261201`.

## Why

The owner, 1 Dec 2026: Atlas finding pages, for example P-1284, "aren't readable or useful"; they don't follow AskRigor's
own protocol for reporting science so ordinary people can understand it. He made the same complaint on 18 Nov (question
340, his 340c): "the biggest text in the card is meaningless", "people want to see at a glance a title that tells them
basically what they need to know", "HOW MUCH DOES IT HELP?". He approved a direction for it (350a, 18 Nov: takeaway
titles, how much in people per 100, plain words, a glance test, built one step at a time), and step 1 was queued behind
another release and never started (promise P16).

The cause, as a class: a finding's fields are written by the research AI for researchers while the papers are open, and
the pages show them as they are. Nothing turns them into words for a reader. Rewording one card at a time doesn't fix
that; a layer whose job is the reader does.

HRP already asks for every part of it (OutputFormatting and AudienceAccessibleTerminologyGate):
CountsOutOf100WithEvidenceGrade, BottomLineEvenWhenUncertain, PlainLanguageThenTechnicalNuance,
EffectMeasureTranslationMinimum, RelativeMeasureNeedsAbsoluteContext, and the research-process limits in one short note
near the end.

## What the reference sites do (studied 1 Dec 2026)

- c19early.org (and its treatment pages): a study card with its type, size, place and dates in one line; each outcome as
  a large "% lower" with a dot-and-line chart; raw counts per group ("19 of 126 vs 21 of 126"); where the study sits
  among all studies of the treatment. Its pooled results mix randomized and observational studies of uneven quality.
- IPAK-EDU's Live Culture Evidence Map: for each use, a one-line key result with numbers, "what it does and does not
  show", the named gaps that block it, and the study that should come next; relative effects turned into "fewer per
  100" at a stated baseline.

Taken: the one-line header of what was studied; how much in people per 100; "what it shows and what it doesn't"; what
would change it. Not taken: a pooled number across study designs; verdicts without the reasons.

## The design

1. `apps/research-mcp/src/atlas/reader-texts.ts`: a reviewed text per shown finding, by P number: the takeaway as the
   title (one sentence, at most 12 words), the question in everyday words, how much (people per 100, or why it can't
   be said), why the grade is what it is, whom it applies to, what was studied, what it shows and doesn't, what would
   change it, where the numbers come from, and who wrote and checked it. Exact checks only: lengths, the page guard,
   contact details, control and format characters, and every number in the title also in the how-much line. Meaning is
   checked by the models that write and check each text, and by review.
2. `apps/research-mcp/src/atlas/trackers.ts`: c19early.org and the Live Culture Evidence Map, linked on the topics the
   owner's request names by exact topic key, with what each does and how far to trust its verdicts.
3. The reader layout (`ASKRIGOR_ATLAS_READER_PAGES=enabled`, off by default): the question, the takeaway, who has
   checked it in one line, at a glance (how much, how sure with four steps and the reason, whom it applies to, what was
   studied, where the numbers come from), what it shows and doesn't, what would change it, then the usual view it goes
   against, the rest of its research's findings, the numbers, the finding as the research recorded it, the research
   behind it, what people report, the trackers, its sources, and how the page was made. Lists show the takeaway. A
   finding with no reader text keeps its claim as its title and its counts, if any, as how much. A finding carrying
   Atlas Release B's person marks never gets a reader text.

## Writing each text

From the finding's page and its sources: numbers from the papers themselves (PubMed abstract, the table the finding
rests on), never from memory. A second model from another company checks every sentence against the same sources; a
fresh model with no context takes the glance test (title and how-much line only: what is it about, how much, how sure).
P-1284 went through both on 1 Dec 2026 (Gemini 4 found five real errors, all fixed; the glance reader answered all
three). The other 44 shown findings follow the same way.

## Steps

1. Done here: the modules, the layout, the setting, tests (`tests/atlas-reader-pages.test.ts`), P-1284's text.
2. Next: reader texts for the other shown findings, each written and checked the same way.
3. Then: the owner's yes, a release with the setting on.
4. Later: the research AI writes a reader text into the card itself (the card's later shape), so a new finding arrives
   with one, and the final check reads it.

## Not done

- No database change, no new tool or action: the texts ship with the image.
- AskRigor's research sees the trackers in the Atlas lookup's words whenever a lookup touches a tracked topic
  (`atlasTrackersLine`; the lookup's structured output keeps its fixed shape). No protocol rule was added: the owner
  named these two sites, and a general rule to start from any tracker would go beyond what he asked.

## The next version, the parts that don't wait for question 453 (2 Dec 2026)

The owner chose 451c on 1 Dec 2026: a Vaccines category, evidence maps like c19early's, the best of the example sites.
The design and mockup are in the owner's private pages (`askrigor/atlas-design/next-version-2026-12-01/`); its four
decisions are his question 453. Built here, behind the same setting:

1. One big how-much line (`howMuchLine`, optional; every number in it is in the how-much text) with the fixed word for
   how sure beside it; lists show it under the takeaway.
2. Links to each part under the title; the day of the research at the top of "At a glance".
3. The research record, the research behind it, what was searched, the sources and how the page was made, folded
   (`details`, no script).
4. The studies side by side (`studies`, optional): one row per study, how it was done, its size as a bar, each result in
   words, and marks on one shared log scale only when every study has a number. P-1284's rows are in words: the Danish
   paper's asthma figure isn't free to read (InfoAccess's free route: not found; the publisher's page asks for a bot
   check, which AskRigor never passes), and its summary gives only all allergic conditions together.
5. A finding's own counts drawn: each group as a bar out of 100, the difference as a dot with its range.

Checked: `tests/atlas-reader-pages.test.ts` and every test importing the Atlas page modules; the pages rendered in a
headless browser at desktop and phone widths.

