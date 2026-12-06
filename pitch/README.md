# Pitch material

The deck and what builds it. The pitch text is `docs/PITCH.md`; every number's source is in
`docs/research-numbers.md`.

| File | What |
|---|---|
| `pitch-white.pptx` | The deck, white version (14 slides: 13 sources and thanks, 14 Lean Canvas as backup) |
| `pitch-dark.pptx` | The earlier dark version |
| `solution-slides.pptx` | Two draft Solution slides (A: three steps, B: today vs CargoPass), not in the deck yet |
| `template-CarrotFinder.pptx` | Standard pitch template (Intro, Problem, Solution, Product, Validation, Market, Competition, Go-to-market, Business model, Ask, Team, Thanks) to compare our deck against |
| `pipeline-mono.png` | "How it works" diagram (slide 6) |
| `lean-canvas.png` | Lean Canvas |
| `ui-light/` | Light-mode app screenshots used in the deck, and the demo invoice |
| `session-summary.md` | Notes from the first pitch session (5 Dec, partly out of date) |
| `source/` | What builds the files above |

## Rebuild

- **Deck:** `cd source`, `npm install`, then
  `$env:PPTX_SKILL="<path to the pptx skill>"; node build-white.js ..\pitch-white.pptx`
  (`apply_theme.js` comes from Claude's pptx skill).
- **Diagram:** open `source/pipeline-mono.html` in Edge headless, 2000 x 860:
  `msedge --headless=new --window-size=2000,860 --screenshot=..\pipeline-mono.png file:///.../pipeline-mono.html`
- **Lean Canvas:** `node canvas-shot.js ..\lean-canvas.png` (needs `puppeteer-core`), or Edge headless at
  1800 x 1160, scale 2, as for the diagram.
- **Screenshots** (`source/screenshots/`): run the backend and the web app locally, set `SHOT_EMAIL` and
  `SHOT_PASSWORD` to a test account on your own backend, then `node declared.mjs` / `node review.mjs review`.
  They click through the Fliesen Weber shipment, which the app no longer seeds (`dc95833` removed the demo
  data), so create that shipment first or change the names in the scripts.
  `node review-flags.mjs` takes the Review slide's screenshot: the demo shipment from
  `docs/etransport/demo-shipment` with line 2's NC code missing and its gross weight misread (27.5 kg
  instead of 275). If the web app was started with an old LAN API address, set `SHOT_API_FROM` to it.
