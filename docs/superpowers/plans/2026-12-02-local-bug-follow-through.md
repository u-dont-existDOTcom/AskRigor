# Offline follow-through for the partially fixed bugs

Base: AskRigor main at `bc194af210336687f06785a5141e4d410aec22cc`.

| Report | Offline check and disposition |
| --- | --- |
| No final check after research got a go-ahead (#431) | Reproduce the strict runner returning its earlier answer after an AskRigor menu approved the registered target but the follow-up claimed the turn was not research. Use the existing missing-check repair path. A menu that asks the person to wait or names an unregistered target does not prove research started. |
| Approved report body altered after submission (#357) | Reuse the original bug draft's exact-body comparison for both new issues and occurrence comments. The queue verifies the address and body with a separate read and reports an unavailable result if it cannot verify delivery. Use the existing public result contract. The original draft also proposes a distinct message for a write whose storage could not be confirmed. |
| Repeated final checks (#383) | The existing draft's regression found that main omits the requested input and check deltas. The original draft carries the proposed additional result field. This draft adds no such field or guidance. |
| First pass during approved deeper work (#377) | The original bug draft covers the separate full-research authorization and pending-work path. Showing that a native app follows it needs a separate replay. |
| Community or source interpretation (#438, #359, #331, #330, #329, #328) | The remaining question is which evidence the app reads and how it applies that evidence. Existing declarations and reading fixtures cannot show what a native answer would do. |
| Native continuation and report diagnosis (#475, #434, #390, #366, #326) | These need the app's saved-card path, conversation, or reasoning before the connector receives a call. A connector fixture does not establish those outcomes. |

The six blocking final-check rules and frozen tool lists are outside this change.
The stored-body identity type uses GitHub response keys so the generated debug-report allowlist keeps its existing entries. Tests use invented model-event and GitHub responses. Both fixed cases failed on main and passed with the changes. All 328 tests across the six affected suites passed on Node 24.18.0. Full verification runs in GitHub Actions on the draft.
