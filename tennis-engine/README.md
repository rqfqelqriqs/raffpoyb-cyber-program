# BREAKPOINT — Tennis Outcome Engine

A single-page dashboard that predicts **who wins a tennis match** (not whether the
price is good) and explains every pick in plain English, from the angles you'd
otherwise spend hours researching: ranking, surface mastery, recent form, fitness
and injuries, freshness/fatigue, serve & return quality, head-to-head, stakes, and
weather.

It is built for a **high strike rate through selectivity** — the engine grades
every match and only calls the ones with a real edge "playable", so a disciplined
card is the default.

## Files

| File | What it is |
|------|------------|
| `index.html` | The dashboard (markup + the whole design system). |
| `engine.js`  | The model — pure, no DOM. Elo anchor + 8 weighted factors → win probability + a written read-out. Testable on its own. |
| `app.js`     | The interface — the split-arc dial, the tug-of-war, the builder, tracker, and the live-load / command panel. |
| `server.mjs` | **The local app.** Serves the dashboard and proxies Sportradar so the **⚡ Load live picks** button works (your key stays on your machine). |
| `sportradar.mjs` | Shared enrichment core (pull + map a day's slate), used by the server and the CLI. |
| `fetch_sportradar.mjs` | CLI alternative: pull a day's matches and print the slate to paste. |
| `start-mac.command` / `start-windows.bat` | Double-click launchers for the local app. |

## How the model works

Every match collapses to one number **D** — the net rating edge toward player A,
in Elo points:

```
D = (baseA − baseB)  +  completeness · Σ ( weight_f · delta_f )
baseRating(rank) = 2100 − 130 · ln(rank)          # ranking is the anchor
P(A beats B)     = 1 / (1 + 10^(−D / 400))         # standard Elo expectation, capped at 95%
```

Each of the eight factors contributes a signed Elo **delta** (that's what the
tug-of-war draws). When your data is thin, the adjustments are shrunk toward the
ranking anchor and the confidence grade is discounted — the engine never bluffs a
number it didn't earn.

**Grounding.** A surface-aware Elo expectation is the public method that tracks the
betting market most closely — about 75% straight-up accuracy on strong matchups,
with surface weighting (FiveThirtyEight's hard-court blend is 0.71 overall + 0.29
surface Elo) adding the most on the men's tour. Sources:
[FiveThirtyEight](https://fivethirtyeight.com/features/how-were-forecasting-the-2016-us-open/),
[Tennis Abstract — intro to tennis Elo](https://www.tennisabstract.com/blog/2019/12/03/an-introduction-to-tennis-elo/).

## Using it

1. **Open the dashboard.** It loads a sample slate so every part is live at once.
2. **Run your own matches** three ways:
   - **Paste data** — paste one match or a day's array of them (schema is in the tab).
   - **Build a match** — fill a form; leave unknowns blank.
   - **API & data pull** — paste your Sportradar key (stored only in your browser),
     pick a feed, copy the generated command.
3. **Read the pick.** Win-probability dial, a grade (A/B/C/no-play), the tug-of-war
   of Elo points, a written reason for each big factor, data-completeness, and —
   if you supplied odds — implied %, model edge and a ¼-Kelly stake.
4. **Track it.** "Log pick", then mark W/L when it settles; the tracker shows your
   real win rate, units and ROI (kept in your browser).

### The one-click way — run the local app

A published web page **cannot** call Sportradar (browsers block cross-site API
calls, and no key can change that). The local app gets around it: it serves this
same dashboard from your machine and does the Sportradar call for you, so the
**⚡ Load live picks** button works — paste key, pick a date, click, get picks.

1. Install **Node.js** (LTS) once: <https://nodejs.org>
2. Start it:
   - **Mac:** double-click `start-mac.command`
   - **Windows:** double-click `start-windows.bat`
   - **Any OS (terminal):** `node server.mjs`
3. Your browser opens `http://localhost:4173`. Go to **API & data pull**, paste
   your key, pick the date, hit **⚡ Load live picks**.

Your key stays on your machine (the browser talks only to your own local server;
the server talks to Sportradar). Nothing is sent to anyone else.

### CLI alternative (pipe / save a file)

```bash
export SPORTRADAR_API_KEY=your_key_here
node fetch_sportradar.mjs 2026-12-09 > slate.json          # then paste slate.json into "Paste data"
node fetch_sportradar.mjs 2026-12-09 --max 12              # cap how many matches to enrich
node fetch_sportradar.mjs 2026-12-09 --basic              # skeleton only (fewest API calls)
node fetch_sportradar.mjs 2026-12-09 --debug              # dump one raw sample of each feed
```

Both paths do the research for you. From your key they pull, **per player**:

| Field | Source feed |
|------|------|
| rank | `rankings.json` |
| surface win % + matches (career) | `competitors/{id}/profile` → periods by surface |
| last-15 recent form | `competitors/{id}/summaries` → 30 most recent |
| head-to-head | `competitors/{id}/versus/{id2}/summaries` |

It leaves **fitnessPct, injury, weather and serve stats blank** — those aren't in
Sportradar's tennis feed. Add them by hand where they'd swing a match; the
completeness meter shows exactly what was filled.

**Rate limits:** trial keys are ~1 request/second with a monthly quota, and full
enrichment is ~5 calls per match. Start with `--max 12`, and raise it once it works.
If Sportradar's field names differ from what the parser expects (schemas aren't
fully public), run with `--debug` — it prints a raw sample of each feed so the paths
can be corrected. Flags: `--access production`, `--delay <ms>`, `--no-h2h`,
`--no-profile`, `--no-form`, `--no-ranks`.

## Honest limits

- It outputs **probabilities, not certainties.** Favourites lose; players retire.
- **Garbage in, garbage out** — the completeness meter is there for a reason.
- A published web page can't call the Sportradar API directly (browser sandbox),
  which is why the key drives a copy-paste / helper flow rather than a live button.
- Bet only what you can afford to lose, only where it's legal for you, 18+/21+.
- "Sportradar" is a trademark of its owner; this project is independent and not
  affiliated with or endorsed by it.
