# Conditional counterevidence (development experiment only)

Ordinary workflow remains unmodified. Full comparator repeats the previous bounded post-draft scan: for 3–5 pivotal claims assess strongest counterevidence or alternative explanation, whether actually investigated, and do targeted research on material gaps. Conditional comparator tracks the same type of gaps while normal research occurs. After normal selected tasks finish, it declares 3–5 pivotal claims with actual observations and an explicit action/impact decision, runs this advisory gate, follows only target decisions, and writes/finalizes the answer as usual. No blanket extra post-draft scan. Both can make ordinary finalizer corrections. No additional custom numerical checker in any arm, to isolate the counterevidence policy; existing finalizer checks unchanged.

`python3 conditional_gate.py PRIVATE_LEDGER.json PRIVATE_RESULT.json`
`python3 -m unittest -v test_conditional_gate.py`

The input schema contains exactly `{"claims":[...]}`. Each claim:
- id, claim, counterevidence: concrete decision-important claim and plausible contrary result, limitation, subgroup or competing explanation;
- impact (material/minor), impact_reason: would this gap plausibly change recommendation, conclusion or confidence? If uncertain but plausibly consequential choose material and explain;
- status (examined/partial/unresearched/inaccessible). Examined means the relevant disconfirming evidence has actually been investigated enough for the claim, not merely that a paper was found; screening alone cannot close it and abstract sufficiency is a model judgment; reflect meaningful limits and conflicting findings in answer. Partial/inaccessible preserve the actual limits.
- observations: list of {source,depth,observation}; source is actual receipt-linked source identity or honest external provenance, depth full_text/partial_text/abstract/screened/route_failure; observation records actual contrary evidence or limitation discovered. No invented source. Unresearched requires empty observations.
- next_action: concrete additional search/read action within selected tasks, or null when no feasible additional action or none needed; action_reason explains why.
Model makes semantic/materiality/adequacy decisions; code validates declared structure and classifies. No text matching proves completeness. Keep original prerepair ledger, actual output and action/result trace. Invalid ledger isn't a skip; correct formatting once, preserve failure, otherwise unresolved and use ordinary scientific judgment. No extra search permitted by the gate for skip_minor or skip_examined, but still follow any ordinary selected tasks and actual finalizer directions. Report unresolved claims. No mandated number of extra studies or stopping criterion. Do not invoke code after seeing key/grade.

`verify_three.py ROOT CASE` checks exact common menu inputs and returned fields across three arms plus exact checked final answer bytes. Writes private randomized identical-form answers and sealed arm mapping; grade before unsealing.
