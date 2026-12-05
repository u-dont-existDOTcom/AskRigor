# Atlas categories and additional places

Owner answer 453, parts 1a and 4c, 2 December 2026. This draft builds the tree, review input, storage and reader pages. The public copy below is for the owner's review. The placement pass has its own release decision.

## What changes

- The reader Health page keeps existing paths. The original problem labels keep their keys. `supplements` moves under By kind, and `toxins-and-detox` keeps its path with the new label “Toxins and exposures”. “Diet and weight” keeps its problem page alongside the new kind “Food and diet”.
- The Health page links to `/atlas/society-and-history` under “Other categories”. The Atlas home also links there. Society and history has no subcategories. Its root key is used for both storage keys. The reader-page switch gates all new public routes, navigation, secondary lists and breadcrumbs.
- Review can use `later_inputs.placements` with entries such as `{item, subcategory, also_in: ["cancer"]}`. The keys come from `list_unplaced`. Omit `also_in` to preserve extra places, use an empty array to clear them, or use a null home to remove all places. When an extra place becomes home, it is removed from the extra list.
- The existing publication placement wins over a placement on the accepted finding when both resolve to places in the tree. Both lists use the same public visibility rules. Counts include home and secondary items once per page.
- The dedicated table in migration 0052 records at most two secondary rows per home. The old home table and the old function signatures stay in service, including for report approval and removal. The new review functions preserve the old changed-item count.

## Reader text for approval

| Location | Exact new text |
| --- | --- |
| Health introduction | Browse health findings and people’s reports by problem or by kind. |
| Health headings | By problem · By kind · Other categories |
| New problem labels | Lungs, breathing and allergies · Cancer |
| By kind labels | Vaccines · Medicines · Herbs and plants · Food and diet · Practices and therapies · Tests and screening · Toxins and exposures |
| Non-health link and page title | Society and history |
| Society page breadcrumb | Atlas |
| Secondary section on a place page | Also about this, filed elsewhere |
| Finding breadcrumb companion | Also in |
| Health page description | Browse AskRigor Atlas findings by health problem or kind. |

Finding breadcrumbs show the home category and, where it has one, the subcategory, beside the existing research topic. Secondary places are links after “Also in”.

## Rollback and verification

An image rollback uses the existing home table and functions. Additional rows stay stored and hidden by that image. Removing an item’s home deletes its extra rows. Moving a home to an extra place removes the duplicate. The old Health tree omits homes added outside its 22 paths until reader pages are available again. No schema downgrade is needed.

Migration 0052 follows the highest open draft's 0051. The role checks and PostgreSQL fixture exercise the old and new interfaces together, including invalid batches, removal, and short-lived synthetic accounts. The existing reader-page-off reach snapshot stays the baseline. The reader-page-on entries record the new Health page, the renamed Toxins and exposures page on its old path, and the new place routes.
