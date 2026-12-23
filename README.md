# Days of the Weeks

A daily puzzle app for the Weeks family: six pub-quiz trivia cards, a sudoku and five cryptic clues every day, plus **Across the Pond**, a turn-by-turn trivia board game you play by sending links on WhatsApp.

It's a static site with no build step and no server, hosted on GitHub Pages.

## How the week works

Puzzles get harder from Monday (Breezy) to Saturday (Scorcher). Sunday is a mix.

- **Trivia:** card style. Read the question, say your answer, flip, then mark yourself honestly.
- **Sudoku:** generated in the browser from the date, so everyone gets the same grid. From Wednesday on, every grid needs more than the basic "only one place it can go" techniques.
- **Cryptic:** five standalone clues with hints (definition, then first letter, then the answer) and an explanation of each.
- **Element of the Day:** guess the element in six tries, with clues on atomic number, group, period, type and state. Chosen from the date (easier elements early in the week).
- **Four by Four:** sixteen words into four hidden groups, four mistakes allowed. Written daily in `content/daily` (`four`).
- **Pin the Year:** five events to put in date order. Written daily (`years`).
- **Where in the World:** name the country from its outline (`content/world.json`, built from the public-domain johan/world.geo.json), with distance and direction after each wrong guess. Chosen from the date (bigger countries early in the week).
- **Reckoner:** a crossword where every answer is a number: facts, sums and sudoku-style logic, with three colour checks. One a day from `content/reckoner.json`, made by `tools/reckoner/make.py`.
- **Tall Tales:** twelve regulars, each honest or a fibber. Each makes a claim about the world, and once called, says something about the others. One a day from `content/tales.json`, put together by `tools/tales/make.py`.
- **Head to head:** "Send today's scores" makes a link. When the other person opens it, both scores show side by side.

## Content

| File | What's in it |
| --- | --- |
| `content/daily/YYYY-MM.json` | Each day's trivia (one per category) and cryptic clues |
| `content/daily/index.json` | List of the month files |
| `content/reckoner.json` | One Reckoner puzzle per date. Don't edit by hand: see below |
| `content/tales.json` | One Tall Tales puzzle per date. Don't edit by hand: see below |
| `content/game-pool.json` | Questions for Across the Pond, plus the reserve for any day that hasn't been written yet |
| `content/family.enc.json` | The D-Man Round, encrypted (AES-GCM with a PBKDF2 key from the family password), so this public repo doesn't expose family details |

If a day is missing, the app falls back to the reserve pile, so it never goes blank.

## Topping up Reckoner

Every Reckoner puzzle has exactly one answer and can be solved by logic with any two of its facts unknown. The puzzles are
searched for and proved by a script, so don't write or edit them by hand.

- `python3 tools/reckoner/make.py --until YYYY-MM-DD` adds a puzzle for every missing day up to that date (needs numpy and gcc; allow about 10 minutes for a month). It never changes existing days.
- `python3 tools/reckoner/make.py --check` proves every puzzle in the file again.
- `tools/reckoner/facts.txt` is the bank of facts. Add new ones there; the rules are at the top of the file.

## Topping up Tall Tales

Write only the claims. The script seats them in a proved plan, so logic always settles everyone once a few people are known.

1. Write a file like `{"2027-01-04": [{"true": true, "c": "the claim", "s": "one line on the real story"}, ...12 claims]}`.
   Each day needs exactly 12 claims: 5 false on Monday, Tuesday, Wednesday and Sunday, 6 false on Thursday, Friday and Saturday.
   Claims are at most 100 characters, stories at most 130.
2. `python3 tools/tales/make.py claims.json` checks and adds them. It never changes existing days.
3. `python3 tools/tales/make.py --check` proves every puzzle in the file again.

The logic gets harder through the week by itself; the claims should too. `tools/tales/layouts.c` made the bank of plans in `layouts.json`.

## Hosting

Settings → Pages → Build and deployment → Deploy from a branch → `main` / `(root)`.

## Testing

Tap the "Days of the Weeks" title five times to turn on testing tools. Settings then lets you pretend it's another day.

## The family relay (Across the Pond turns, scores, notifications)

`worker/` is a small Cloudflare Worker with one Durable Object that stores game turns, daily scores and
notification subscriptions, and sends "your turn" Web Push notifications (no npm packages; see
`worker/src/webpush.js`). The "Build and publish" workflow deploys it whenever the repo has the
`CLOUDFLARE_API_TOKEN` secret (the account ID is in `worker/wrangler.toml`). The app uses it once `RELAY` in
`js/relay.js` is set to the Worker's address; with it empty, the app falls back to sharing links on WhatsApp.
