// Plays the whole game in a real browser. Needs Playwright and a server: python3 -m http.server 8123
// Usage: node tests/play.mjs [url] [folder for screenshots]
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');
const url = process.argv[2] || 'http://localhost:8123/', shots = process.argv[3];
const browser = await chromium.launch({ env: { ...process.env, LC_ALL: 'C.UTF-8' } });   // so Thai file names survive
const problems = [];
async function open(width, height, scheme) {
    const page = await (await browser.newContext({ viewport: { width, height }, colorScheme: scheme })).newPage();
    page.setDefaultTimeout(8000);
    page.on('pageerror', e => problems.push('page error: ' + e.message));
    page.on('console', m => m.type() === 'error' && problems.push('console: ' + m.text()));
    return page;
}
async function look(page, name) {
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    if (wide > 0) problems.push(`${name}: page scrolls sideways by ${wide}px`);
    if (shots) await page.screenshot({ path: `${shots}/${name}.png`, fullPage: true });
}
async function play(page, tag, answerIndex) {
    await page.goto(url + '#class-FIN%20301');
    await page.getByText('fin-301').waitFor(); await look(page, tag + '-1-home');
    await page.locator('.gamble').nth(0).click(); await page.locator('.gamble').nth(1).click();
    await page.getByText('You played safe to win').waitFor(); await look(page, tag + '-2-instinct');
    await page.goto(url + '#trader'); await page.getByText('It opens when you have finished').waitFor(); await page.goto(url + '#home');
    await page.locator('.hero .btn').click();
    // Range test: an incomplete form is refused, then accepted.
    await page.getByRole('button', { name: 'See how you did' }).click(); await page.getByText('10 questions still need').waitFor();
    for (let i = 1; i <= 10; i++) { await page.fill(`#a${i}-lo`, '1'); await page.fill(`#a${i}-hi`, i < 6 ? '2' : '1,000'); }
    await look(page, tag + '-3-ranges');
    await page.getByRole('button', { name: 'See how you did' }).click(); await page.getByText('5 of 10 answers fell inside').waitFor(); await look(page, tag + '-4-ranges-done');
    for (let r = 1; r <= 5; r++) {
        await page.goto(url + '#round-' + r);
        for (let c = 0; c < 6; c++) {
            assert.ok(await page.locator('.sure button').first().isDisabled(), 'certainty needs an answer first');
            await page.locator('.option > span:last-child').nth(answerIndex(r, c)).click();   // click the text, which the old version ignored
            assert.equal(await page.locator('.option[aria-pressed=true]').count(), 1);
            if (r === 1 && c === 0) await look(page, tag + '-5-case');
            await page.locator('.sure button').nth((r + c) % 3).click();
            await page.locator('#result').waitFor();
            assert.ok(await page.evaluate(() => ['#result', '.option'].every(s => { const b = document.querySelector(s).getBoundingClientRect(); return b.top >= 0 && b.bottom <= innerHeight; })), 'the result and your own answer are on screen');
            if (r === 1 && c === 0) await look(page, tag + '-6-feedback');
            if (r === 2 && c === 2) { await page.reload(); continue; }   // progress survives a reload
            await page.getByRole('button', { name: 'Next', exact: true }).click();
        }
        await page.getByText('What to remember').waitFor(); if (r === 1) await look(page, tag + '-7-round');
    }
    await page.goto(url + '#desk'); await page.getByRole('button', { name: 'Open the market' }).click();
    for (let t = 0; t < 16; t++) {
        if (t === 2) { await page.click('#buy-0'); await page.click('#undo'); await page.click('#buy-0'); }
        if (t > 2 && t < 12) { const b = page.locator(`#half-${t % 6}`); if (await b.isEnabled()) await b.click(); }
        if (t === 8) await look(page, tag + '-8-desk');
        await page.click('#advance');
    }
    await page.getByText('What each share really was').waitFor(); await look(page, tag + '-9-desk-done');
    await page.goto(url + '#after');
    for (let i = 1; i <= 10; i++) { await page.fill(`#b${i}-lo`, '0'); await page.fill(`#b${i}-hi`, '900'); }
    await page.getByRole('button', { name: 'See how you did' }).click(); await page.getByText('10 of 10 answers').waitFor();
    await page.goto(url + '#report'); await page.fill('#name', '<b>Ann</b> สมชาย'); await look(page, tag + '-10-report');
    await page.goto(url + '#certificate'); await page.getByText('1 step to go').waitFor();
    await page.goto(url + '#review');
    const tries = {};
    while (await page.locator('.option').count()) {   // try each option in turn until every case is cleared
        const text = await page.locator('.case').first().textContent(); tries[text] = (tries[text] ?? -1) + 1; assert.ok(tries[text] < 4);
        await page.locator('.option').nth(tries[text]).click(); await page.click('#check'); await page.getByRole('button', { name: 'Next', exact: true }).click();
    }
    await page.getByText('No missed cases left').waitFor();
    await page.getByRole('link', { name: 'Get your certificate' }).click();
    await page.fill('#cert-name', 'Ann Example สมชาย'); await page.locator('.cert img[alt*="Example"]').waitFor(); await look(page, tag + '-11-certificate');
    const saved = await Promise.all([page.waitForEvent('download'), page.click('#cert-save')]); assert.equal(saved[0].suggestedFilename(), 'Ann-Example-สมชาย-behavioral-finance.png');
    if (shots) await saved[0].saveAs(`${shots}/${tag}-post.png`);
    await page.click('#shape-banner'); await page.locator('.cert img[width="1584"]').waitFor();
    const banner = await Promise.all([page.waitForEvent('download'), page.click('#cert-save')]); if (shots) await banner[0].saveAs(`${shots}/${tag}-banner.png`);
    const link = await page.getByRole('link', { name: "LinkedIn's certification form" }).getAttribute('href'); assert.match(link, /issueYear=20\d\d&issueMonth=\d+/); assert.ok(!link.includes('Ann'));
    // The optional round: open now, and it leaves the score and certificate alone.
    await page.goto(url + '#report'); const before = await page.locator('h1 + p').textContent();
    await page.goto(url + '#home'); await look(page, tag + '-12-home-extra'); await page.getByRole('link', { name: 'The sizing game' }).click(); await page.getByRole('button', { name: 'Start' }).click();
    assert.ok(await page.locator('#flip').isDisabled(), 'a flip needs a stake');
    for (let n = 0; n < 40; n++) { if (n % 4 === 0) await page.click('#stake-' + [10, 20, 40][(n / 4) % 3]); await page.locator('#flip').press('Enter'); if (n === 8) await look(page, tag + '-13-sizing'); if (await page.getByText('Same coin, different sizes').count()) break; }
    await page.getByText('Same coin, different sizes').waitFor(); await look(page, tag + '-14-sizing-done');
    await page.getByRole('link', { name: 'Next: Thinking like a trader' }).click();
    for (let c = 0; c < 6; c++) { await page.locator('.option').nth(answerIndex(0, c)).click(); await page.locator('.sure button').nth(c % 3).click(); await page.locator('#result').waitFor(); await page.getByRole('button', { name: 'Next', exact: true }).click(); }
    await page.getByText("doesn't change your score").waitFor(); await look(page, tag + '-15-trader-done'); await page.getByRole('link', { name: 'Next: your certificate' }).click(); await page.locator('#cert-name').waitFor();
    await page.goto(url + '#report'); assert.equal(await page.locator('h1 + p').textContent(), before); await page.getByText('You finished the sizing game').waitFor(); await look(page, tag + '-16-report-extra');
    await page.fill('#name', '<b>Ann</b> สมชาย');
    return page.locator('#code').textContent();
}
const [a, b] = await Promise.all([
    open(1200, 850, 'light').then(p => play(p, 'desktop', (r, c) => (r + c) % 4)),
    open(390, 844, 'dark').then(p => play(p, 'phone', () => 1))
]);
const t = await open(1200, 850, 'light');
await t.goto(url + '#teacher'); await t.fill('#new-class', 'FIN 301 (Spring)'); assert.match(await t.locator('#class-link').textContent(), /#class-fin-301-spring$/);
await t.fill('#roster', `Dear teacher, ${a} thanks\n${b}\nBFQ2.broken.0000000`);
await t.getByText('1 code could not be read').waitFor();
assert.equal(await t.locator('tbody tr').count(), 2, 'one name, two playthroughs'); await t.getByText('More than one playthrough').waitFor(); assert.equal(await t.locator('tbody b').count(), 0, 'names are text, not markup');
await t.getByText('Same coin, different sizes: fin-301').waitFor(); await look(t, 'teacher-extra');
await t.fill('#issuer', 'Prof. Sample'); await t.fill('#issue-name', 'Ann'); await t.locator('.cert img').waitFor();
const all = await Promise.all([t.waitForEvent('download'), t.click('#issue-all')]); assert.equal(all[0].suggestedFilename(), '01-Ann-behavioral-finance.png'); if (shots) await all[0].saveAs(`${shots}/issued.png`);
await t.getByRole('button', { name: 'Show a sample class' }).click(); assert.equal(await t.locator('tbody tr').count(), 12); await t.locator('.cert img').waitFor(); await look(t, 'teacher');
await browser.close();
assert.deepEqual(problems, []);
console.log('Played through on desktop and phone with no problems.');
