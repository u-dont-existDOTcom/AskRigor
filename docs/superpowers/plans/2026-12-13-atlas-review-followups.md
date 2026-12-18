# Findings review follow-ups, 13 December 2026

Owner-authorized maintenance after the review of #684. Base af90c50b includes release 9012995d.
Keep the pull request in draft. Each numbered step gets its own commit, verification and push.
Use the draft checklist and comments for results and continuation.

1. Derive a reviewer role from the existing authorization check, store it with the private decision in migration 0060, and show it to reviewers. Test retries, inspection and privacy.
2. Check publication coverage by content digest and finding position after adoption.
3. Extend the same unreleased migration to check the inspected card hash as well as the shared content digest. Test both outcomes in memory and PostgreSQL.
4. Preserve the paid-private marker when forgetting and refiling. Prove bulk publishing still refuses the card.
5. Check switch references and decision provenance. Queue wording for the next catalog change.

For each step, search the tests for affected functions, exercise their suites and run npm run verify.
Use installed dependencies and synthetic fixtures only. Leave self-review, the second login's scope and earlier publications to the owner.
