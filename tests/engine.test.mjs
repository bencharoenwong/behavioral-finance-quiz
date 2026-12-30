import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as E from '../engine.js';
const quiz = JSON.parse(readFileSync(new URL('../financial_education_game.json', import.meta.url)));
const questions = quiz.modules.flatMap(m => m.questions), extras = quiz.extra.questions, every = [...questions, ...extras];

test('every case has one best answer, and every option has feedback and a valid bias tag or none', () => {
    assert.equal(new Set(every.map(q => q.id)).size, every.length);
    for (const q of every) {
        assert.equal(q.options.length, 4, q.id);
        assert.equal(typeof q.correctAnswer, 'string', q.id);
        assert.ok(q.takeaway && q.source && q.concepts.every(c => quiz.concepts[c]), q.id);
        for (const o of q.options) {
            assert.ok(o.text && o.feedback, q.id + o.id);
            if (o.id === q.correctAnswer) assert.equal(o.bias, null); else assert.ok(o.bias === null || quiz.concepts[o.bias], q.id + o.id);   // null: a plain mistake, not a known bias
        }
    }
});
test('each module includes a sound decision, so "it is always a bias" does not work', () => {
    for (const m of [...quiz.modules, quiz.extra]) assert.equal(m.questions.filter(q => q.soundDecision).length, 1, m.title);
});
test('neither length nor position gives the answer away', () => {
    const n = every.length, share = f => every.filter(f).length / n;
    const rank = (q, pick) => pick(...q.options.map(o => o.text.length)) === q.options.find(o => o.id === q.correctAnswer).text.length;
    assert.ok(share(q => rank(q, Math.max)) <= 0.36);
    assert.ok(share(q => rank(q, Math.min)) <= 0.36);
    for (let i = 0; i < 4; i++) {
        const s = share(q => E.optionOrder(q)[i].id === q.correctAnswer);
        assert.ok(s >= 0.1 && s <= 0.4, `position ${i}: ${s}`);
    }
});
test('honesty is the best policy: the best certainty level switches at 67% and 80%', () => {
    const best = p => [1, 2, 3].sort((a, b) => (p * E.mark(true, b) + (1 - p) * E.mark(false, b)) - (p * E.mark(true, a) + (1 - p) * E.mark(false, a)))[0];
    assert.deepEqual([0.3, 0.6, 0.66, 0.68, 0.75, 0.79, 0.81, 0.95].map(best), [1, 1, 1, 2, 2, 2, 3, 3]);
});
test('a perfect player reaches the top level and an empty one starts at the bottom', () => {
    const all = Object.fromEntries(questions.map(q => [q.id, { option: q.correctAnswer, certainty: 3 }]));
    const s = E.summarise(questions, all);
    assert.equal(s.points, 90);
    assert.equal(E.level(quiz.levels, s.points, s.done).name, 'Investment Master');
    assert.equal(E.level(quiz.levels, 0, 0).name, 'Novice Investor');
    assert.equal(E.level(quiz.levels, -20, 5).name, 'Novice Investor');
});
test('overconfidence and traps are counted', () => {
    const q = questions[0], wrong = q.options.find(o => o.id !== q.correctAnswer);
    const s = E.summarise(questions, { [q.id]: { option: wrong.id, certainty: 3 } });
    assert.equal(s.points, -6); assert.equal(s.gap, 0.8); assert.equal(s.calibration, 'too few'); assert.deepEqual(s.traps, [{ id: wrong.bias, n: 1, chances: 1 }]);
    // Biases that were offered but not chosen still count as chances, so class rates are not inflated.
    const tagged = new Set(q.options.map(o => o.bias).filter(Boolean)).size;
    assert.equal(Object.keys(s.offered).length, tagged);
});
test('confidence verdicts need enough cases and allow for luck', () => {
    const answer = (n, right, certainty) => Object.fromEntries(questions.slice(0, n).map((q, i) => [q.id, { option: i < right ? q.correctAnswer : q.options.find(o => o.id !== q.correctAnswer).id, certainty }]));
    const verdict = (...a) => E.summarise(questions, answer(...a)).calibration;
    assert.equal(verdict(30, 30, 3), 'in line');      // a perfect score is not "too modest"
    assert.equal(verdict(30, 15, 3), 'too sure');
    assert.equal(verdict(30, 29, 1), 'less sure');
    assert.equal(verdict(30, 23, 3), 'in line');      // 77% when claiming 80% or more: could be luck
    assert.equal(verdict(6, 0, 3), 'too few');
});
test('the trading desk rarely accuses unbiased players, and catches biased ones far more often than it clears them', () => {
    const rate = (pGain, pLoss) => {
        const random = E.rng(5), tally = {}, runs = 1500;
        for (let i = 0; i < runs; i++) {
            const m = E.makeMarket('d' + i), trades = [];
            for (let t = 1; t < 16; t++) { const r = E.replay(m, trades, t); r.shares.forEach((h, s) => { if (h > 1e-9 && random() < (m.prices[s][t] > r.cost[s] ? pGain : pLoss)) trades.push({ t, s, side: 'sell', shares: h / 2 }); }); }
            const v = E.disposition(E.replay(m, trades, 16).count).verdict; tally[v] = (tally[v] || 0) + 1 / runs;
        }
        return tally;
    };
    const fair = rate(0.15, 0.15), biased = rate(0.3, 0.1);
    assert.ok((fair.winners || 0) < 0.1 && (fair.losers || 0) < 0.1, JSON.stringify(fair));
    assert.ok(biased.winners > 0.6 && (biased.losers || 0) < 0.01, JSON.stringify(biased));
});
test('range items are answerable and scoring is inclusive', () => {
    for (const set of Object.values(quiz.rangeTests)) assert.equal(set.length, 10);
    assert.ok(E.rangeHit({ answer: 25 }, [25, 30])); assert.ok(!E.rangeHit({ answer: 25 }, [26, 30]));
    assert.equal(E.rangeScore(quiz.rangeTests.A, {}), null);
});
test('calculated answers in the content are right', () => {
    const get = id => Object.values(quiz.rangeTests).flat().find(r => r.id === id).answer;
    assert.equal(Math.round((1 - (1.06 / 1.07) ** 40) * 100), get('a8'));
    assert.equal(Math.round(1.07 ** 40 * 100) / 10, get('b7'));
    assert.equal(Math.round((1 / 0.22 - 1) * 100), get('b10'));
    assert.equal(Math.round((1 - (1.059 / 1.069) ** 40) * 100), 31);
    assert.equal((1.15 * 1.08 * 1.18).toFixed(3), '1.466'); assert.equal((1.12 * 1.22 * 1.09).toFixed(3), '1.489');
});
test('the same class gets the same market; another class does not', () => {
    assert.deepEqual(E.makeMarket('fin301'), E.makeMarket('fin301'));
    assert.notDeepEqual(E.makeMarket('fin301').prices, E.makeMarket('fin302').prices);
    assert.equal(E.makeMarket('x').prices[0].length, E.MARKET.quarters + 1);
});
test('hidden chances show up in the simulated prices', () => {
    const ups = {}, n = {};
    for (let i = 0; i < 1500; i++) { const m = E.makeMarket('t' + i); m.chances.forEach((p, s) => m.prices[s].slice(1).forEach((x, t) => { n[p] = (n[p] || 0) + 1; if (x > m.prices[s][t]) ups[p] = (ups[p] || 0) + 1; })); }
    for (const p in n) assert.ok(Math.abs(ups[p] / n[p] - p) < 0.01, p);
});
test('in this market, following the evidence beats doing nothing on average', () => {
    const y = E.typicalYardsticks(); assert.ok(y.follow > y.hold * 1.05, JSON.stringify(y));
    for (const k of ['hold', 'follow']) assert.ok(Math.abs(y[k] - E.TYPICAL[k]) < 0.01, `update TYPICAL.${k} to ${y[k]}`);
});
test('trades conserve money and average cost is right', () => {
    const m = E.makeMarket('a'), p = m.prices[0][3];
    const before = E.replay(m, [], 3), after = E.replay(m, [{ t: 3, s: 0, side: 'buy', shares: 10 }], 3);
    assert.ok(Math.abs(before.value - after.value) < 1e-6);
    assert.ok(Math.abs(after.cost[0] - (100 + p) / 2) < 1e-9);
    assert.ok(Math.abs(after.cash - (4000 - 10 * p)) < 1e-9);
});
test('the disposition measure follows Odean, and never judges on thin evidence', () => {
    const m = { prices: [[100, 110, 120], [100, 110, 90], [100, 90, 80], [100, 90, 100]] };
    const c = E.replay(m, [{ t: 1, s: 0, side: 'sell', shares: 5 }], 1).count;
    assert.deepEqual(c, { gainsSold: 1, gainsKept: 1, lossesSold: 0, lossesKept: 2, sales: 1 });
    // No sale on a date means nothing is counted for that date.
    assert.deepEqual(E.replay(m, [{ t: 1, s: 0, side: 'sell', shares: 5 }], 2).count, c);
    assert.equal(E.disposition(c).enough, false);
    assert.equal(E.disposition({ gainsSold: 0, gainsKept: 0, lossesSold: 0, lossesKept: 0 }).verdict, 'never sold');
    const one = E.replay({ prices: [[100, 110]] }, [{ t: 1, s: 0, side: 'sell', shares: 5 }], 1).count;
    assert.equal(one.gainsSold, 0, 'a single holding offers no choice of what to sell');
    const d = E.disposition({ gainsSold: 6, gainsKept: 4, lossesSold: 2, lossesKept: 8 });
    assert.ok(Math.abs(d.gap - 0.4) < 1e-9);
});
const sample = (name, option) => ({ name, className: 'fin301', cleared: {}, before: 4, after: 8, answers: { [questions[0].id]: { option, certainty: 2 } }, desk: { value: 10500, count: { gainsSold: 3, gainsKept: 4, lossesSold: 1, lossesKept: 6, sales: 4 }, market: 'fin301' }, id: 'abc', savedAt: 100, sizing: null });
test('result codes survive a round trip, line wrapping, surrounding text and non-Latin names', () => {
    const code = E.encodeResult(questions, sample('สมชาย Ng', 'a'));
    const wrapped = 'Hi, my code is ' + code.replace(/(.{40})/g, '$1\r\n> ') + '\nThanks!';
    for (const text of [code, wrapped]) { const { students, bad } = E.decodeResults(questions, text); assert.equal(bad.length, 0); assert.deepEqual(students[0], { ...sample('สมชาย Ng', 'a'), key: 'abc สมชาย ng' }); }
});
test('a certificate needs every part done and every miss corrected, whatever the score', () => {
    const wrong = q => q.options.find(o => o.id !== q.correctAnswer).id;
    const r = { name: 'Ann', className: '', answers: Object.fromEntries(questions.map(q => [q.id, { option: wrong(q), certainty: 3 }])), cleared: {}, before: 0, after: 0, desk: { value: 1, count: { gainsSold: 0, gainsKept: 0, lossesSold: 0, lossesKept: 0 } } };
    assert.equal(E.remaining(questions, r).missed, questions.length);
    r.cleared = Object.fromEntries(questions.map(q => [q.id, true]));
    assert.ok(E.remaining(questions, r).done, 'a poor score still earns it once the misses are corrected');
    const back = E.decodeResults(questions, E.encodeResult(questions, r)).students[0];
    assert.ok(E.remaining(questions, back).done, 'the code carries it to the teacher');
    for (const k of ['before', 'after', 'desk']) assert.ok(!E.remaining(questions, { ...r, [k]: null }).done, k);
    const { [questions[3].id]: _, ...most } = r.answers; assert.equal(E.remaining(questions, { ...r, answers: most }).open, 1);
});
test('damaged codes are reported, and handing in twice counts once', () => {
    const one = E.encodeResult(questions, sample('Ann', 'a')), two = E.encodeResult(questions, sample('ann ', 'b'));
    const r = E.decodeResults(questions, [one, two, one.replace('BFQ2.W', 'BFQ2.X'), 'BFQ2.nonsense'].join('\n'));
    assert.equal(r.students.length, 1); assert.equal(r.students[0].answers[questions[0].id].option, 'b'); assert.equal(r.bad.length, 2);
});
test('the latest save wins in any order, and students who share a name are kept apart', () => {
    const code = (id, savedAt, option) => E.encodeResult(questions, { ...sample('Ann', option), id, savedAt });
    const r = E.decodeResults(questions, [code('x', 200, 'b'), code('x', 100, 'a'), code('y', 50, 'c')].join('\n'));
    assert.deepEqual(r.students.map(s => s.answers[questions[0].id].option), ['b', 'c']); assert.deepEqual(r.sameName, ['Ann']);
});
test('typed numbers: thousands, decimal commas, and nothing guessed', () => {
    for (const [text, n] of [['1,000', 1000], ['12,345.6', 12345.6], ['7,5', 7.5], ['9.1', 9.1], ['$ 20', 20], ['−3%', -3], ['', null], ['1,2,3', null], ['1.000,5', null], ['abc', null]]) assert.equal(E.parseNumber(text), n, text);
});
test('a sale that cannot be classified still counts as selling', () => {
    const m = E.makeMarket('x'), r = E.replay(m, [0, 1, 2, 3, 4].map(s => ({ t: 0, s, side: 'sell', shares: 10 })), 16);
    assert.equal(E.disposition(r.count).verdict, 'too few'); assert.equal(E.disposition(E.replay(m, [], 16).count).verdict, 'never sold');
});
test('desk buttons buy one lot or the cash left, sell half, sell all, or do nothing', () => {
    const m = { prices: [[100, 200], [100, 50]] }, o = (trades, kind) => E.order(m, trades, 1, 0, kind);
    assert.deepEqual(o([], 'buy'), { t: 1, s: 0, side: 'buy', shares: 5 }); assert.equal(o([], 'half').shares, 5); assert.equal(o([], 'all').shares, 10);
    const spent = { t: 0, s: 1, side: 'buy', shares: 36 };
    assert.equal(o([spent], 'buy').shares, 2, '$400 left'); assert.equal(o([{ ...spent, shares: 40 }], 'buy'), null);
    assert.equal(o([{ t: 1, s: 0, side: 'sell', shares: 10 }], 'all'), null);
});
test('sizing game: stakes multiply, the game stops when the money is gone, and the maths matches play', () => {
    const r = E.playCoin([true, false, true], [50, 50, 20]); assert.deepEqual(r.path, [100, 150, 75, 90]); assert.equal(r.average, 40);
    assert.equal(r.afterWin, 50); assert.equal(r.afterLoss, 20); assert.equal(r.over, false);
    const lost = E.playCoin([false], [100]); assert.ok(lost.bust && lost.over);
    assert.ok(E.playCoin([false, true, true], [100, 60, 60]).value === 0 && E.playCoin([false, false, true], [95, 95, 100]).path.length === 3, 'bust is final');
    const seeds = Array.from({ length: 4000 }, (_, i) => E.makeFlips('s' + i));
    assert.ok(Math.abs(seeds.flat().filter(Boolean).length / 160000 - 0.6) < 0.01);
    for (const stake of [10, 20, 40, 60]) {
        const ends = seeds.map(f => E.playCoin(f, Array(40).fill(stake)).value).sort((x, y) => x - y), exact = E.fixedStake(stake);
        assert.ok(ends[2000] < 1 ? exact.middle < 1 : Math.abs(ends[2000] / exact.middle - 1) < 0.01, `middle at ${stake}%`); assert.ok(Math.abs(ends.filter(x => x < 50).length / 4000 - exact.halved) < 0.03, `halved at ${stake}%`);
    }
    const share = plan => seeds.filter(f => E.playCoin(f, f.map(plan)).reacted).length / 4000;
    assert.ok(share((_, i) => (i < 20 ? 10 : 40)) < 0.1, 'changing size once is not a reaction'); assert.ok(share((_, i, f) => (i && !f[i - 1] ? 40 : 10)) > 0.8, 'doubling up after tails is');
    const best = [5, 10, 15, 20, 25, 30, 40].map(s => [E.fixedStake(s).middle, s]).sort((x, y) => y[0] - x[0])[0]; assert.equal(best[1], 20);
});
test('the extra round changes no score, certificate or older code', () => {
    const answers = Object.fromEntries(questions.map(q => [q.id, { option: q.correctAnswer, certainty: 1 }])), base = { ...sample('Ann', 'a'), answers };
    const wrong = { ...base, answers: { ...answers, [extras[0].id]: { option: 'b', certainty: 3 } }, sizing: { value: 224, average: 20, flips: 'fin301' } };
    assert.equal(E.summarise(questions, wrong.answers).points, E.summarise(questions, answers).points); assert.ok(E.remaining(questions, wrong).done);
    const back = code => E.decodeResults(questions, code, extras).students[0];
    assert.deepEqual(back(E.encodeResult(questions, wrong, extras)), { ...wrong, key: 'abc ann' });
    const old = back(E.encodeResult(questions, base)); assert.equal(old.sizing, null); assert.deepEqual(old.answers, answers);
});
test('class totals add up', () => {
    const [q, q2] = questions, r = (option, before, gainsSold) => ({ answers: { [q.id]: { option, certainty: 3 }, [q2.id]: { option: q2.correctAnswer, certainty: 1 } }, before, after: null, desk: { count: { gainsSold, gainsKept: 10 - gainsSold, lossesSold: 1, lossesKept: 9 } } });
    const wrong = q.options.find(o => o.id !== q.correctAnswer).id, c = E.summariseClass(questions, [r(q.correctAnswer, 3, 9), r(wrong, 6, 1), r(wrong, null, 1)]);
    assert.equal(c.done, 6); assert.equal(c.accuracy, 4 / 6); assert.deepEqual(c.byLevel, { 1: [3, 3], 2: [0, 0], 3: [1, 3] });
    assert.equal(c.hardest[0].q.id, q.id); assert.equal(c.hardest[0].share, 1 / 3); assert.equal(c.before, 4.5); assert.equal(c.after, null);
    assert.equal(c.judged, 3); assert.equal(c.soldWinners, 1); assert.equal(E.summariseClass(questions, []).accuracy, null);
});
test('every file asks for the same version, or a browser mixes old files with new', () => {
    const found = ['index.html', 'app.js', 'certificate.js'].flatMap(f => readFileSync(new URL('../' + f, import.meta.url), 'utf8').match(/\?v=\d+/g));
    assert.equal(new Set(found).size, 1, found.join());
});
test('every case ends with its question, which the page shows in bold', () => {
    for (const q of questions) { const parts = q.text.split('\n\n'); assert.ok(parts.length > 1 && parts.at(-1).length <= 110, q.id); }
});
