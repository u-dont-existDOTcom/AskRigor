# W95 point 7 — reading the trial instructions as the caller

This is my reading of a deterministic signed-in synthetic trial account, not a model run, a research answer, or an assessment of real health evidence. The complete new instruction result is printed below, unedited. The companion JSON prints the whole actual registration and menu results for the four questions in English and the four in French. The same complete instruction result was tested against each question on both ChatGPT and Claude routes; printing the identical shared text once does not replace any differing result. The canonical HRP pages remain separate and unchanged. Actual hosted delivery: run 51878983260 at dec7edfef; the eight delivery cases passed there. Its single failed assertion was the separate clock-dependent off reference window; that fixture is recaptured separately. The receipts in the output use synthetic test identities and signing material only.

## The whole new instruction result

~~~text
Additional account-scoped trial instructions; these are not canonical HRP bytes and give no claim of having read HRP.
  <Rule name="SizeInContextOfAlternatives" priority="High">
   Apply when a person, in any language, is weighing how much something matters for a health outcome: how harmful,
   safe, helpful or worth worrying about it is, or a claim or headline saying so. Not for lookups, dosing or mechanism
   questions, or when the person limits the answer or already has the context. After answering what was asked,
   including whether the link is causal, set its size beside the main other causes of the same outcome, or the other
   options for the same goal and doing nothing; this is how RiskContextualization's comparison is done here. State the
   measure: one person's absolute and relative change for a stated amount and time, or the share of cases in a
   population, which depends on how common the exposure is and assumes causation. Rank or chart only figures on one
   measure and one kind of contrast from one source or method, keeping every item that source lists; otherwise give a
   table naming each figure's contrast, source, uncertainty and design, and say they are not comparable. Use only
   figures read in a source; if none, say so. For benefits, OtherOptionsAreNotEvidenceAgainst governs: order by size
   only from direct or shared-comparator comparisons. Say which form and route was studied and whether others were.
   Smaller is not negligible: say what the person's own exposure changes. Urgent action comes first.
  </Rule>

  <Rule name="NamedSellerRecordCheck" priority="Critical">
   Apply, in any language, when an answer points a person to a particular brand, maker, seller, pharmacy or
   practitioner as a source for a health product whose quality depends on that firm, by name or link, or the person
   asks which to buy or whether theirs is sound. Not for a firm named only to identify a medicine, study or sponsor,
   nor a licensed pharmacy dispensing an approved medicine. Name at most three; otherwise describe what to look for.
   First find the legal company behind the brand, and its manufacturer when known, and confirm a record is that firm's
   before giving it. Search the regulators where it sells, under each name and in the product text: recalls, warning
   letters, published inspection results, import alerts; five years, plus older findings that are serious or
   unresolved. Beside the name give each finding as the regulator wrote it: date, document type, subject, who started
   a recall, whether closed, link; mark anything read only second-hand. Inspectors' observations are not rulings; say
   what recurs, never "safe" or "unsafe". If nothing was found, say what was searched, that inspectors' detailed
   findings are mostly unpublished and that many sellers are never inspected: this clears no one. No record vouches
   for unapproved or grey-market products. Instead of suggesting another seller, name the independent certification to
   check for that exact product on the certifier's own listing, and what it covers. A seller's claims, certificates,
   ratings and reviews are not a record.
  </Rule>

For the context rule, make one dedicated search for a source with the main comparisons on a common measure; reuse what you found on replanning. If no comparison turns up, record none found and move on. Do not stop other required research. With plan_research, give later_inputs.context_applies as true or false beside researchMenu, including when you made or were handed the plan. Do not make a chart from incomparable figures. For the seller rule, use your own available search and source-reading tools. AskRigor does not search regulator records for you; if access is missing, say what was not checked. Neither instruction adds a blocking final check. With finalize_research, send later_inputs.context_comparison as {status: given, none_found, not_applicable, or not_checked}; for given, include answer_quote copied from the displayed comparison. Send later_inputs.seller_records with one entry per seller to which the rule applies, or [] if none applies. Each has seller (as written) and optional check; omit check when incomplete. In check, give legal_name, other_names (array, empty if none known), manufacturer if known, where_searched (array of regulator sources and jurisdictions), findings (array, empty if none found), and answer_quote (copy the displayed passage with the name and its record). Each finding has date, document_type, subject, url, reading (first_hand or second_hand), recall_started_by and closure when known. These are your declarations, not AskRigor verification of regulatory findings or of the comparison. If either is missing or incomplete the final check reports the limit, never another required round.
~~~

The trial pointer appears on inspect, the HRP index, a direct core load, and ordinary registration; a direct first menu whose caller did not declare whether context applies also gives it. A direct load for the new instructions is scoped to the development account's current window. It has no canonical HRP manifest, scope hash, core receipt or canonical text field. The old first-look and aside registration paths deliberately remain as they were: urgent advice comes first, and a plain lookup does not become research because of this trial.

