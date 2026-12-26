# ChatGPT research guidance and approval prompts

The draft adds the paste-in sentence and the permission guidance to Add AskRigor,
How to research, the README and the plugin skill. The copy names the tools that
can save, send, publish or remove something without a separate ChatGPT approval
under **Allow all tools**. AskRigor's own consent still applies. The Add page and
README name detailed bug reports and the separate yes for keeping failed search
words for up to 30 days. On 30 November 2026 the owner approved the two comparisons and approved publishing the guides after Claude checks the wording.

## Should we correct the labels ChatGPT uses to decide when to ask?

**Recommendation.** Check the approval prompts with a test app first. Batch
confirmed label corrections into the next tool-list update and ask users to
refresh AskRigor once in ChatGPT's app settings. Keep **Allow all tools** an
individual choice.

The committed [ChatGPT and Claude lists](../../../tests/fixtures/frozen-tool-lists/)
each mark 29 of 35 tools as read-only. The smaller Gemini list marks 23 of 24
read-only, including its separate final check. All three already mark finding
and opening a paper, fetching a PDF and paging through its text as read-only
and non-destructive. Every tool on these lists declares whether it is read-only. The
ChatGPT and Claude access tool does both inspections and changes, so ChatGPT
sees a write label even when the specific call only checks an account.

| Behavior in the checked-in lists | Proposed labels for review |
| --- | --- |
| Tools query public indexes, fetch papers or check retractions, or retrieve public videos, forum threads and Reddit posts. The lists mark them all `openWorldHint: false`. | Mark public retrieval `openWorldHint: true`. Keep `readOnlyHint: true` and `destructiveHint: false`. This includes caller-facing reads through PubMed, Europe PMC, ClinicalTrials.gov, Crossref and YouTube, obtaining full text, the Gemini video tools, and the forum readers. Study and review audit checks can stage an analysis in memory and look up its DOI status. Include that public lookup in the labels on routes that can make it. |
| Continuing an open document reads text already fetched. Checking a protocol, reading the research index and calculating coverage also work on bounded inputs. | Keep these tools read-only, non-destructive and closed to outside sources. |
| The account tool checks settings, changes them, deletes shared copies, takes down reports and can share reports in the Atlas. The owner review tool can publish or withdraw Atlas findings. Both are marked as writes. Only owner review is marked destructive, and both are marked closed. | Keep both marked as writes and mark both as potentially destructive and open to outside effects on the routes that can publish. If the approval test shows that account checks alone cause prompts, consider giving those checks a separate read-only tool. Measure that change separately. |
| The ChatGPT and Claude final check can save free-contributor findings. A separate save tool can save paid-private findings. Either can supersede an earlier card for the same question, withdrawing its old public findings when the feature is enabled. Both are marked as non-destructive, closed writes. | Keep both marked as writes. Mark them potentially destructive where they can replace or withdraw findings. Use `openWorldHint: true` where the tool can publish to the Atlas or make open-ended external lookups. Keep Gemini's separate final check read-only and non-destructive. |
| Feedback and research contributions go to bounded review queues. | Keep them marked as non-destructive writes to bounded destinations. |

Compare the generated lists for ChatGPT, Claude and Gemini against the saved
lists. Labels apply to the whole tool, so check all of its actions, including the
ones an ordinary account cannot use. In a test app with harmless data, count approval
prompts for opening and paging a PDF, inspecting access, running the final check
and attempting a save or deletion. Compare a fresh chat before and after one app
refresh with the same permissions. Check that write actions still need the right
account permissions and consent. ChatGPT already receives the read-only hint for
PDFs. A source audit alone cannot tell why a particular prompt appeared.

In the owner-only sample app on 30 November, ChatGPT opened and paged the
toy PDF without an approval card in read-only mode. Inspecting the dummy
account raised an approval card both before and after refreshing the
sample app's tools. With Allow all tools, the same six sample calls finished
without a ChatGPT approval card, and the test service still refused the two
requests that lacked its consent. This result applies to the sample app in
ChatGPT web.

Sources for the labels and prompt behavior are the
[OpenAI tool reference](https://developers.openai.com/plugins/reference#annotations)
and [ChatGPT permission help](https://help.openai.com/en/articles/20001495-managing-app-permissions-in-chatgpt).

## Should we test a direct instruction in AskRigor's final check?

In four answers on 30 November, ChatGPT left the listed fixes undone when
relying on AskRigor's own full-protocol line. The guides ask the person to type
the exact instruction in every research message, including follow-ups.

**Recommendation.** Keep the user's instruction in the guides. Measure whether
a more direct final-check line improves repairs before changing the result.
The candidate for a check with required
steps still open is **“Fix every item listed under Required fixes before answering.
Then check the revised answer again.”** Use the existing list of blocking steps.
Passing checks, advice, limits to disclose and stopped checks keep their current
handling. The [current check rules](../../final-check.md) describe those cases.

Compare three versions in fresh ChatGPT conversations using the same model, mode,
app permissions, research question, draft, sources and check results. Rotate their
order and run each question more than once. Use public or synthetic cases and a
test app returning recorded results, with saving and sending disabled, using a
ChatGPT subscription and no paid API calls.

| Version | User's message | Final check result |
| --- | --- | --- |
| Current behavior | Ask ChatGPT to follow the full protocol. | Current wording. |
| Direct instruction | Same words as current behavior. | Put the candidate line next to the existing required fixes. |
| What users can do now | Use the paste-in sentence from the guides. | Current wording. |

Include a case for each current blocking check, a case with several required fixes
and an advisory note together, a passing answer with limits, and a case that cannot
be repaired with the available sources. Check the answer the user would see
against the last checked draft. Record how many runs fixed every required item
before answering, how many passed, the number of check calls, elapsed time and any
ignored limits, new errors or needless repeats. Have a reviewer score the answers
without knowing which wording was used. The older timing notes in
[the check's messages](../../../apps/research-mcp/src/final-check-messages.ts)
give a reason to count extra calls after a pass.

Recommend a change only if the direct instruction reliably improves on the current
wording, performs at least as well as the paste-in message on required fixes, and
preserves answer quality and honest handling of checks that cannot pass. Report
the time tradeoff and any added calls before asking to release it. Until that
comparison is run, the draft guidance stays in place.

## Follow-up on 1 December

The [earlier comparison](https://github.com/u-dont-existDOTcom/AskRigor/pull/576)
tested the direct command above. Each version ran nine synthetic cases twice,
and every version repaired the listed issues. Blind review found one unsupported
claim with the direct command. Those results did not support replacing the
current wording with a demand to pass before answering.

The owner approved the tool-label work and explained that GPT sometimes could
not fix an item and kept going back to a check that refused it. The
[next tool-list update](../../tool-list-changes-waiting.md) carries the label
corrections. The current follow-up changes only the advice on an open final
check. Ask GPT to try every fix it can, recheck after progress that could resolve
an open issue, and give a partial answer with its limits if it gets stuck.
The check still reports truthfully whether it passed.

The private sample app opened and paged the toy PDF and inspected the dummy
account. Simulated save and deletion both refused without consent. Connector
responses alone give no fresh count of ChatGPT approval cards. In the
missing-source case the fixture returned a stop after one revised answer, and
the caller made no further check. These calls check the sample responses and stop
path. A fresh comparison in ChatGPT is still needed to measure whether the new
advice improves repairs or cuts useless retries. Include a case where one
problem can be fixed and another cannot. Count repairs, repeated checks,
unsupported claims and elapsed time before considering a release.
