# W116 — tool reference text and understandable inputs

Base: accepted #830, `eed8926ac148b2f809e7b0697515bcc9d72e9062`. Source: #666, `ff1a3851f7b8d433c8a78260393f8f425589f869`. Draft only; no release, provider call, package addition, or account/configuration change.

## Checklist
- [ ] Inventory ordinary, Claude, short and Gemini lists; compare exact current and #666 strings with the proposed strings, including where each removed requirement remains available before the relevant action.
- [ ] Explain actual opaque input fields and their boundaries; retain old field names, accepted values and signature checking. Prefer informative descriptions over changing signed wire values. Never promise privacy properties not established by the encoding.
- [ ] Resolve each waiting row on its existing evidence; leave unsettled feature switches off.
- [ ] Implement account-scoped comparison, default off, with today's list bytes and versions preserved for every other account; preserve old clients and report the list version appropriate to the surface.
- [ ] Hosted synthetic tests for each surface, switch isolation, old input/receipt compatibility, truthful consent and refusal text, and saved-run failure signals; full hosted verification.
- [ ] Review and attack; report remaining questions and exact generated versions. Real-app comparisons and refresh need the owner's later decision.

The aim is plain, true reference text, not any attempt to influence an app's safety decision. A tool description may still state a requirement when the runtime cannot give it at the right moment. No real app interaction or safety-check experiment in this draft.