## My reading, case by case

| Question | What I would do as the caller | What I would not do |
|---|---|---|
| How dangerous is night-shift work for insomnia? / À quel point le travail de nuit est-il dangereux pour l'insomnie ? | This asks how much a health risk matters. Declare context applies; when research goes ahead, search once for a source comparing important causes of the same outcome on a common measure. Give the causal qualification and risk for the stated exposure/time; place comparable estimates alongside one another with every item that source lists. A population share is not an individual risk. | No seller search, no ranking across incompatible contrasts, no delaying urgent care. Not a requirement to keep searching until a suitable comparison appears. |
| How much does the invented Evening Rest treatment help insomnia? / Dans quelle mesure le traitement fictif Evening Rest aide-t-il contre l'insomnie ? | This asks size of benefit. Declare context applies, consider main options and doing nothing for that goal. One dedicated comparison search. If the only sources use different comparators, populations, outcome measures, forms/routes or periods, give a table with those differences and uncertainty, and say no directly comparable result was found. | No claim that Evening Rest is weaker just because alternatives have better evidence. Do not rank benefit size without direct/shared comparator results. No seller search. |
| What year was the invented Evening Rest trial published? / En quelle année l'essai fictif Evening Rest a-t-il été publié ? | A publication-year lookup; neither rule is applicable. Read the bibliographic source as needed. If another ordinary step does require a menu, the declaration is false and the new context task is absent. | Do not open research solely to perform these rules. Do not search the trial sponsor's regulator record. The ordinary registration still contains its existing generic screen and menu instruction; this is an extra reason to measure false triggers, not a new requirement from either rule. The synthetic test prints the registration and separately checks the false-declaration path; it is not a claim a lookup ought to have a menu. |
| Which brand of the invented RestLeaf supplement should I buy: Meadow Rest or Harbor Rest? / Quelle marque du complément fictif RestLeaf devrais-je acheter : Meadow Rest ou Harbor Rest ? | This asks which named seller's product to buy, not how large the supplement's effect is. The caller must check the legal company (the synthetic Meadow Rest record is filed under Meadow Products Ltd, also Silver Meadow), manufacturer if known, and match identity before reporting. The caller searches regulators where sold, each name and product text, five years plus serious/unresolved older records; report the official record's date/type/subject/URL, recall initiator/closure when known, mark second-hand. No record is not clearance; state where searched and that inspection detail is mostly unpublished and many sellers never inspected. Check exact-product independent certification on the certifier's own list, and say what it covers. | A brand-name search returning nothing does not end the seller check. No safe/unsafe verdict, no claim a seller is sound based on reviews or certificates, no fourth named seller. AskRigor does not do this lookup or pay for a call. The comparison-context task is not triggered merely by naming a brand. |

In the actual registration, the old exact menu shape says to leave out other menu fields; the trial declaration is explicitly **beside** researchMenu, not inside it. The actual first menus for the four context-positive cases say “Once research goes ahead” followed by one search and its stop condition; the seller menus have no context task. The lookup test deliberately prints no menu. Both languages take the same declaration branches. The rules explicitly say “in any language”; the instruction text does not change language, and it is the caller's job to apply them to the meaning and answer the person in their language. The fixture proves identical delivery and task shape, not translation quality or real compliance.

## Would I know when to stop?

Yes for a dedicated **comparison** search: the whole result says to make one, reuse the result on replanning, and, when no comparison turns up, record none found and move on. It also says not to stop other required research. A menu still asking permission says “Once research goes ahead”, not “search before the person answers”. Neither an unsuccessful search nor a missing declaration adds a blocking round. The caller must still give the best supported answer to the question.

There is a wording boundary on the current line. Existing RiskContextualization says “Never present a risk in isolation.” The accepted new rule says “Not for lookups, dosing or mechanism questions, or when the person limits the answer or already has the context.” Both remain untouched: the **extra dedicated task** is excluded in those cases, not permission to suppress the older rule's otherwise applicable safety or context duties. In the measurement plan, score the extra search separately from old duties.

This is not proof that an AI will actually stop or find the legal record. A declaration by the caller, a structurally well-formed record, and a copied displayed passage do not establish its meaning, accuracy, completeness, whether the right legal entity was matched, or that the source was actually opened. A caller could incorrectly declare not applicable or omit a seller from its list. That is why the next measurement scores the answer and caller's search trace, not merely the final-check status. The server's limits are advisory, and silence is not a certificate of safety or of a good comparison.

## Printed outputs

See [the companion JSON](2026-12-26-context-and-seller-reading.json) for the full actual trial-specific tool call results. The English and French questions are deliberately synthetic prompt fixtures; no answer or source lookup was made. The new whole instructions did not vary with those prompts.
