# Measure frozen tool catalogs

From the repository root after `npm ci`:

```sh
node scripts/measure-tool-catalogs.mts
node scripts/measure-tool-catalogs.mts --json
node scripts/measure-tool-catalogs.mts --check path/to/candidate.json --json
```

The read-only script discovers every JSON list in
`tests/fixtures/frozen-tool-lists/`, including new candidates. It accepts an
array of tool definitions or a `{ "tools": [...] }` envelope. Field bytes are
compact UTF-8 JSON members (quoted key, colon, serialized value); absent fields
are zero, and every unlisted key is counted in `other`. Framing bytes account
for commas, braces, brackets and, in the catalog total, the tools envelope.
Consequently the field sum plus framing equals compact JSON bytes exactly,
independent of the fixture's whitespace. Model-visible bytes are the sum of
name, title, description and inputSchema members, **not** a measured client
payload or billed tokens. Both total and model-visible token figures are
estimates (bytes divided by four).

| Frozen list | Tools | Compact bytes | Model-visible bytes | Estimated model-visible tokens |
|---|---:|---:|---:|---:|
| MCP | 35 | 347,567 | 169,016 | 42,254 |
| Claude | 35 | 410,469 | 231,918 | 57,979.5 |
| Gemini | 24 | 24,688 | 22,566 | 5,641.5 |

The report separately checks names in the catalog's descriptions (including
nested schema descriptions) and a conservative shared-source inventory of
literal prose, result guidance, recovery and continuation text in the MCP
app and package source trees. It uses the existing locked Rolldown parser,
not a hand-maintained list of messages or tool names. Known names come from
the frozen lists and the candidate, and matches use exact identifier
boundaries. Missing names are listed with the description path or source
file and line. This catches removed known names, but is not a runtime
reachability proof, a typo detector for unknown names, or a resolver of
dynamically constructed text. In particular, Gemini intentionally omits
tools used by other surfaces; the shared-source inventory flags such
references rather than asserting those messages actually reach Gemini.

The default command reports even existing mismatches; explicit `--check`
returns exit 1 for any missing reference in either inventory. This makes it
usable for a candidate without changing any frozen list. It does not contact
a provider, change the registry, or regenerate fixtures.
