# CLAUDE.md

Guidance for Claude Code when working in this repository.

## What this is

A static web game that trains people to notice behavioral biases in investing. Plain HTML, CSS and JavaScript modules: no build step, no dependencies, no server. GitHub Pages serves the repository root of `main`, so a merge to `main` is a release.

## Layout

- `financial_education_game.json`: all content. `modules[].questions[]`, `extra.questions[]` (the optional round), `rangeTests.A/B`, `concepts`, `levels`
- `engine.js`: pure functions for scoring, the simulated market, the disposition measure and result codes. Keep the DOM out of it
- `certificate.js`: draws certificate images. Who has earned one is decided by `remaining` in `engine.js`
- `app.js`: views, routing by URL hash (`#home`, `#before`, `#round-1` to `#round-5`, `#desk`, `#after`, `#sizing` and `#trader` (optional, open once the main training is done), `#review`, `#report`, `#certificate`, `#teacher`, `#class-<name>`), and saved state (`localStorage` key `bfq2`)
- `docs/THEORY.md`: research basis and known limits. Update it when a mechanic or claim changes

## Checks before committing

```bash
node --test tests/*.test.mjs
python3 -m http.server 8123 & node tests/play.mjs http://localhost:8123/ /tmp
node tests/edge.mjs http://localhost:8123/
```

Raise every `?v=` (a test checks they match) in `index.html`, `app.js` and `certificate.js` when shipped files change.

## Content rules

- One defensible best answer per case (`correctAnswer`), never "select all". If an expert could argue for another option, rewrite the case
- Ask what the player would do or conclude, not what a character is "likely" to do
- Every wrong option carries its own feedback and the bias it illustrates, using the term the literature would use. Use `null` for a plain mistake that no recognised bias explains. Feedback must be true of someone who picked that option
- Each module keeps exactly one `soundDecision` case, where the right answer is that nothing is wrong
- Tone: educational, never judgmental. Describe the reasoning, not the person. These biases are common and natural
- Every research claim names its source, and is checked against it. Do not state contested findings as settled
- Every market figure names its period and source
- Question ids and their order are part of the result-code format. Append new cases to a module's end, and raise the code version (`BFQ2`) if order changes

## Design rules

- Do not add streaks, scarcity or loss-framed nudges: the game teaches people to resist them
- Scores use first attempts only. Certainty marks (+1/0, +2/−2, +3/−6) are a tested scheme: do not tune one number alone
- The optional round never affects the score, the review list, the certificate or older result codes. Add optional material to `extra`, not to `modules`
- The optional round teaches risk habits, not how to pick trades. No signals, chart patterns or advice to trade
- Student data stays in the browser. No analytics or third-party requests

## Interface rules

- Every screen has one main button, and it is the next useful step. Other actions are `quiet` buttons or links
- That step comes from `nextStep()` in `app.js`: use it, don't work it out again on one screen
- The home screen shows where the player is and what comes next. Show the opening result once, then keep it in the report
- Say things once. Put reference material (field guide, opening result, hand-in form outside a class) in a closed `details`
- In a case, the question itself is the last paragraph of `text`, after a blank line, and is shown in bold
- After an answer, show the result first, then the player's answer, the best answer and the lesson. The other options stay folded
- No bars for one player's bias counts: "1 of 1" as a full bar overstates it. Class totals may use bars
- The header stays on one line and nothing scrolls sideways at 320px. Tap targets are at least 44px high
- Check both themes, and that headings go down one level at a time

## Certificates

- They record completion only. Do not add a score cutoff: it would pay players to look answers up and misstate how sure they are
- Never call one a certification, qualification or verified credential
- The LinkedIn link must not carry the player's name

## Data

- Save any datasets as parquet, not CSV
