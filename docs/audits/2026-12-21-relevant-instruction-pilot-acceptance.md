# Relevant-instruction pilot: native MCP acceptance, 21 Dec 2026

**Prepared for staging; not a production deployment.** This is the successor to
draft #759. The source of truth for the candidate's code is
`a92a6c85372daca56a2227bc0862390ee2a5b57b`, based on the exact #759 head
`a182cf230ee057046abdc20f38f73fc6abf72bca`. Main was
`17cde875139fdfeea571fb801fe1a0db116f7ed6` at inspection. No other draft
or existing lean connector trial was deployed or modified.

## Scope and rollback

The owner approved staged relevance selection. Only the exact setting
`ASKRIGOR_RELEVANT_INSTRUCTIONS=dev` and a verified request belonging to a
configured development account select the pilot. Unset, invalid values,
ordinary accounts, unsigned requests and the Action registration retain the
legacy scope. Account eligibility is checked per request, not a cached tool
catalog or an assertion by the client. The installed skill is unchanged from
main. The longer experimental practical advice wording is not part of the
pilot; it remains an independently evaluated hypothesis. The route tags
select existing canonical obligations, including clinical preservation and
safety gates; those obligations were not edited or disabled.

The rollback is to unset that setting in a verified release and restart via
the normal operating procedure. Fresh research runs should be started after
switch changes. Canonical manifests and tool catalog identities do not
change with the switch; the different delivered core has its own scope digest.

**23 Dec 2026 update (owner answer 552a):** the trial is off in production since 04:44 UTC (`ASKRIGOR_RELEVANT_INSTRUCTIONS` unset, same build `cd1f6f5e8`); development accounts receive the full legacy start, and the trial returns only by a new owner decision.

## Observed local native-interface acceptance

A real loopback HTTP server, the SDK's StreamableHTTPClientTransport, and
synthetic authenticated accounts exercised normal /mcp and /mcp/gemini.
Signed-in development versus normal accounts, anonymous refusal, invalid
switch values, catalog equality, manifest equality, core-byte difference,
selection-plan delivery and switch rollback were checked through the wire.
Gemini's signed plan alone could not establish rule delivery; HRP and
Universal obligations remained missing until exact pages were served.
The final-check receipts bind exact spans and core hashes; a stale or wrong
core receipt does not establish the current core. The checks used fixtures,
not Atlas, real research queries, or paid external models.

Measured exact UTF-8 canonical startup bytes before requested scopes:

| Protocol | Legacy | Pilot |
| --- | ---: | ---: |
| HRP | 39,995 | 355 |
| Universal | 29,883 | 2,180 |
| Combined | 69,878 | 2,535 |

This is a 96.37% reduction in initial canonical text, not a token or total-task
cost measurement: subsequent loads add the relevant rules.

The 9-file focused suite had 139 passes and 6 initial legacy/pilot text-fixture
mismatches, corrected before the final commit. Both affected HRP and final-check
files then passed all 45 tests. The two dedicated native HTTP wire tests passed
again in an independent rerun. Typecheck passed. The full repository verification,
reviewed release kit, target-host staging rehearsal, real installed-client
acceptance and production deployment are not recorded as complete by this audit.
