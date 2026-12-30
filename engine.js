// Scoring, the market simulation and result codes. No DOM here, so every rule can be tested with Node.

/* ---------- seeded randomness: the same class name always gives the same market ---------- */
function hash(text) {
    let h = 2166136261;
    for (const c of text) h = Math.imul(h ^ c.codePointAt(0), 16777619);
    return h >>> 0;
}
export function rng(seed) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
function shuffle(list, random) {
    const a = [...list];
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
}
// Everyone sees the options in the same order, so a class can discuss "who chose B?"
export const optionOrder = question => shuffle(question.options, rng(hash(question.id + '-options')));

/* ---------- certainty-based marking (Gardner-Medwin, UCL) ----------
   Expected marks are highest for level 1 below 67% sure, level 2 from 67% to 80%, level 3 above 80%. */
export const CERTAINTY = {
    1: { label: 'Not sure', hint: 'under 67%', right: 1, wrong: 0, from: 0.25, to: 2 / 3 },
    2: { label: 'Fairly sure', hint: '67 to 80%', right: 2, wrong: -2, from: 2 / 3, to: 0.8 },
    3: { label: 'Very sure', hint: 'over 80%', right: 3, wrong: -6, from: 0.8, to: 1 }
};
export const mark = (correct, certainty) => CERTAINTY[certainty][correct ? 'right' : 'wrong'];

// Most often chosen first; ties go to the one with fewer chances.
export const rankTraps = traps => Object.entries(traps).filter(([, [n]]) => n)
    .map(([id, [n, chances]]) => ({ id, n, chances })).sort((x, y) => y.n - x.n || x.chances - y.chances);

export const maxPoints = questions => questions.length * CERTAINTY[3].right;

// answers: { questionId: { option, certainty } }
export function summarise(questions, answers) {
    const byLevel = { 1: [0, 0], 2: [0, 0], 3: [0, 0] };   // [right, total]
    const traps = {};   // bias: [times chosen, answered cases that offered it]
    let right = 0, done = 0, points = 0, from = 0, to = 0;
    for (const q of questions) {
        const a = answers[q.id];
        if (!a) continue;
        const ok = a.option === q.correctAnswer;
        done++; points += mark(ok, a.certainty); from += CERTAINTY[a.certainty].from; to += CERTAINTY[a.certainty].to;
        byLevel[a.certainty][1]++;
        for (const b of new Set(q.options.map(o => o.bias).filter(Boolean))) (traps[b] ??= [0, 0])[1]++;
        if (ok) { right++; byLevel[a.certainty][0]++; }
        else {
            const bias = q.options.find(o => o.id === a.option)?.bias;
            if (bias) traps[bias][0]++;
        }
    }
    // Each level claims a band of accuracy (25% is guessing among four options). Results inside the
    // average band match the claims. "gap" is how far outside they are: above zero is too sure.
    const accuracy = right / done, low = from / done, high = to / done, middle = (low + high) / 2;
    const gap = !done ? null : accuracy < low ? low - accuracy : accuracy > high ? high - accuracy : 0;
    const beyondChance = done && Math.abs(gap) > 1.64 * Math.sqrt(middle * (1 - middle) / done);
    return {
        done, right, points, byLevel,
        offered: traps, traps: rankTraps(traps),
        accuracy: done ? accuracy : null, gap,
        // Too few answers can't separate poor calibration from luck, so say nothing.
        calibration: done < 20 ? 'too few' : !beyondChance ? 'in line' : gap > 0 ? 'too sure' : 'less sure'
    };
}
export const level = (levels, points, done) =>
    levels.filter(l => l.minimumScore === null || (done && points >= l.minimumScore)).at(-1);

