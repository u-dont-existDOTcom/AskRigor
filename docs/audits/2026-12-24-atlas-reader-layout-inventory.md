# Atlas reader layout, 24 December 2026

Inventory only, from the local renderer at main 23795dae0 and the stacked reader drafts. The fixture uses invented findings, placements, a report, user counts, signed-in records and dossiers; the handler dispatches in memory without a listener, network or provider. No page has been converted for this refresh.

With the reader switch on:

| Page kind opened | Layout |
| --- | --- |
| Atlas home | Reader home, with reader links and takeaways when available |
| Health index; legacy Health subcategories; the eight additional Health subcategories; Society and history | Reader category tree and finding lists; new routes answer 200; unchanged subcategory labels render the same in this fixture |
| Individual findings (public, signed in, person-marked) | Reader finding layout, including fallback for findings without reviewed reader text |
| Findings index and later list; challenges; search (empty, matching and no results); map | Existing layouts; reader takeaways in their finding lists where available |
| Topics index and later list | Existing layout; dossier topic entries retained |
| Mixed finding/dossier topic, including later dossier page; dossier-only topic | First mixed page supports reader finding text/trackers (none in this invented topic); dossier-only and later dossier page keep the dossier layout |
| Individual public research dossiers | Existing dossier layout |
| Published people's report (public and signed in) | Existing report layout, with the reader placement trail when applicable |
| Research requests, comment maps, changes, share form | Existing layouts |
| Account, comments, reports, private owner page, signed-out prompts | Existing layouts |
| Account research record group, ungrouped steps, all/group/ungrouped downloads; signed-out record refusal | Existing record layouts and attachment format |
| Public users page and SVG; sitemap | Existing layouts / formats |
| Person correction form; failed sign-in callback; missing finding, dossier, route | Existing layouts / messages |

The fixed scenario opens 74 main URL/session combinations (68 successful, four missing including the disabled person form, one refused record and one failed callback) plus nine reader-only category URLs. The person-correction form is also opened successfully with its mark on and a synthetic saved reading; its random form token is fixed in the capture test. No form is submitted, and no sign-in redirect is followed. The stylesheet, an asset rather than a page layout, is the only switch-off byte difference found before point 5.

