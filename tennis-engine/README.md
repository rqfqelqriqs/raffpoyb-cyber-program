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
| `app.js`     | The interface — the split-arc dial, the tug-of-war, the builder, tracker and API-command generator. |
| `fetch_sportradar.mjs` | Node helper: pull a day's matches with your Sportradar key, printed ready to paste. |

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

### Live data with your key

```bash
export SPORTRADAR_API_KEY=your_key_here
node fetch_sportradar.mjs 2026-12-07 > slate.json
```

Then paste `slate.json`'s contents into the dashboard's **Paste data** tab. The
helper fills names, ranks, surface, tournament, tier and round; the deeper research
fields (surface win %, last-15, H2H, fatigue, injuries) come from Sportradar's
per-competitor profile/H2H feeds or your own knowledge — the completeness meter
shows what's still missing.

## Honest limits

- It outputs **probabilities, not certainties.** Favourites lose; players retire.
- **Garbage in, garbage out** — the completeness meter is there for a reason.
- A published web page can't call the Sportradar API directly (browser sandbox),
  which is why the key drives a copy-paste / helper flow rather than a live button.
- Bet only what you can afford to lose, only where it's legal for you, 18+/21+.
- "Sportradar" is a trademark of its owner; this project is independent and not
  affiliated with or endorsed by it.
