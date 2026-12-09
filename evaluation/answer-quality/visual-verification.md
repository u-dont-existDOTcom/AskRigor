# Stroke subtype prototype: browser visual verification

Development-only. This records the browser check the plan asked for before the prototype is used in any comparison.
No runtime behaviour, connector answer or final-check panel changed.

**When and how:** 9 Dec 2026, Claude (the session that took this draft over), in a Chromium-based browser pane,
serving `evaluation/answer-quality/` from a local static server (`python3 -m http.server`). Viewports: 1024 px wide
(desktop) and 375 x 812 (phone emulation). Contrast computed with the WCAG 2 relative-luminance formula.

## Faults found in the first version (`e4c65b18`) and what changed

| # | Fault | Seen as | Fix |
|---|---|---|---|
| 1 | The HTML preview pointed its two images at `ischemic-mechanism.svg` and `hemorrhagic-mechanism.svg`, but the files are in `assets/` | Both diagrams broken (natural width 0); only the alt text showed | `src="assets/..."` |
| 2 | The diagram row touched the comparison table | No gap between table and figures | `margin-top: 22px` on `.diagrams` |
| 3 | Hemorrhagic diagram: the footer was centred at x 595 with `text-anchor: middle` | "not a diagnosis" cut off at the right edge | Left-aligned at x 32, like the ischemic diagram |
| 4 | Hemorrhagic diagram: the break was drawn on the vessel's top wall while the blood left from the bottom, and the tissue it entered had no label | The mechanism could not be read from the picture: blood seemed to curl inside the vessel | Break on the wall that faces the tissue; blood runs from it into a labelled "Brain tissue / blood leaks in" region and collects there |
| 5 | Ischemic diagram: "less blood flow" was wider than its tissue outline | Text over the outline's edge | Larger tissue region; label "Brain tissue / gets less blood" inside it |
| 6 | Both diagrams: 800 px canvas with 15 to 18 px labels | On a phone (one column, about 335 px) the footer rendered at about 6 px and labels at about 7 px | 640 x 410 canvas, labels 18 to 20 px, footer 16 px: on the phone, title 15.7 px, labels 10.5 px, footer 8.4 px |

Both diagrams now share one layout (vessel, flow arrows, the same tissue colour) so the pair reads as a comparison.
The alt texts and SVG titles were kept; the ischemic SVG's description was reworded to match its new label.

## Checks after the fix

- **Images load:** both 640 px natural width, shown at 452 px each on desktop, 335 px on the phone. No horizontal
  scrolling at either width.
- **Order on the first screen (phone, 812 px tall):** the direct answer, then the urgent warning (ends at 426 px), then
  the shared-versus-hemorrhage table (ends at 679 px), all before the diagrams. This is the order the fixture's
  `expectedFirstScreen` and `visualPlacement` ask for.
- **Contrast (WCAG AA needs 4.5:1 for normal text):** SVG footer 5.23, subtitle 7.44, tissue label 7.52, rupture label
  9.21, clot label 10.62; HTML hemorrhage column 8.36, captions and footnotes 5.87, warning 12.08, shared column 9.37.
  All pass. (The old footer colour was 4.85.)
- **Accessibility markup:** each `<img>` has alt text naming the mechanism; each SVG has `role="img"` with a title and
  description for when it is opened on its own; the table has header cells; meaning never depends on colour alone (the
  columns are labelled).
- **Content of the table and alt texts:** read against the fixture: shared features and features more associated with
  hemorrhage match `expectedFirstScreen`; the diagnostic limit and the risk-factor note are present; the schematics
  claim no frequencies and no anatomy to scale.

## Not verified here

- Rendering inside the AskRigor connector answer in ChatGPT, Claude or Gemini, or in the final-check panel. Whether an
  image can be shown inline beside a connector answer is a separate surface feasibility test (plan, section 7).
- The Markdown preview's rendering on GitHub is checked separately after push (see the PR comment).
- A screen reader pass.
- The medical content was not re-sourced in this pass. The final answer still needs source-linked figures (for
  example likelihood ratios for headache, vomiting, reduced consciousness and seizures) from sources read in full.
