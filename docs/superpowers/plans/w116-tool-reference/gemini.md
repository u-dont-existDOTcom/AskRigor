# W116 — gemini exact wording comparison

Today is the published list on accepted #830. #666 is the final draft's corresponding list (it did not publish the short list). A dash means no published description or no corresponding field/list. The proposal is the candidate only; the default remains byte-for-byte today. An unchanged entry retains today's wording. This table contains every tool description and each field description changed by the proposal. It is not a claim about a live app's display.

| Tool or exact schema path | Today | #666 | Candidate |
|---|---|---|---|
| `get_protocol_manifest` | Lists canonical protocol identity, SHA-256 metadata, running. | Lists canonical protocol identity, SHA-256 metadata, running. | Canonical protocol versions, identities and hashes. |
| `load_protocol` | Canonical protocol text, 40,000-byte pages. section: "index". | Canonical protocol text, 40,000-byte pages. section: "index". | Protocol pages; index lists sections; signed run ID. |
| `verify_protocol_integrity` | Validate canonical protocol structure and optionally match its. | Validate canonical protocol structure and optionally match its. | Checks structure and optional SHA-256. |
| `search_pubmed` | Search PubMed citations and return stable PMIDs with titles. | Search PubMed citations and return stable PMIDs with titles. | Paged PubMed citations. |
| `fetch_pubmed_record` | Retrieve one PubMed citation by PMID, preserving only metadata. | Retrieve one PubMed citation by PMID, preserving only metadata. | PubMed record by PMID. |
| `search_europe_pmc` | Search Europe PMC records while preserving provider source. | Search Europe PMC records while preserving provider source. | Paged Europe PMC records with source. |
| `acquire_open_full_text` | Acquires one paper identified by at least one of doi, pmcid or. | Acquires one paper identified by at least one of doi, pmcid or. | Paper acquisition by DOI, PMCID or PMID. |
| `continue_open_full_text` | Retrieves the next contiguous page of an existing. | Retrieves the next contiguous page of an existing. | Next contiguous full-text page by handle. |
| `validate_study_method_audit` | Validates a full-text, source-linked individual-study audit on. | Validates a full-text, source-linked individual-study audit on. | Checks a source-linked study audit. |
| `validate_review_method_audit` | Validates a full-text, source-linked review or guideline audit. | Validates a full-text, source-linked review or guideline audit. | Checks a source-linked review/guideline audit. |
| `search_clinical_trials` | Search ClinicalTrials.gov studies with provider pagination and. | Search ClinicalTrials.gov studies with provider pagination and. | Paged ClinicalTrials.gov search. |
| `fetch_clinical_trial` | Retrieve one ClinicalTrials.gov study by NCT ID, preserving. | Retrieve one ClinicalTrials.gov study by NCT ID, preserving. | Trial registry record by NCT ID. |
| `resolve_doi` | Resolve a DOI or bibliographic citation through Crossref. | Resolve a DOI or bibliographic citation through Crossref. | Crossref DOI or citation resolution. |
| `check_retraction_status` | Check traceable Crossref update metadata for a DOI without. | Check traceable Crossref update metadata for a DOI without. | Crossref updates; silence is not validity. |
| `search_youtube` | Searches YouTube videos and returns API-visible metadata with. | Searches YouTube videos and returns API-visible metadata with. | YouTube video metadata search. |
| `get_youtube_video` | Retrieve one API-visible YouTube video by supported ID or URL. | Retrieve one API-visible YouTube video by supported ID or URL. | YouTube metadata by ID or URL. |
| `get_youtube_comments` | Retrieve all API-visible YouTube top-level comments and, by. | Retrieve all API-visible YouTube top-level comments and, by. | Accessible YouTube comments and replies. |
| `search_youtube_comments` | Retrieve a query-bounded API-visible YouTube comment-thread. | Retrieve a query-bounded API-visible YouTube comment-thread. | YouTube comment search and replies. |
| `audit_youtube_community` | Retrieves YouTube community evidence in one read-only call. | Retrieves YouTube community evidence in one read-only call. | YouTube discovery/comment audit. |
| `survey_youtube_community` | Surveys bounded YouTube video candidates for a. | Surveys bounded YouTube video candidates for a. | YouTube candidate and comment-count survey. |
| `audit_youtube_video_community` | Retrieves one material YouTube video's unfiltered API-visible. | Retrieves one material YouTube video's unfiltered API-visible. | One video's comment/reply audit. |
| `get_research_frontier` | Retrieve an exact stored formal research frontier by frontier. | Retrieve an exact stored formal research frontier by frontier. | Stored research plan by ID. |
| `submit_lesson_candidate` | Report an AskRigor bug, preference, or feature request. Show the de-identified report first and submit only after the user agrees. Send one report per incident. | Report an AskRigor bug, preference, or feature request. Show the de-identified report first and submit only after the user agrees. Send one report per incident. | Files one deidentified lesson per incident for private review after the user sees and agrees to the report. No identity, health story, quotes or chat. Covering rules first. |
| `finalize_research` | Before sending, check source links and reading depth. Send the exact draft, its run and receipts, key sources, and required sections. Relay the returned line. | Before sending, check source links and reading depth. Send the exact draft, its run and receipts, key sources, and required sections. Relay the returned line. | Checks exact draft before answer, signed run and results, source links, reading depth and required sections. The answer ends with its check line. |
| `verify_protocol_integrity.input.expected_sha256` | Optional lowercase SHA-256 digest that must. Pattern: ^[a-f0-9]{64}$. | Optional lowercase SHA-256 digest that must. Pattern: ^[a-f0-9]{64}$. | Optional exact SHA-256. Pattern: ^[a-f0-9]{64}$. |
| `submit_lesson_candidate.input.existing_rules` | Name exact current HRP or Universal rules and their status, or explain the missing rule in none. | Name exact current HRP or Universal rules and their status, or explain the missing rule in none. | Exact loaded rules or none with missing rule. Unknown cause stays unknown. |
| `submit_lesson_candidate.input.consent_scope` | Use "conversation" only with consent for the whole chat. | Use "conversation" only with consent for the whole chat. | conversation: consent for the whole chat. |
| `submit_lesson_candidate.input.detailed_report` | Only if enabled in the account's AskRigor settings. Show it before asking for consent. | Only if enabled in the account's AskRigor settings. Show it before asking for consent. | Account setting on; shown before consent. |
| `submit_lesson_candidate.input.check_report_token` | Exact token from a stopped final check, after consent. | Exact token from a stopped final check, after consent. | Masked report token, with consent. |
| `finalize_research.input.run` | — (not published) | — (not published) | Signed run ID. |
| `finalize_research.input.receipts` | — (not published) | — (not published) | Signed results. |
| `continue_open_full_text.input.document_handle` | — (not published) | — (not published) | Paper handle. |
| `validate_study_method_audit.input.document_handle` | — (not published) | — (not published) | Read handle. |
| `validate_review_method_audit.input.document_handle` | — (not published) | — (not published) | Read handle. |
| `audit_youtube_video_community.input.continuation_token` | — (not published) | — (not published) | Audit continuation. |
| `load_protocol.input.run` | — (not published) | — (not published) | Signed run ID. |
| `search_pubmed.input.run` | — (not published) | — (not published) | Run ID |
| `fetch_pubmed_record.input.run` | — (not published) | — (not published) | Run ID |
| `search_europe_pmc.input.run` | — (not published) | — (not published) | Run ID |
| `acquire_open_full_text.input.run` | — (not published) | — (not published) | Run ID |
| `continue_open_full_text.input.run` | — (not published) | — (not published) | Run ID |
| `validate_study_method_audit.input.run` | — (not published) | — (not published) | Run ID |
| `validate_review_method_audit.input.run` | — (not published) | — (not published) | Run ID |
| `search_clinical_trials.input.run` | — (not published) | — (not published) | Run ID |
| `fetch_clinical_trial.input.run` | — (not published) | — (not published) | Run ID |
| `resolve_doi.input.run` | — (not published) | — (not published) | Run ID |
| `search_youtube.input.run` | — (not published) | — (not published) | Run ID |
| `get_youtube_video.input.run` | — (not published) | — (not published) | Run ID |
| `get_youtube_comments.input.run` | — (not published) | — (not published) | Run ID |
| `search_youtube_comments.input.run` | — (not published) | — (not published) | Run ID |
| `audit_youtube_community.input.run` | — (not published) | — (not published) | Run ID |
| `survey_youtube_community.input.run` | — (not published) | — (not published) | Run ID |
| `audit_youtube_video_community.input.run` | — (not published) | — (not published) | Run ID |
| `get_protocol_manifest.input.tool_list_version` | The version of AskRigor's tool list this app. Length: ≤100. | The version of AskRigor's tool list this app. Length: ≤100. | Tool-list version. |
