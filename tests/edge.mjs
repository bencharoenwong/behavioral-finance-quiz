// Browser checks for faults found in review. Usage: node tests/edge.mjs [url]
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as E from '../engine.js';
const { chromium } = createRequire(import.meta.url)('playwright');
const url = process.argv[2] || 'http://localhost:8123/';
const quiz = JSON.parse(await readFile(new URL('../financial_education_game.json', import.meta.url)));
const questions = quiz.modules.flatMap(m => m.questions);
const browser = await chromium.launch({ env: { ...process.env, LC_ALL: 'C.UTF-8' } });
const code = (name, id, more = {}) => E.encodeResult(questions, { name, className: 'x', answers: Object.fromEntries(questions.map((q, i) => [q.id, { option: i < 15 ? 'b' : q.correctAnswer, certainty: 3 }])), cleared: Object.fromEntries(questions.map(q => [q.id, true])), before: 5, after: 8, desk: { value: 9000, count: { gainsSold: 5, gainsKept: 5, lossesSold: 1, lossesKept: 9, sales: 6 }, market: 'fin' }, id, savedAt: 1, ...more });
const checks = {
    async 'the skip link moves focus and the case still works'(page) {
        await page.goto(url + '#round-1'); await page.locator('.option').first().waitFor();
        await page.locator('.skip').focus(); await page.keyboard.press('Enter');
        assert.match(page.url(), /#round-1$/); assert.equal(await page.evaluate(() => document.activeElement.id), 'main');
        await page.locator('.option').first().click(); await page.locator('.sure button').first().click(); await page.locator('#result').waitFor();
        await page.goto(url + '#main'); await page.reload(); await page.locator('.path').waitFor();
    },
    async 'two tabs keep both sets of answers'(page) {
        const other = await page.context().newPage();
        const answer = async (p, n) => { for (let i = 0; i < n; i++) { await p.locator('.option').first().click(); await p.locator('.sure button').first().click(); await p.getByRole('button', { name: 'Next', exact: true }).click(); await p.locator('.sure').waitFor(); } };
        await page.goto(url + '#round-1'); await page.locator('.sure').waitFor(); await other.goto(url + '#round-1'); await other.locator('.sure').waitFor();
        await answer(other, 3); await page.getByText('case 4 of 6').waitFor(); await answer(page, 1);
        assert.equal(await page.evaluate(() => Object.keys(JSON.parse(localStorage.bfq2).answers).length), 4);
    },
    async 'a double click answers only the choice the player saw'(page) {
        await page.goto(url); await page.locator('.gamble').first().dblclick(); await page.getByText('Now you have to take one').waitFor();
        await page.goto(url + '#desk'); await page.getByRole('button', { name: 'Open the market' }).click(); await page.locator('#advance').dblclick(); await page.getByText('1 of 16').waitFor();
    },
    async 'a double tap on an answer never sets how sure you are'(page) {
        await page.emulateMedia({ reducedMotion: 'reduce' }); await page.setViewportSize({ width: 360, height: 560 });
        await page.goto(url + '#round-1'); const last = page.locator('.option').last(); await last.waitFor();
        await last.evaluate(el => scrollTo(0, el.getBoundingClientRect().bottom + scrollY - innerHeight));
        const box = await last.boundingBox(), before = await page.evaluate(() => scrollY);
        await page.mouse.dblclick(box.x + box.width / 2, box.y + box.height - 40);   // where a certainty button ends up
        assert.ok(await page.evaluate(() => scrollY) > before, 'the page scrolled under the pointer');
        assert.equal(await page.locator('#result').count(), 0); await page.locator('.sure button').first().click(); await page.locator('#result').waitFor();
    },
    async 'starting over is a new playthrough, so it never hides the first'(page) {
        await page.goto(url + '#report'); await page.goto(url + '#round-1'); await page.locator('.option').first().click(); await page.locator('.sure button').first().click(); await page.locator('#result').waitFor();
        const id = () => page.evaluate(() => JSON.parse(localStorage.bfq2).id), first = await id();
        await page.goto(url + '#report'); await page.getByRole('button', { name: 'Start over' }).click(); await page.getByRole('button', { name: 'Clear everything' }).click();
        await page.waitForFunction(() => !Object.keys(JSON.parse(localStorage.bfq2).answers).length); assert.notEqual(await id(), first);
    },
    async 'a class name in Thai makes a working link'(page) {
        await page.goto(url + '#teacher'); await page.fill('#new-class', 'การเงิน 301');
        const link = await page.locator('#class-link').textContent(); assert.match(link, /#class-[\w%-]+$/);
        await page.goto('about:blank'); await page.goto(link); await page.locator('.note b', { hasText: 'การเงิน-301' }).waitFor();
    },
    async 'a desk opened before joining a class is marked as another market'(page) {
        await page.goto(url + '#desk'); await page.getByRole('button', { name: 'Open the market' }).click();
        for (let t = 0; t < 16; t++) await page.locator('#advance').click();
        await page.goto(url + '#class-fin'); await page.getByText('on a different market').waitFor();
        await page.goto(url + '#home'); await page.evaluate(() => { const s = JSON.parse(localStorage.bfq2); s.desk = null; localStorage.bfq2 = JSON.stringify(s); }); await page.reload(); await page.getByText('on a different market').waitFor();
        await page.evaluate(() => { const s = JSON.parse(localStorage.bfq2); delete s.deskResult.seed; localStorage.setItem('old', JSON.stringify(s)); });   // as saved by the first release: say nothing either way
        const now = await page.evaluate(() => { const s = localStorage.bfq2; localStorage.bfq2 = localStorage.old; return s; }); await page.reload(); await page.locator('.note', { hasText: 'fin' }).waitFor(); assert.doesNotMatch(await page.locator('.note', { hasText: 'fin' }).textContent(), /market/);
        await page.evaluate(s => { localStorage.bfq2 = s; }, now); await page.reload(); await page.goto(url + '#report');
        const result = E.decodeResults(questions, await page.locator('#code').textContent()).students[0];
        assert.notEqual(result.desk.market, 'fin'); assert.ok(result.desk.market); assert.equal(E.disposition(result.desk.count).verdict, 'never sold');
    },
    async 'the teacher page keeps corrected names, separates twins and copies safe cells'(page) {
        await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
        await page.goto(url + '#teacher'); 
        await page.fill('#roster', code('ann lee', 'a')); await page.fill('#issuer', 'Prof. Sample'); await page.fill('#issue-name', 'Ann Lee');
        await page.fill('#roster', [code('+HYPERLINK("http://example.com","x")', 'c'), code('ann lee', 'a'), code('Ann Lee', 'b', { desk: { value: 9500, count: { gainsSold: 1, gainsKept: 5, lossesSold: 1, lossesKept: 9, sales: 2 }, market: 'own' } }), code('"=1+1"', 'd')].join('\n'));
        assert.equal(await page.inputValue('#issue-name'), 'Ann Lee'); await page.getByText('More than one playthrough').waitFor(); assert.equal(await page.locator('tbody tr').count(), 4);
        await page.locator('.cert img[alt="Certificate for Ann Lee"]').waitFor();
        await page.getByRole('button', { name: 'Copy table' }).click(); await page.getByText('Copied').waitFor();
        const cells = (await page.evaluate(() => navigator.clipboard.readText())).split('\n').slice(1).map(r => r.split('\t'));
        for (const [name, ...rest] of cells) { assert.doesNotMatch(name, /^[=+\-@]|"/); assert.match(rest.at(-2), /^\d{4}-\d\d-\d\d \d\d:\d\d$/); for (const c of rest.slice(0, -2)) assert.match(c, /^-?[\d.]+%?$|^–$/, c); }
        assert.ok(cells.some(r => +r[3] < 0), 'negative points are numbers'); assert.deepEqual(cells.map(r => r.at(-1)).sort(), ['fin', 'fin', 'fin', 'own']);
    },
    async 'staking everything ends the sizing game, and the first result is kept'(page) {
        await page.goto(url); await page.evaluate(({ ids }) => { const s = JSON.parse(localStorage.bfq2); Object.assign(s, { submitted: { A: true, B: true }, className: 'fin', deskResult: { seed: 'fin', value: 1, count: {} }, answers: Object.fromEntries(ids.map(([id, a]) => [id, { option: a, certainty: 1 }])) }); localStorage.bfq2 = JSON.stringify(s); }, { ids: questions.map(q => [q.id, q.correctAnswer]) });
        await page.goto('about:blank'); await page.goto(url + '#sizing'); await page.getByRole('button', { name: 'Start' }).click();
        await page.click('#stake-5'); await page.locator('#flip').dblclick(); await page.getByText('2 of 40').waitFor(); await page.waitForTimeout(600);
        const at = await page.locator('#flip').boundingBox(); await page.mouse.move(at.x + 20, at.y + 20);
        for (const n of [1, 2, 3, 4]) { await page.mouse.down({ clickCount: n }); await page.mouse.up({ clickCount: n }); await page.waitForTimeout(280); }
        await page.getByText('6 of 40').waitFor();
        const all = async () => { await page.click('#stake-100'); while (await page.locator('#flip').count()) await page.locator('#flip').press('Enter'); await page.getByText('You went bust').waitFor(); };
        await all(); const first = await page.evaluate(() => JSON.parse(localStorage.bfq2).sizingResult); assert.equal(first.value, 0); assert.equal(first.flips, 'fin');
        await page.getByRole('button', { name: 'Play another coin' }).click(); assert.ok(await page.locator('#flip').isDisabled()); await all();
        assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.bfq2).sizingResult), first);
    },
    async 'browsers without light-dark() still get readable colours'(page) {
        await page.route('**/styles.css*', async r => { const res = await r.fetch(); await r.fulfill({ response: res, body: (await res.text()).replaceAll('light-dark(', 'no-such-thing(') }); });
        await page.goto(url); await page.locator('.hero').waitFor();
        assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('.hero')).backgroundColor), 'rgb(51, 62, 77)');
    }
};
const results = await Promise.all(Object.entries(checks).map(async ([name, run]) => {
    const page = await (await browser.newContext()).newPage(); page.setDefaultTimeout(6000);
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    try { await run(page); assert.deepEqual(errors, []); return [name]; } catch (e) { return [name, e.message]; }
}));
await browser.close();
for (const [name, error] of results) console.log(error ? `FAILED ${name}\n  ${error}` : `ok ${name}`);
process.exitCode = results.some(r => r[1]) ? 1 : 0;
