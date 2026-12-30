# Audit of the first version

What was wrong with the version that was on `main` in December 2026, and what replaced it. Every fault below was reproduced in a browser or by calculation before it was changed.

## Faults that taught the wrong thing

| Fault | Effect | Now |
| --- | --- | --- |
| 13 of 18 questions needed an exact set of ticked boxes | On the first round's third question, choosing only "research both" was marked wrong and the player was told they were chasing | One best answer per case, with feedback for each wrong option |
| "Stick with stable funds to avoid making a mistake" was marked correct | It is regret aversion, the bias the question was about | Rewritten |
| The first question said two investments had "identical expected values" | They were worth $750 and $700 | Rewritten, arithmetic checked |
| ±20% was the model answer for a 90% range of yearly S&P 500 returns | It holds only 57% of the years 1928 to 2024 | −25% to +45%, which holds 89 of 97 |
| Bonds were said to have lost 5% in 2022 | The US Aggregate index lost 13% | Corrected, with source |
| A question asking for a range offered one option | Nothing to choose | Rewritten |
| Every case contained a bias | Players learn to diagnose bias everywhere | One case per round where the decision is sound |

## Faults that stopped it working

- Clicking the text of a tick-box option did nothing. Only the small box responded.
- A perfect score was 255 points, which still ranked as "Novice". The notes claimed about 725.
- The daily challenge never finished, saved its score under the name "undefined", and left the streak at 0.
- There were two copies of the app (`app-enhanced.js` and its companions) and a debug page. The copies are deleted and remain in the git history.

## A design that worked against the subject

Streaks and "streak freezes" hold people through fear of losing something. That is loss aversion, used on people who came to learn about loss aversion. They are gone. The game elements that remain (points, levels, a trading desk, a before-and-after test) each measure something the course teaches.

## What two independent reviews then changed

After the rewrite, one reviewer checked the cases against the literature and another checked the measurements. The main corrections:

- Three wrong options labelled hindsight bias were outcome bias.
- An answer about fees was relabelled exponential growth bias. Two about short records were relabelled as the law of small numbers.
- In one case on anchoring, the "biased" price was a defensible margin of safety. The number changed.
- The trading desk accused too many people. Its first rule put a label on 40 to 57% of simulated players who had no bias. The new rule does so for under 10% in each direction, and still catches over 60% of players who sell winners three times as readily.
- A perfect score was described as "too modest". Confidence is now compared with a band, and no verdict appears before 20 cases.
- "The biases that caught you" claimed more than a multiple-choice answer can show. It now reads "Patterns in your missed cases", with a caution.

## What a code review then changed

A later review looked at the code instead of the content. The faults that could have misled a teacher:

- Two students with the same name were merged into one, and an old code could replace a newer one. Codes now carry a random number for each playthrough and the time of the last save.
- A student who opened the trading desk before joining a class was compared with a class that traded a different market. Codes now name the market, and the teacher page shows it beside each desk value.
- "7,5" typed where a comma is the decimal mark was read as 75.
- Names could run as formulas in a spreadsheet, and negative scores pasted as text.
