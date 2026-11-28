# Homepage redesign prototype: handoff notes

Throwaway prototype for the VITAgent home page. Not linked from the site and not meant to ship as is.
The chosen direction must be rebuilt properly into `site/index.html`, `site/assets/style.css` and `site/assets/app.js`,
after which this folder is deleted.

## Run it

```sh
python3 -m http.server 4173 --bind 127.0.0.1 --directory site
```

- Prototype: http://127.0.0.1:4173/prototype-home/  (variant **G** only; the rejected variants A–F, the variant
  switcher and the screenshot gallery were removed. They remain in the original handoff patch.)

## The chosen direction: variant G

Everything lives in `index.html` (`const Gv = { ... }`), rendered by the four lines at the end of the file.

Look and feel
- Layout, whitespace and type from an earlier "Riso zine" round: huge misregistered wordmark "VITA / gent"
  (Bricolage Grotesque 800, blue layer + cyan layer offset with `mix-blend-mode: multiply`), Space Mono body,
  thick 3px section rules, uppercase section titles.
- Palette ("sterile blue", `GP` in the code): blue `#1d5fbf`, cyan `#19b3c9`, light `#cdeef4`, signal red `#ff5a5f`
  (used only for the NeurIPS sticker, "now", dates and agent detections), paper `#f3f6f7`, ink `#0c1f33`; faint grain overlay.
- Light motion only, all disabled under `prefers-reduced-motion`.

Structure (same sections as the live site)
1. **Overview**: wordmark + claim; hero disc = the paper's real case (Fig. 1 teaser, clipping & cutting) redrawn as
   flat two-ink shapes (grasper, clipper, gallbladder, cystic duct) with the paper's own labels appearing in turn:
   `grasper`, `<clipper, clip, cystic duct>`, `tools: grasper, clipper`, `phase: clipping & cutting`.
   Below it: the vīta / agent dictionary and the dot-matrix vital trace (ported from `site/assets/app.js`).
2. **Pathway**: three stages with misregistered numerals.
3. **News**: dashed tickets with date stamps (data from `site/assets/config.js`).
4. **Artifacts**: five straight colour cards with the live site's animated dot-matrix emblems; the live site's
   system map with travelling packets (hovering a card highlights its region); then "Inside SurgKnow-Bench":
   an organ map of the seven procedures with leader-line labels (datasets and tasks from the paper's appendix),
   hover highlights organ + label.
5. **Team**: dotted-leader credits with monochrome institution logos per person, plus the live site's institution filter.

## Assets added by the prototype (all untracked so far)

| Path | What | Licence / note |
|---|---|---|
| `site/assets/organs-ai/*.png` | the seven organs, cut out of one Google Gemini image (used by G) | AI-generated; page states "AI-generated, for orientation only"; anatomy should be checked by a colleague before launch |
| `site/assets/logos/mono/{lmu,tum,zeiss,neurips}.png` | monochrome logos (one ink colour) | trademarks of the institutions; used to show affiliation |

## Constraints and decisions to respect

- **No dataset frames on the site** (README / DESIGN.md). The hero is a redrawing, not a frame. Most source
  datasets are CC BY-NC-SA 4.0; showing real frames would need a team decision and attribution.
- Institutions shown are exactly those in `site/assets/team.js` (LMU, TUM, ZEISS, Independent).
  Open question: the NeurIPS poster also lists MCML, Oxford, Stuttgart and relAI, but commit `3a4f750` removed
  Oxford from the team. Not used until the team confirms.
- The CVPR 2027 SurgEvolve paper is under double-blind review: do not put its method, figures or numbers on the site.
- Only facts verifiable in the NeurIPS paper are shown (7 procedures, 7 tasks in 3 families, perceive / retrieve /
  submit). Sample and model counts are inconsistent across drafts and are left out on purpose.

## Next step

Fold variant G into the real site (rewrite properly, update DESIGN.md to the new decisions, keep
`scripts/check_site.py` passing), then delete `site/prototype-home/` and unused assets.