/* ---------- range tests ---------- */
// Accepts 1,000 and 9.1, and 9,1 where a comma is the decimal mark. Anything unclear is null, not a guess.
export function parseNumber(text) {
    let t = String(text ?? '').replace(/[\s$%]/g, '').replace('−', '-');
    if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(t)) t = t.replaceAll(',', '');
    else if (/^-?\d+,\d+$/.test(t)) t = t.replace(',', '.');
    return t !== '' && Number.isFinite(+t) ? +t : null;
}
export const rangeHit = (item, range) => range[0] <= item.answer && item.answer <= range[1];
export const rangeScore = (items, ranges) =>
    items.every(i => ranges?.[i.id]) ? items.filter(i => rangeHit(i, ranges[i.id])).length : null;

/* ---------- the trading desk ----------
   Six shares, each with a fixed hidden chance of rising every quarter, after Weber and Camerer (1998).
   Because the chances never change, past rises are honest evidence, and on average selling winners and
   keeping losers is a mistake. */
export const MARKET = {
    names: ['Alder', 'Birch', 'Cedar', 'Elm', 'Hazel', 'Rowan'],
    chances: [0.7, 0.6, 0.5, 0.5, 0.4, 0.3],
    moves: [0.03, 0.06, 0.09],
    quarters: 16, startPrice: 100, startShares: 10, startCash: 4000, lot: 1000
};
export function makeMarket(seed) {
    const random = rng(hash('market-' + seed));
    const chances = shuffle(MARKET.chances, random);
    const prices = chances.map(() => [MARKET.startPrice]);
    for (let t = 0; t < MARKET.quarters; t++) chances.forEach((p, s) => {
        const up = random() < p, size = MARKET.moves[Math.floor(random() * MARKET.moves.length)];
        prices[s].push(prices[s][t] * (up ? 1 + size : 1 - size));
    });
    return { chances, prices };
}
// trades: [{ t, s, side: 'buy' | 'sell', shares }]. Everything else is replayed from this log.
export function replay(market, trades, upTo) {
    let cash = MARKET.startCash;
    const shares = market.prices.map(() => MARKET.startShares);
    const cost = market.prices.map(() => MARKET.startPrice);   // average purchase price
    const count = { gainsSold: 0, gainsKept: 0, lossesSold: 0, lossesKept: 0, sales: trades.filter(x => x.side === 'sell').length };
    for (let t = 0; t <= upTo; t++) {
        const today = trades.filter(x => x.t === t);
        // Adapted from Odean (1998): on each date with a sale and at least two shares held,
        // classify every share held as a gain or loss, sold or kept.
        if (today.some(x => x.side === 'sell') && shares.filter(n => n > 1e-9).length > 1) shares.forEach((held, s) => {
            const price = market.prices[s][t];
            if (held < 1e-9 || Math.abs(price - cost[s]) < 1e-9) return;
            const sold = today.some(x => x.s === s && x.side === 'sell');
            count[(price > cost[s] ? 'gains' : 'losses') + (sold ? 'Sold' : 'Kept')]++;
        });
        for (const x of today) {
            const price = market.prices[x.s][t];
            if (x.side === 'buy') {
                cost[x.s] = (cost[x.s] * shares[x.s] + price * x.shares) / (shares[x.s] + x.shares);
                shares[x.s] += x.shares; cash -= price * x.shares;
            } else { shares[x.s] -= x.shares; cash += price * x.shares; }
        }
    }
    const value = cash + shares.reduce((sum, n, s) => sum + n * market.prices[s][upTo], 0);
    return { cash, shares, cost, value, count };
}
// What a button on the desk does: buy one lot (or whatever cash is left), sell half, or sell all. Null if nothing to do.
export function order(market, trades, t, s, kind) {
    const r = replay(market, trades, t);
    const shares = kind === 'buy' ? Math.min(MARKET.lot, r.cash) / market.prices[s][t] : r.shares[s] * (kind === 'half' ? 0.5 : 1);
    return shares > 1e-9 ? { t, s, side: kind === 'buy' ? 'buy' : 'sell', shares } : null;
}
export function disposition({ gainsSold, gainsKept, lossesSold, lossesKept, sales = gainsSold + lossesSold }) {
    const gains = gainsSold + gainsKept, losses = lossesSold + lossesKept;
    const pgr = gains ? gainsSold / gains : null, plr = losses ? lossesSold / losses : null;
    // Over 16 quarters much of any gap is luck. Name a pattern only if it is both sizeable and beyond chance.
    const enough = gains >= 4 && losses >= 4, gap = enough ? pgr - plr : null;
    const noise = enough ? 1.64 * Math.sqrt(pgr * (1 - pgr) / gains + plr * (1 - plr) / losses) : null;
    const verdict = !sales ? 'never sold' : !enough ? 'too few'
        : Math.abs(gap) > Math.max(0.1, noise) ? (gap > 0 ? 'winners' : 'losers') : 'unclear';
    return { pgr, plr, gains, losses, enough, gap, verdict };
}
// Two yardsticks: never trade, or move everything each quarter into whichever share has risen most often.
export function yardsticks(market) {
    const { prices } = market, T = MARKET.quarters;
    const hold = replay(market, [], T).value;
    // The starting portfolio is carried through the first quarter, before there is any evidence.
    let wealth = replay(market, [], 1).value;
    for (let t = 1; t < T; t++) {
        const rises = prices.map(p => p.slice(1, t + 1).filter((x, i) => x > p[i]).length);
        const best = Math.max(...rises), picks = prices.filter((_, s) => rises[s] === best);
        wealth *= picks.reduce((sum, p) => sum + p[t + 1] / p[t], 0) / picks.length;
    }
    return { hold, follow: wealth };
}
// Averages over 2,000 markets. Stored because working them out makes a phone pause; a test checks them.
export const TYPICAL = { hold: 10174.64, follow: 12316.21 };
export function typicalYardsticks(runs = 2000) {
    let hold = 0, follow = 0;
    for (let i = 0; i < runs; i++) { const y = yardsticks(makeMarket('typical-' + i)); hold += y.hold; follow += y.follow; }
    return { hold: hold / runs, follow: follow / runs };
}

