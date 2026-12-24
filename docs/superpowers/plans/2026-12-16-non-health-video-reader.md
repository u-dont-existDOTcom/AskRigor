# Read claims outside health in public videos

The current reader can return an empty result for a talk with many factual claims because the prompt asks only about health.

1. Preserve the current request and response bytes by default. Accept an explicit `later_inputs.claim_domain` of `health` or `other` on a fresh whole-video reading. Reject invalid values and attempts to switch a pending reading.
2. Select between two fixed prompts. Send the public watch URL and fixed instructions only. Keep the same provider, budget limits, language handling, time links and response schema.
3. Label the broader reading and carry it through the signed continuation and receipt. Keep the newest claim list separately for each video and domain. An assessment for one list must never settle a claim on the other.
4. Check these paths with invented data, fake providers, the frozen tool catalogs and the deterministic suite. A live video test is separate and requires owner approval.

No change to the evidence rules, the tool catalog, the release or account settings.
