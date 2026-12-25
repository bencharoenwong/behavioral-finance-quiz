// Scoring, the market simulation and result codes. No DOM here, so every rule can be tested with Node.

/* ---------- seeded randomness: the same class name always gives the same market ---------- */
export function hash(text) {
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
export function shuffle(list, random) {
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
    quarters: 16, startPrice: 100, startShares: 10, startCash: 4000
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
    const count = { gainsSold: 0, gainsKept: 0, lossesSold: 0, lossesKept: 0 };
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
export function disposition({ gainsSold, gainsKept, lossesSold, lossesKept }) {
    const gains = gainsSold + gainsKept, losses = lossesSold + lossesKept;
    const pgr = gains ? gainsSold / gains : null, plr = losses ? lossesSold / losses : null;
    // Over 16 quarters much of any gap is luck. Name a pattern only if it is both sizeable and beyond chance.
    const enough = gains >= 4 && losses >= 4, gap = enough ? pgr - plr : null;
    const noise = enough ? 1.64 * Math.sqrt(pgr * (1 - pgr) / gains + plr * (1 - plr) / losses) : null;
    const verdict = !(gainsSold + lossesSold) ? 'never sold' : !enough ? 'too few'
        : Math.abs(gap) > Math.max(0.1, noise) ? (gap > 0 ? 'winners' : 'losers') : 'unclear';
    return { pgr, plr, gains, losses, enough, gap, verdict };
}
// Two yardsticks: never trade, or move everything each quarter into whichever share has risen most often.
export function yardsticks(market) {
    const { prices } = market, T = MARKET.quarters;
    const hold = replay(market, [], T).value;
    let wealth = MARKET.startCash + prices.length * MARKET.startShares * MARKET.startPrice;
    for (let t = 1; t < T; t++) {
        // The starting portfolio is carried through the first quarter, before there is any evidence.
        if (t === 1) wealth = replay(market, [], 1).value;
        const rises = prices.map(p => p.slice(1, t + 1).filter((x, i) => x > p[i]).length);
        const best = Math.max(...rises), picks = prices.filter((_, s) => rises[s] === best);
        wealth *= picks.reduce((sum, p) => sum + p[t + 1] / p[t], 0) / picks.length;
    }
    return { hold, follow: wealth };
}
export function typicalYardsticks(runs = 2000) {
    let hold = 0, follow = 0;
    for (let i = 0; i < runs; i++) { const y = yardsticks(makeMarket('typical-' + i)); hold += y.hold; follow += y.follow; }
    return { hold: hold / runs, follow: follow / runs };
}

/* ---------- result codes: how a student hands in work without an account or a server ---------- */
const toBase64 = text => btoa(String.fromCharCode(...new TextEncoder().encode(text)))
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromBase64 = text => new TextDecoder('utf-8', { fatal: true })
    .decode(Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)));
const check = text => hash(text).toString(36).padStart(7, '0');

// What is left before a certificate. It rewards finishing and correcting mistakes, never a score:
// a score cutoff would pay players to look answers up and to misstate how sure they were.
export function remaining(questions, r) {
    const count = f => questions.filter(f).length;
    const left = {
        open: count(q => !r.answers[q.id]),
        missed: count(q => r.answers[q.id] && r.answers[q.id].option !== q.correctAnswer && !r.cleared?.[q.id]),
        before: r.before === null ? 1 : 0, desk: r.desk ? 0 : 1, after: r.after === null ? 1 : 0
    };
    return { ...left, done: !Object.values(left).some(Boolean) };
}
export function encodeResult(questions, result) {
    // One pair of characters per question, in file order: option then certainty, or "--".
    const cases = questions.map(q => { const a = result.answers[q.id]; return a ? a.option + a.certainty : '--'; }).join('');
    const body = toBase64(JSON.stringify([result.name, result.className, cases, result.before, result.after,
        result.desk ? [result.desk.value, result.desk.count.gainsSold, result.desk.count.gainsKept, result.desk.count.lossesSold, result.desk.count.lossesKept] : null,
        questions.map(q => (result.cleared?.[q.id] ? 1 : 0)).join('')]));
    return `BFQ2.${body}.${check(body)}`;
}
export function decodeResults(questions, text) {
    const good = [], bad = [];
    // Email programs wrap long lines, so rejoin a code that was broken across them.
    for (const chunk of text.split(/(?=BFQ2\.)/).filter(c => c.startsWith('BFQ2.'))) {
        const m = chunk.replace(/=?\r?\n[ \t>]*/g, '').match(/^BFQ2\.([\w-]+)\.([0-9a-z]{7})/);
        try {
            if (!m || check(m[1]) !== m[2]) throw new Error('damaged');
            const [name, className, cases, before, after, desk, clearedBits] = JSON.parse(fromBase64(m[1]));
            const answers = {}, cleared = {};
            questions.forEach((q, i) => {
                const pair = String(cases).slice(i * 2, i * 2 + 2);
                if (/^[a-d][123]$/.test(pair)) answers[q.id] = { option: pair[0], certainty: +pair[1] };
                if (String(clearedBits ?? '')[i] === '1') cleared[q.id] = true;
            });
            const n = x => (Number.isFinite(x) ? x : null);
            good.push({
                name: String(name ?? '').slice(0, 80), className: String(className ?? '').slice(0, 40), answers, cleared,
                before: n(before), after: n(after),
                desk: Array.isArray(desk) && desk.length === 5 && desk.every(Number.isFinite)
                    ? { value: desk[0], count: { gainsSold: desk[1], gainsKept: desk[2], lossesSold: desk[3], lossesKept: desk[4] } } : null
            });
        } catch { bad.push(chunk.slice(0, 24)); }
    }
    // A student who hands in twice counts once: the later code wins.
    const byName = new Map();
    good.forEach((r, i) => byName.set(r.name.trim().toLowerCase() || 'unnamed-' + i, r));
    return { students: [...byName.values()], bad };
}