/* ---------- the sizing game ----------
   A coin known to land heads 60% of the time, always bet on heads, after Haghani and Dewey (2016).
   Every bet is a good one, so only its size decides how it goes. */
export const COIN = { chance: 0.6, flips: 40, start: 100, bust: 1, stakes: [5, 10, 20, 40, 60, 100] };
export function makeFlips(seed) {
    const random = rng(hash('coin-' + seed));
    return Array.from({ length: COIN.flips }, () => random() < COIN.chance);
}
// stakes: percentages of the money held at the time, one per flip. The game ends early below $1, whatever stakes follow.
export function playCoin(flips, stakes) {
    const path = [COIN.start];
    for (const [i, stake] of stakes.entries()) { if (path[i] < COIN.bust) break; path.push(path[i] * (1 + (flips[i] ? stake : -stake) / 100)); }
    const value = path.at(-1), used = stakes.slice(0, path.length - 1);
    const mean = list => (list.length ? list.reduce((sum, x) => sum + x, 0) / list.length : null);
    const spread = list => list.reduce((sum, x) => sum + (x - mean(list)) ** 2, 0) / (list.length - 1) / list.length;
    const won = used.filter((_, i) => i && flips[i - 1]), lost = used.filter((_, i) => i && !flips[i - 1]);
    const gap = mean(lost) - mean(won);
    return {
        path, value, bust: value < COIN.bust, over: value < COIN.bust || used.length >= COIN.flips,
        average: mean(used), afterWin: mean(won), afterLoss: mean(lost),
        // Say the last flip moved the stake only if the gap is sizeable and beyond chance.
        reacted: won.length >= 5 && lost.length >= 5 && Math.abs(gap) >= 5 && Math.abs(gap) > 1.96 * Math.sqrt(spread(won) + spread(lost))
    };
}
// One stake held throughout: the middle result and the chance of losing more than half, over every way the coin can fall.
export function fixedStake(stake) {
    const { chance, flips, start, bust } = COIN, up = 1 + stake / 100, down = 1 - stake / 100;
    const ends = [];               // [money, odds] of each way to finish
    let odds = [1];                // odds[h]: still playing, with h heads so far
    for (let n = 0; n <= flips; n++) {
        const next = Array(n + 2).fill(0);
        odds.forEach((p, heads) => {
            const money = start * up ** heads * down ** (n - heads);
            if (money < bust || n === flips) return ends.push([money, p]);
            next[heads + 1] += p * chance; next[heads] += p * (1 - chance);
        });
        odds = next;
    }
    ends.sort((x, y) => x[0] - y[0]);
    let reached = 0; const middle = ends.find(([, p]) => (reached += p) >= 0.5)[0];
    return { middle, halved: ends.reduce((sum, [money, p]) => sum + (money < start / 2 ? p : 0), 0) };
}

