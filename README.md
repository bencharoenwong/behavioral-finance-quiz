# Behavioral Finance Quiz

A free training game about the biases that cost investors money. It takes about 50 minutes, needs no account, and works on phones.

**Play:** https://bencharoenwong.github.io/behavioral-finance-quiz/

| Part | What players do | What it shows them |
| --- | --- | --- |
| Opening choices | Two gambles from Kahneman and Tversky (1979) | How their attitude to risk shifts between gains and losses |
| Range test | Ten market facts, each as a range they are 90% sure of | How narrow "90% sure" really is |
| Five rounds | Thirty short cases, each answered with a level of certainty | Which wrong reasons tempt them, and whether they are right as often as they are sure |
| Trading desk | Sixteen quarters in a simulated market with known rules | Whether they sell winners more readily than losers |
| Range test again | Ten new facts | Whether their ranges have widened |
| Extra: thinking like a trader | Optional, once the rest is done. A bet-sizing game with a coin that favours them, and six cases on edge, size and exits | How a good bet goes wrong when it is too big. It never changes the score or the certificate |

## Use it with a class

1. Open **Teachers** in the menu, type a class name and copy the link. Everyone who uses the link trades the same market.
2. Students play, then copy a code from **Report** and send it to you by whatever means you already use.
3. Paste all the codes into **Teachers**. You get class results, the cases worth discussing and a table you can copy into a spreadsheet.

4. Issue certificates to students who have finished, one at a time or all at once.

The Teachers page includes a 75-minute session plan. Nothing is uploaded: progress stays in each student's browser and codes are read in yours. Codes detect damage but not cheating, so don't use them for exam marks.

## Certificates

Anyone who finishes every part, and gets each missed case right on a later try, can make an image with their name on it, sized for a LinkedIn post or profile banner. Teachers can issue one under their own name from the codes they accept.

Both record completion, not a score or a qualification. They are images, so nobody can verify one online: teachers should keep a list of who received one. Use a school's name only with its agreement.

## Run it locally

```bash
python3 -m http.server 8000    # then open http://localhost:8000
```

There is no build step and nothing to install.

## Files

| File | Purpose |
| --- | --- |
| `financial_education_game.json` | All cases, range questions, bias definitions and levels |
| `engine.js` | Scoring, market simulation and result codes, with no page code |
| `certificate.js` | Draws the certificate images and builds the LinkedIn link |
| `app.js`, `index.html`, `styles.css` | The interface |
| `tests/` | `engine.test.mjs` checks the rules and the content; `play.mjs` plays the whole game in a browser; `edge.mjs` repeats faults found in review, such as two open tabs |
| `docs/THEORY.md` | The research behind each part, and its limits |
| `docs/AUDIT.md` | What was wrong with the first version and what changed |
| `docs/archive/` | Earlier planning notes |

```bash
node --test tests/*.test.mjs                 # about a second
node tests/play.mjs http://localhost:8000/   # needs Playwright
node tests/edge.mjs http://localhost:8000/
```

## Change the content

Edit `financial_education_game.json`. Each case has four options: one best answer and three wrong ones, each with its own feedback and, where one applies, the bias behind it. The tests check that structure, and that answer length and position give nothing away. When you change `app.js`, `engine.js`, `certificate.js`, `styles.css` or the JSON, raise the `?v=` number in `index.html`, `app.js` and `certificate.js` so that browsers fetch the new files.

## Licence

Educational use: feel free to adapt it for your teaching. The Instrument Sans font is under the SIL Open Font License (`fonts/OFL.txt`).