/* ---------- result codes: how a student hands in work without an account or a server ---------- */
const toBase64 = text => btoa(String.fromCharCode(...new TextEncoder().encode(text)))
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromBase64 = text => new TextDecoder('utf-8', { fatal: true })
    .decode(Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)));
const check = text => hash(text).toString(36).padStart(7, '0');

// Wrong the first time and not yet put right. The review page and the certificate both go by this list.
export const missedCases = (questions, r) => questions.filter(q => r.answers[q.id] && r.answers[q.id].option !== q.correctAnswer && !r.cleared?.[q.id]);
// What is left before a certificate. It rewards finishing and correcting mistakes, never a score:
// a score cutoff would pay players to look answers up and to misstate how sure they were.
export function remaining(questions, r) {
    const count = f => questions.filter(f).length;
    const left = {
        open: count(q => !r.answers[q.id]),
        missed: missedCases(questions, r).length,
        before: r.before === null ? 1 : 0, desk: r.desk ? 0 : 1, after: r.after === null ? 1 : 0
    };
    return { ...left, done: !Object.values(left).some(Boolean) };
}
// One pair of characters per question, in file order: option then certainty, or "--".
const packAnswers = (questions, answers) => questions.map(q => { const a = answers[q.id]; return a ? a.option + a.certainty : '--'; }).join('');
function unpackAnswers(questions, text, into) {
    questions.forEach((q, i) => { const pair = String(text ?? '').slice(i * 2, i * 2 + 2); if (/^[a-d][123]$/.test(pair)) into[q.id] = { option: pair[0], certainty: +pair[1] }; });
}
// extras: the cases of the optional round. They travel at the end, so codes made without them still read.
export function encodeResult(questions, result, extras = []) {
    const cases = packAnswers(questions, result.answers);
    const body = toBase64(JSON.stringify([result.name, result.className, cases, result.before, result.after,
        result.desk ? [result.desk.value, result.desk.count.gainsSold, result.desk.count.gainsKept, result.desk.count.lossesSold, result.desk.count.lossesKept, result.desk.count.sales ?? null, result.desk.market ?? null] : null,
        questions.map(q => (result.cleared?.[q.id] ? 1 : 0)).join(''), result.id, result.savedAt,
        packAnswers(extras, result.answers), result.sizing ? [result.sizing.value, result.sizing.average, result.sizing.flips ?? null] : null]));
    return `BFQ2.${body}.${check(body)}`;
}
export function decodeResults(questions, text, extras = []) {
    const good = [], bad = [];
    // Email programs wrap long lines, so rejoin a code that was broken across them.
    for (const chunk of text.split(/(?=BFQ2\.)/).filter(c => c.startsWith('BFQ2.'))) {
        const m = chunk.replace(/=?\r?\n[ \t>]*/g, '').match(/^BFQ2\.([\w-]+)\.([0-9a-z]{7})/);
        try {
            if (!m || check(m[1]) !== m[2]) throw new Error('damaged');
            const [name, className, cases, before, after, desk, clearedBits, id, savedAt, extraCases, sizing] = JSON.parse(fromBase64(m[1]));
            const answers = {}, cleared = {};
            unpackAnswers(questions, cases, answers); unpackAnswers(extras, extraCases, answers);
            questions.forEach((q, i) => { if (String(clearedBits ?? '')[i] === '1') cleared[q.id] = true; });
            const n = x => (Number.isFinite(x) ? x : null);
            good.push({
                name: String(name ?? '').slice(0, 80), className: String(className ?? '').slice(0, 40), answers, cleared,
                before: n(before), after: n(after), id: String(id ?? '').slice(0, 12), savedAt: n(savedAt) ?? 0,
                desk: Array.isArray(desk) && desk.length >= 5 && desk.slice(0, 5).every(Number.isFinite)
                    ? { value: desk[0], count: { gainsSold: desk[1], gainsKept: desk[2], lossesSold: desk[3], lossesKept: desk[4], sales: n(desk[5]) ?? undefined }, market: typeof desk[6] === 'string' ? desk[6].slice(0, 60) : null } : null,
                sizing: Array.isArray(sizing) && sizing.slice(0, 2).every(Number.isFinite) && sizing.length >= 2
                    ? { value: sizing[0], average: sizing[1], flips: typeof sizing[2] === 'string' ? sizing[2].slice(0, 60) : null } : null
            });
        } catch { bad.push(chunk.slice(0, 24)); }
    }
    // A student who hands in twice counts once, by the latest save and not the order pasted. The id is random
    // and new for each playthrough, so nobody who shares a name is dropped, and a replay never hides a first attempt.
    const latest = new Map(), plays = new Map();
    good.forEach((r, i) => {
        const name = r.name.trim().toLowerCase(), key = name || r.id ? `${r.id} ${name}` : 'unnamed-' + i, seen = latest.get(key);
        if (!seen || r.savedAt >= seen.savedAt) latest.set(key, { ...r, key });
        if (name) plays.set(name, (plays.get(name) ?? new Set()).add(r.id));
    });
    const students = [...latest.values()];
    return { students, bad, sameName: students.filter((r, i) => plays.get(r.name.trim().toLowerCase())?.size > 1 && students.findIndex(x => x.name.trim().toLowerCase() === r.name.trim().toLowerCase()) === i).map(r => r.name.trim()) };
}

/* ---------- a whole class ---------- */
const median = list => { const a = [...list].sort((x, y) => x - y), h = a.length >> 1; return a.length ? (a.length % 2 ? a[h] : (a[h - 1] + a[h]) / 2) : null; };
export function summariseClass(questions, students) {
    const traps = {}, byLevel = { 1: [0, 0], 2: [0, 0], 3: [0, 0] };
    const add = (into, key, [n, total]) => { const x = into[key] ??= [0, 0]; x[0] += n; x[1] += total; };
    let right = 0, done = 0;
    for (const s of students.map(r => summarise(questions, r.answers))) {
        right += s.right; done += s.done;
        for (const id in s.offered) add(traps, id, s.offered[id]);
        for (const n in s.byLevel) add(byLevel, n, s.byLevel[n]);
    }
    const hardest = questions.map(q => {
        const answers = students.map(r => r.answers[q.id]).filter(Boolean);
        return { q, answers, share: answers.filter(a => a.option === q.correctAnswer).length / answers.length };
    }).filter(x => x.answers.length).sort((x, y) => x.share - y.share).slice(0, 5);
    const judged = students.map(r => r.desk && disposition(r.desk.count)).filter(d => d?.enough);
    const middle = key => median(students.map(r => r[key]).filter(x => x !== null));
    return {
        done, accuracy: done ? right / done : null, byLevel, traps: rankTraps(traps), hardest,
        before: middle('before'), after: middle('after'),
        judged: judged.length, soldWinners: judged.filter(d => d.verdict === 'winners').length
    };
}
