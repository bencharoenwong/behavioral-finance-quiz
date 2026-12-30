import * as E from './engine.js?v=7';
import * as C from './certificate.js?v=7';

const PUBLIC_URL = 'https://bencharoenwong.github.io/behavioral-finance-quiz/';
const KEY = 'bfq2';
const main = document.getElementById('main');
const randomId = () => Math.random().toString(36).slice(2, 10);
const fresh = () => ({ id: randomId(), savedAt: 0, instinct: {}, answers: {}, cleared: {}, ranges: {}, submitted: {}, desk: null, deskResult: null, markets: 0, sizing: null, sizingResult: null, coins: 0, name: '', className: '', completedOn: '', issuer: '', course: '' });
let quiz, questions, extras, state = fresh();
let pick = null, shown = null, reviewId = null;   // the option picked, and the case whose feedback is on screen

/* ---------- small helpers ---------- */
const esc = v => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pct = x => Math.round(x * 100) + '%';
const cash = x => (x < 10 ? '$' + x.toFixed(2) : usd(x));   // small sums matter in the sizing game
const usd = x => '$' + Math.round(x).toLocaleString('en-US');
const signed = x => (x > 0 ? '+' : x < 0 ? '−' : '') + Math.abs(x);
const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const slug = s => [...s.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, '-').replace(/^-+/, '')].slice(0, 30).join('').replace(/-+$/, '');
const bias = id => quiz.concepts[id];
const save = () => { state.savedAt = Math.floor(Date.now() / 1000); try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* private browsing: play on without saving */ } };
const load = () => { try { state = { ...fresh(), ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { /* unreadable save: start clean */ } if (!state.savedAt) save(); };   // keep the new id
const bar = (share, target) => `<span class="track"><i style="width:${Math.max(0, Math.min(1, share)) * 100}%"></i>${target === undefined ? '' : `<u style="left:calc(${target * 100}% - 1.5px)"></u>`}</span>`;

function show(html, focus = true) {
    main.innerHTML = html;
    if (!focus) return;
    scrollTo(0, 0);
    const h = main.querySelector('h1');
    if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); }
}
async function copy(text, button) {
    const label = button.textContent;
    try { await navigator.clipboard.writeText(text); button.textContent = 'Copied'; }
    catch { button.textContent = 'Select the text and copy it'; }
    setTimeout(() => { button.textContent = label; }, 2000);
}

/* ---------- home ---------- */
const HEROES = {
    gain: { h: 'You can take one of these. Which?', key: 'gain', word: 'win', sign: '' },
    loss: { h: 'Now you have to take one of these. Which?', key: 'loss', word: 'lose', sign: '−' }
};
const oddsRow = (n, loss) => `<span class="odds ${loss ? 'loss' : ''}" aria-hidden="true">${Array.from({ length: 10 }, (_, i) => `<i class="${i < n ? '' : 'no'}"></i>`).join('')}</span>`;
function hero() {
    if (Object.keys(state.answers).length || state.submitted.A || state.desk) return progressHero();
    const { gain, loss, skipped } = state.instinct;
    if (!skipped && (!gain || !loss)) {
        const s = gain ? HEROES.loss : HEROES.gain, isLoss = s.key === 'loss';
        const card = (id, title, note, n) => `<button class="gamble" data-do="instinct" data-side="${s.key}" data-pick="${id}"><b>${title}</b>${oddsRow(n, isLoss)}<span>${note}</span></button>`;
        return `<h1>${s.h}</h1>
          <p>${gain ? 'Same amounts, but now they are losses. Go with your first instinct.' : 'This is a free game that trains you to spot the biases that cost investors money. It starts with two choices. There is no score, so go with your first instinct.'}</p>
          <div class="gambles">
            ${card('sure', `${isLoss ? 'Lose' : 'Win'} $3,000`, 'For certain.', 10)}
            ${card('gamble', `80% chance to ${s.word} $4,000`, `And a 20% chance to ${s.word} nothing.`, 8)}
          </div>
          <p><button class="btn quiet" data-do="skip-instinct">Skip this</button></p>`;
    }
    const go = `<p class="row"><a class="btn" href="#before">Start training: Range test</a></p>`;
    if (skipped) return `<h1>Practise the decisions that cost investors money</h1><p>Short cases, a simulated market and honest feedback on how sure you should be.</p>${go}`;
    const [title, body] = opening();
    return `<h1>${title}</h1>${body}${go}`;
}
// Once training is under way, the first screen is where you are and what comes next.
function progressHero() {
    const list = steps(), done = list.filter(s => s.done).length, next = nextStep(), left = remaining();
    const button = (id, text, quiet) => `<a class="btn ${quiet ? 'quiet' : ''}" href="#${id}">${esc(text)}</a>`;
    if (left.done) return `<h1>You have finished the training</h1><p class="row">${button('certificate', 'Get your certificate')}${button('report', 'See your report', true)}</p>`;
    if (done === list.length) return `<h1>All ${done} parts done</h1><p>Get ${plural(left.missed, 'missed case')} right to earn your certificate. Best left for a day or more, so that you recall the reason and not the answer.</p><p class="row">${button('review', `${next.verb}: ${next.title}`)}${button('report', 'See your report', true)}</p>`;
    return `<h1>${done} of ${list.length} parts done</h1><p class="row">${button(next.id, `${next.verb}: ${next.title}`)}</p>`;
}
function opening() {
    const { gain, loss } = state.instinct;
    const text = {
        'sure gamble': ['You played safe to win and gambled to avoid a loss', 'So did most people in the original study. On average the first gamble was worth $3,200 against $3,000, and the second cost $3,200 against $3,000. Preferring certainty is a reasonable taste. What is striking is that it flips when the same amounts become losses. Psychologists call this the reflection effect, and it is one of several explanations offered for why investors hold on to losing shares.'],
        'gamble gamble': ['You gambled both times', 'The first gamble has the better average: $3,200 against $3,000. The second has the worse one, costing $3,200 against $3,000. Taking a risk to escape a certain loss is very common: 92% did so in the original study.'],
        'sure sure': ['You took the sure thing both times', 'You gave up $200 on average for certainty in the first choice, and saved $200 in the second. That is a steady dislike of risk. In the original study at most 8% chose this way.'],
        'gamble sure': ['You took the better average both times', 'You chose $3,200 on average over $3,000, then a loss of $3,000 over an average loss of $3,200. In the original study at most 8% chose this way. One pair of choices can\'t show whether you always decide like this.']
    }[`${gain} ${loss}`];
    return [text[0], `<p>${text[1]}</p>
      <div class="vs"><div><strong>80%</strong>took the sure 3,000. You ${gain === 'sure' ? 'did too' : 'did not'}.</div>
      <div><strong>92%</strong>gambled rather than lose 3,000 for sure. You ${loss === 'gamble' ? 'did too' : 'did not'}.</div></div>
      <p class="small">Kahneman and Tversky (1979): 95 people, imaginary stakes in Israeli pounds, when 3,000 was about a month's family income.</p>`];
}
const caseState = (list, s) => s.done && (s.done < list.length ? `${s.done} of ${list.length} answered` : `${s.right} of ${s.done} right, ${signed(s.points)} points`);
function steps() {
    const list = [{ id: 'before', title: 'Range test', about: 'Ten market facts. How wide is your 90% sure?', time: 6, done: !!state.submitted.A, state: state.submitted.A && `${rangeResult('A')} of 10 in range` }];
    quiz.modules.forEach((m, i) => {
        const s = E.summarise(m.questions, state.answers);
        list.push({ id: `round-${i + 1}`, title: m.title, about: `${m.description}.`, time: 6, done: s.done === m.questions.length, state: caseState(m.questions, s) });
    });
    list.push({ id: 'desk', title: 'Trading desk', about: 'Run a portfolio for 16 quarters and see what your trades reveal.', time: 8, done: !!state.deskResult, state: state.deskResult ? `Finished with ${usd(state.deskResult.value)}` : state.desk && `Quarter ${state.desk.t} of ${E.MARKET.quarters}` });
    list.push({ id: 'after', title: 'Range test again', about: 'Ten new facts. Are your ranges closer to 90% this time?', time: 6, done: !!state.submitted.B, state: state.submitted.B && `${rangeResult('B')} of 10 in range` });
    return list;
}
// The optional round, open once the main training is done.
const extraOpen = () => steps().every(s => s.done);
function extraSteps() {
    const s = E.summarise(extras, state.answers), done = state.sizingResult;
    return [
        { id: 'sizing', title: 'The sizing game', about: 'A coin that favours you, and 40 flips. How much do you stake?', time: 5, done: !!done, state: done ? `Finished with ${cash(done.value)}` : state.sizing?.stakes.length && `${state.sizing.stakes.length} of ${E.COIN.flips} flips` },
        { id: 'trader', title: quiz.extra.title, about: `Six cases. ${quiz.extra.description}.`, time: 6, done: s.done === extras.length, state: caseState(extras, s) }];
}
// The one next useful thing. Every screen's main button comes from here. Screens in the optional round offer the rest of it first.
function nextStep(inExtra) {
    const more = inExtra && extraOpen() && extraSteps().find(s => !s.done);
    if (more) return { id: more.id, verb: 'Continue', title: more.title };
    const step = steps().find(s => !s.done), n = missed().length;
    if (step) return { id: step.id, verb: 'Continue', title: step.title };
    return n ? { id: 'review', verb: 'Try again', title: plural(n, 'missed case') } : { id: 'certificate', verb: 'Next', title: 'your certificate' };
}
const nextRow = (other = '<a class="btn quiet" href="#home">All training</a>', inExtra) => { const next = nextStep(inExtra); return `<p class="row" style="margin-top:26px"><a class="btn" href="#${next.id}">${next.verb === 'Continue' ? 'Next' : next.verb}: ${esc(next.title)}</a>${other}</p>`; };
const missed = () => E.missedCases(questions, state);
const remaining = () => E.remaining(questions, myResult());
const rangeResult = set => (state.submitted[set] ? E.rangeScore(quiz.rangeTests[set], state.ranges) : null);
const path = (list, next) => `<ol class="path">${list.map((s, i) => `<li class="${s.done ? 'done' : s.id === next ? 'next' : ''}"><a href="#${s.id}"><span class="mark" aria-hidden="true">${s.done ? '✓' : i + 1}</span><span><b>${esc(s.title)}</b><small>${s.state || `${s.time} min · ${esc(s.about)}`}</small></span></a></li>`).join('')}</ol>`;
function home(focus) {
    const list = steps(), next = nextStep().id, m = missed().length;
    show(`<section class="hero"><div class="wrap">${hero()}</div></section>
    <div class="wrap page">
      ${state.className ? `<p class="note">You are in class <b>${esc(state.className)}</b>. ${myMarket() === undefined || myMarket() === state.className ? 'Everyone in it trades the same market.' : myMarket() ? 'Your trading desk is on a different market, so don\'t compare its result with the class.' : ''}</p>` : ''}
      <h2 ${state.className ? 'style="margin-top:28px"' : ''}>Your training</h2>
      <p class="soft">About 50 minutes in all. Your place is saved in this browser.${remaining().done ? '' : ' Finish everything to <a href="#certificate">earn a certificate</a>.'}</p>
      ${path(list, next)}
      ${m && list.some(s => !s.done) ? `<p class="row" style="margin-top:20px"><a class="btn quiet" href="#review">Try again: ${plural(m, 'missed case')}</a><span class="soft small">Best left for a day or more, so that you recall the reason and not the answer.</span></p>` : ''}
      <section class="block"><h2>Extra: thinking like a trader</h2>
      ${extraOpen() ? `<p class="soft">Optional. It doesn't change your score or your certificate.</p>${path(extraSteps())}` : `<p class="soft">An optional round on edge, size and exits. It opens when you finish the ${list.length} parts above.</p>`}</section>
    </div>`, focus);
}

/* ---------- cases ---------- */
function caseView(q, { heading, progress, review }) {
    const order = E.optionOrder(q), a = shown === q.id ? (review ? { option: pick, certainty: null } : state.answers[q.id]) : null;
    const letter = i => 'ABCD'[i], stem = q.text.split('\n\n'), ask = stem.length > 1 ? stem.pop() : '';
    const head = `${progress}<h1 style="font-size:26px">${esc(heading)}</h1><p class="case" style="margin-top:14px">${esc(stem.join('\n\n'))}</p>${ask ? `<p class="case ask">${esc(ask)}</p>` : ''}`;
    if (!a) {
        const sure = review
            ? `<p class="row" style="margin-top:22px"><button class="btn" id="check" data-do="check" ${pick ? '' : 'disabled'}>Check answer</button></p>`
            : `<div class="sure"><h2 id="sure-h">How sure are you?${pick ? '' : ' <span class="soft" id="sure-hint">Choose an answer first.</span>'}</h2><div role="group" aria-labelledby="sure-h">${Object.entries(E.CERTAINTY).map(([n, c]) => `<button data-do="answer" data-certainty="${n}" ${pick ? '' : 'disabled'}><b>${c.label}</b><small>${c.hint}</small><small>right ${signed(c.right)}</small><small>wrong ${signed(c.wrong)}</small></button>`).join('')}</div></div>`;
        return `<div class="wrap narrow page">${head}<div class="options">${order.map((o, i) => `<button class="option" data-do="pick" data-id="${o.id}" aria-pressed="${pick === o.id}"><span class="key">${letter(i)}</span><span>${esc(o.text)}</span></button>`).join('')}</div>${sure}</div>`;
    }
    const ok = a.option === q.correctAnswer, points = review ? null : E.mark(ok, a.certainty);
    const said = !review && E.CERTAINTY[a.certainty].label.toLowerCase();
    const line = review ? (ok ? 'This one is cleared.' : 'It will come round again.')
        : `You were ${said}: ${signed(points)} ${Math.abs(points) === 1 ? 'point' : 'points'}.` + (ok && a.certainty === 1 ? ' Check that your reason matches the explanation.' : !ok && a.certainty === 3 ? ' Confident mistakes are worth studying: people tend to remember the correction well.' : !ok && a.certainty === 1 ? ' Good call on not being sure.' : '');
    const row = o => { const right = o.id === q.correctAnswer, mine = o.id === a.option; return `<div class="option ${right ? 'right' : mine ? 'missed' : ''}"><span class="key">${letter(order.indexOf(o))}</span><span>${esc(o.text)}</span><span class="why">${mine || right ? `<span class="tag">${mine ? (right ? 'Your answer.' : 'Your answer:') : 'Best answer.'}${o.bias ? ' ' + esc(bias(o.bias).name.toLowerCase()) + '.' : ''}</span>` : o.bias ? `<span class="tag">${esc(bias(o.bias).name)}.</span>` : ''}${esc(o.feedback)}</span></div>`; };
    const mine = order.find(o => o.id === a.option), best = order.find(o => o.id === q.correctAnswer), others = order.filter(o => o !== mine && o !== best);
    return `<div class="wrap narrow page">${head}
      <div class="result ${ok ? 'ok' : 'no'}" id="result" tabindex="-1"><strong>${ok ? 'Right' : 'Not the best choice'}</strong>${line}</div>
      <div class="options">${row(mine)}${ok ? '' : row(best)}</div>
      <div class="lesson"><b>${esc(q.takeaway)}</b><p>${esc(q.source)}</p></div>
      <p class="row" style="margin-top:22px"><button class="btn" data-do="next">Next</button></p>
      <details class="others"><summary>Why not the other ${others.length === 2 ? 'two' : 'three'}?</summary><div class="options">${others.map(row).join('')}</div></details></div>`;
}
function progressBar(list, current) {
    return `<div class="progress" role="img" aria-label="Case ${list.findIndex(q => q.id === current) + 1} of ${list.length}">${list.map(q => { const a = state.answers[q.id]; return `<i class="${q.id === current && shown !== q.id ? 'now' : a ? (a.option === q.correctAnswer ? 'ok' : 'no') : ''}"></i>`; }).join('')}</div>`;
}
// The set of cases a page plays: #round-1 to #round-5, or #trader for the optional round.
const casesAt = hash => (hash === 'trader' ? quiz.extra : quiz.modules[+hash.replace('round-', '') - 1]);
const locked = (title, focus) => show(`<div class="wrap narrow page stack"><h1>${esc(title)}</h1><p>This is an optional extra. It opens when you have finished the main training.</p>${nextRow()}</div>`, focus);
function round(hash, focus) {
    const m = casesAt(hash), extra = m === quiz.extra;
    if (!m) return home();
    if (extra && !extraOpen()) return locked(m.title, focus);
    const q = m.questions.find(x => x.id === shown) || m.questions.find(x => !state.answers[x.id]);
    if (q) return show(caseView(q, { heading: `${m.title}: case ${m.questions.indexOf(q) + 1} of ${m.questions.length}`, progress: progressBar(m.questions, q.id) }), focus);
    const s = E.summarise(m.questions, state.answers);
    show(`<div class="wrap narrow page"><h1>${esc(m.title)}: ${s.right} of ${s.done} right</h1>
      <div class="stats"><div><b class="num">${signed(s.points)}</b><span>points, out of a possible ${E.maxPoints(m.questions)}</span></div>
      <div><b class="num">${pct(s.accuracy)}</b><span>right</span></div>
      </div>${certaintyBars(s.byLevel)}
      <p class="soft" style="margin-top:10px">Six cases are too few to judge how well your confidence matches your results. ${extra ? 'This round doesn\'t change your score or your certificate.' : 'Your report adds all the rounds together.'}</p>
      <section class="block"><h2>What to remember</h2>${m.questions.map(x => { const ok = state.answers[x.id].option === x.correctAnswer; return `<details><summary><span>${ok ? '<span class="verdict ok">Right.</span>' : '<span class="verdict no">Missed.</span>'} ${esc(x.takeaway)}</span></summary><div><p>${esc(x.text).replace(/\n+/g, '<br>')}</p><p><b>Best answer: ${esc(x.options.find(o => o.id === x.correctAnswer).text)}.</b> ${esc(x.options.find(o => o.id === x.correctAnswer).feedback)}</p></div></details>`; }).join('')}</section>
      ${nextRow(undefined, extra)}</div>`, focus);
}
function review(focus) {
    const left = missed(), q = questions.find(x => x.id === reviewId) || left[0];
    if (!q) return show(`<div class="wrap narrow page stack"><h1>No missed cases left</h1><p>Cases you get wrong come back here until you get them right. Practice here doesn't change your score.</p><p class="row">${remaining().done ? '<a class="btn" href="#certificate">Get your certificate</a>' : ''}<a class="btn quiet" href="#home">Back to training</a></p></div>`, focus);
    reviewId = q.id;
    show(caseView(q, { heading: `Second look: ${plural(left.length, 'case')} to clear`, progress: '', review: true }), focus);
}

/* ---------- range tests ---------- */
function ranges(set, focus, error) {
    const items = quiz.rangeTests[set], first = set === 'A';
    if (state.submitted[set]) {
        const hits = rangeResult(set), before = rangeResult('A');
        return show(`<div class="wrap narrow page"><h1>${hits} of 10 answers fell inside your ranges</h1>
          <p style="margin-top:14px">${hits >= 9 ? 'That is what well-judged 90% ranges should do. Very wide ranges would do it too, so aim for wide enough but no wider.' : hits >= 7 ? 'Truly 90% sure ranges catch nine on average, and seven or eight is within luck of that. If anything, lean wider.' : 'Truly 90% sure ranges catch nine on average, and would do this badly only about 1 time in 80. So yours were almost certainly too narrow. Psychologists call this overprecision.'}${!first && before !== null ? ` You caught ${before} the first time. The questions differ, so a change of two or three can be luck.` : ''}</p>
          ${hits < 9 ? '<p class="soft small" style="margin-top:10px">You are in good company. Finance chiefs gave ranges for the S&amp;P 500 that they were 80% sure of, and the result landed inside only 36% of the time (Ben-David, Graham and Harvey, 2013).</p>' : ''}
          <ol class="ranges">${items.map(it => { const [lo, hi] = state.ranges[it.id], ok = E.rangeHit(it, [lo, hi]); const a = Math.min(lo, it.answer), b = Math.max(hi, it.answer), pad = (b - a) * 0.08 || 1, x = v => ((v - a + pad) / (b - a + 2 * pad)) * 100; return `<li><h2>${esc(it.text)}</h2><div class="scale" role="img" aria-label="Your range ${lo} to ${hi}; the answer is ${it.answer}"><i style="left:${x(lo)}%;width:${x(hi) - x(lo)}%"></i><u style="left:${x(it.answer)}%"></u></div><p><span class="verdict ${ok ? 'ok' : 'no'}">${ok ? 'Inside.' : 'Outside.'}</span> The answer is <b>${it.answer.toLocaleString('en-US')}${it.unit === '%' ? '%' : ' ' + esc(it.unit)}</b>. You said ${lo.toLocaleString('en-US')} to ${hi.toLocaleString('en-US')}.</p><p class="soft small">${esc(it.explain)} Source: ${esc(it.source)}.</p></li>`; }).join('')}</ol>
          ${nextRow()}</div>`, focus);
    }
    show(`<div class="wrap narrow page"><h1>${first ? 'How sure is 90% sure?' : 'Range test, second time'}</h1>
      <p style="margin-top:14px">For each question, give a low and a high number so that you are <b>90% sure the answer lies between them</b>. You aren't expected to know the answers, so don't look them up. If you have no idea, go very wide. The aim is to be right nine times out of ten.</p>
      ${first ? '' : '<p style="margin-top:10px">If you caught fewer than nine last time, make your ranges wider than feels natural.</p>'}
      <form data-do="ranges" data-set="${set}" novalidate><ol class="ranges">${items.map(it => { const [lo, hi] = state.ranges[it.id] || ['', '']; const bad = error?.ids.includes(it.id); return `<li><h2>${esc(it.text)}</h2><div class="pair"><div><label for="${it.id}-lo">Low</label><input id="${it.id}-lo" inputmode="decimal" autocomplete="off" value="${esc(lo)}" ${bad ? 'aria-invalid="true"' : ''}></div><div><label for="${it.id}-hi">High</label><input id="${it.id}-hi" inputmode="decimal" autocomplete="off" value="${esc(hi)}" ${bad ? 'aria-invalid="true"' : ''}></div><span>${esc(it.unit)}</span></div>${bad ? '<p class="error small" style="margin-top:8px">Needs a low and a high number, with the low one first.</p>' : ''}</li>`; }).join('')}</ol>
      <p class="error" role="alert" style="margin-top:16px">${error ? esc(error.message) : ''}</p>
      <p style="margin-top:10px"><button class="btn">See how you did</button></p></form></div>`, focus);
}
function submitRanges(set) {
    const bad = quiz.rangeTests[set].filter(it => { const [lo, hi] = (state.ranges[it.id] || []).map(E.parseNumber); return lo == null || hi == null || lo > hi; }).map(it => it.id);
    if (bad.length) {
        ranges(set, false, { ids: bad, message: `${plural(bad.length, 'question')} still ${bad.length === 1 ? 'needs' : 'need'} a low and a high number, with the low one first.` });
        return document.getElementById(bad[0] + '-lo').focus();
    }
    quiz.rangeTests[set].forEach(it => { state.ranges[it.id] = state.ranges[it.id].map(E.parseNumber); });
    state.submitted[set] = true; save(); ranges(set, true);
}

/* ---------- trading desk ---------- */
let market = null, marketSeed = null;
const deskMarket = () => { if (marketSeed !== state.desk.seed) { marketSeed = state.desk.seed; market = E.makeMarket(marketSeed); } return market; };
function spark(prices, cost, label, n = E.MARKET.quarters) {
    const W = 260, H = 76, lo = Math.min(...prices, cost ?? Infinity), hi = Math.max(...prices, cost ?? -Infinity), pad = Math.max(4, (hi - lo) * 0.08);
    const x = i => (i / n) * (W - 8) + 2, y = v => H - 6 - ((v - lo + pad) / (hi - lo + 2 * pad)) * (H - 12);
    const pts = prices.map((p, i) => `${x(i).toFixed(1)},${y(p).toFixed(1)}`);
    return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${esc(label)}">
      ${cost == null ? '' : `<line x1="0" x2="${W}" y1="${y(cost)}" y2="${y(cost)}" stroke="var(--soft)" stroke-width="1.5" stroke-dasharray="4 4" vector-effect="non-scaling-stroke"/>`}
      <polyline points="${pts.join(' ')}" fill="none" stroke="var(--blue)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>`;
}
const arrows = prices => prices.slice(1).map((p, i) => (p > prices[i] ? '▲' : '▽')).join('');
function desk(focus) {
    if (!state.desk) return show(`<div class="wrap narrow page stack"><h1>Trading desk</h1>
      <p>You run a ${usd(E.replay(E.makeMarket('rules'), [], 0).value)} portfolio: ${usd(E.MARKET.startShares * E.MARKET.startPrice)} in each of six shares, and ${usd(E.MARKET.startCash)} in cash. You have ${E.MARKET.quarters} quarters to grow it.</p>
      <h2>The rules of this market</h2>
      <ul style="padding-left:20px"><li>Each share has a <b>fixed</b> chance of rising each quarter. One has a 70% chance, one 60%, two 50%, one 40% and one 30%.</li>
      <li>You aren't told which is which, and the chances never change.</li>
      <li>Moves are 3%, 6% or 9%. The size is random and tells you nothing.</li>
      <li>Your own trades don't move prices. There are no fees or taxes, and cash earns nothing.</li></ul>
      <p>Trade as much or as little as you like. At the end you see each share's true chance, and what your trades say about you.</p>
      <p><button class="btn" data-do="desk-start">Open the market</button></p></div>`, focus);
    const m = deskMarket(), { t, trades } = state.desk, end = t >= E.MARKET.quarters, r = E.replay(m, trades, t);
    if (end) return deskReport(m, r, focus);
    show(`<div class="wrap page" style="padding-top:12px"><h1 style="font-size:24px;padding-block:8px">Trading desk</h1>
      <div class="desk-top"><dl><div><dt>Quarter</dt><dd class="num">${t} of ${E.MARKET.quarters}</dd></div><div><dt>Portfolio</dt><dd class="num">${usd(r.value)}</dd></div><div><dt>Cash</dt><dd class="num">${usd(r.cash)}</dd></div></dl>
        <div class="row"><button class="btn quiet" id="undo" data-do="undo" ${trades.some(x => x.t === t) ? '' : 'disabled'}>Undo</button><button class="btn" id="advance" data-do="advance">${t === E.MARKET.quarters - 1 ? 'Finish' : 'Next quarter'}</button></div></div>
      ${t === 0 ? '<p class="soft" style="margin-top:14px">Nothing has moved yet. Go to the next quarter to see the first prices. The dashed line on each chart is the price you paid.</p>' : ''}
      <div class="shares">${E.MARKET.names.map((name, s) => {
        const p = m.prices[s].slice(0, t + 1), now = p[t], held = r.shares[s] > 1e-9, gain = held ? now / r.cost[s] - 1 : 0, ch = t ? now / p[t - 1] - 1 : 0, ups = p.slice(1).filter((x, i) => x > p[i]).length;
        return `<article class="share"><header><h2>${name}</h2><span><span class="price">$${now.toFixed(2)}</span> ${t ? `<span class="small ${ch > 0 ? 'up' : 'down'}">${ch > 0 ? '▲' : '▽'} ${pct(Math.abs(ch))}</span>` : ''}</span></header>
          ${spark(p, held ? r.cost[s] : null, `${name}: rose in ${ups} of ${t} quarters, now $${now.toFixed(2)}`)}
          <p class="steps" aria-hidden="true">${arrows(p)}</p>
          <p class="small">${held ? `You hold <b>${usd(r.shares[s] * now)}</b>${Math.abs(gain) < 0.0005 ? ', level with what you paid' : `, <span class="${gain > 0 ? 'up' : 'down'}">${gain > 0 ? 'up' : 'down'} ${(Math.abs(gain) * 100).toFixed(1)}%</span> on what you paid`}` : '<span class="soft">You hold none</span>'}</p>
          <div class="acts"><button id="buy-${s}" data-do="trade" data-side="buy" data-s="${s}" ${r.cash < 1 ? 'disabled' : ''} aria-label="Buy ${usd(Math.min(E.MARKET.lot, r.cash))} of ${name}">Buy ${usd(Math.min(E.MARKET.lot, r.cash))}</button><button id="half-${s}" data-do="trade" data-side="half" data-s="${s}" ${held ? '' : 'disabled'} aria-label="Sell half of ${name}">Sell half</button><button id="all-${s}" data-do="trade" data-side="all" data-s="${s}" ${held ? '' : 'disabled'} aria-label="Sell all ${name}">Sell all</button></div></article>`;
    }).join('')}</div></div>`, focus);
}
const dispositionText = d => ({
    'never sold': ['You never sold', 'So there is no selling pattern to measure. In this market a share that kept falling was probably a weak one, and selling some of those would have helped on average.'],
    'too few': ['Too few sales to show a pattern', 'You sold, but held too few winners and losers on those dates to compare fairly. That can happen when you trade well: someone who quickly moves into the strongest share has little left to sell.'],
    winners: ['You sold winners more readily than losers', 'This is the pattern called the disposition effect. If you were trimming to keep your holdings even, that is a different reason, but in this market it had the same cost: a share that has risen often is probably one of the good ones.'],
    losers: ['You sold losers more readily than winners', 'Most investors do the opposite. In this market, falling often really was evidence of a weak share, so letting go of losers helped on average.'],
    unclear: ['No clear pattern in what you sold', 'The gap between your winners and losers is small enough to be chance over 16 quarters.']
}[d.verdict]);
const winLose = d => `<div class="bars"><div><span>Winners you sold</span>${bar(d.pgr)}<b class="num">${pct(d.pgr)}</b></div><div><span>Losers you sold</span>${bar(d.plr)}<b class="num">${pct(d.plr)}</b></div></div><p class="soft small" style="margin-top:12px">Out of every winner and loser you held on the dates you sold something, adapted from Odean (1998). The investors he studied sold 14.8% of winners and 9.8% of losers. That pools thousands of accounts, so don't compare yourself with it too closely.</p>`;
function deskReport(m, r, focus) {
    const y = E.yardsticks(m), typical = E.TYPICAL, d = E.disposition(r.count), [title, text] = dispositionText(d), top = Math.max(r.value, y.hold, y.follow);
    const order = m.chances.map((c, s) => s).sort((a, b) => m.chances[b] - m.chances[a]);
    show(`<div class="wrap page"><h1>${title}</h1><p style="margin-top:14px;max-width:66ch">${text}</p>
      ${d.enough ? winLose(d) : ''}
      <section class="block"><h2>You finished with ${usd(r.value)}</h2>
      <div class="bars"><div><span>You</span>${bar(r.value / top)}<b class="num">${usd(r.value)}</b></div><div><span>Never trading</span>${bar(y.hold / top)}<b class="num">${usd(y.hold)}</b></div><div><span>Following the evidence</span>${bar(y.follow / top)}<b class="num">${usd(y.follow)}</b></div></div>
      <p class="soft small" style="margin-top:12px;max-width:72ch">"Following the evidence" moves everything into whichever share has risen most often so far. Holding one share is right on average only because you know this market's rules; with real money it is a risk few people should take. In a single market luck matters a lot. Across 2,000 simulated markets it averages ${usd(typical.follow)}, and never trading averages ${usd(typical.hold)}.</p></section>
      <section class="block"><h2>What each share really was</h2><div class="shares">${order.map(s => `<article class="share"><header><h3>${E.MARKET.names[s]}</h3><b>${pct(m.chances[s])} chance to rise</b></header>${spark(m.prices[s], null, `${E.MARKET.names[s]} price path`)}<p class="small">${r.shares[s] > 1e-9 ? `You ended with ${usd(r.shares[s] * m.prices[s].at(-1))} in it` : 'You ended with none'}</p></article>`).join('')}</div></section>
      <section class="block" style="max-width:70ch"><h2>What carries over to real markets</h2><p style="margin-top:10px">Not "buy whatever went up". In this game past rises were reliable evidence because the chances were fixed. Real shares come with no such promise. What carries over is that what you paid doesn't change what a share does next. Outside tax, it shouldn't decide what you sell.</p></section>
      ${nextRow('<button class="btn quiet" data-do="desk-again">Play a different market</button>')}
      <p class="soft small" style="margin-top:10px">Your report keeps your first result.</p></div>`, focus);
}

/* ---------- the sizing game ---------- */
let stake = null;   // the size chosen for the next flip
const openCoin = (suffix = '') => { stake = null; state.sizing = { seed: (state.className || randomId()) + suffix, stakes: [] }; save(); sizing(true); };
function sizing(focus) {
    if (!extraOpen()) return locked('The sizing game', focus);
    const { chance, flips: total, start } = E.COIN;
    if (!state.sizing) return show(`<div class="wrap narrow page stack"><h1>The sizing game</h1>
      <p>You have ${usd(start)} and a coin that lands heads ${pct(chance)} of the time. You always bet on heads, so every bet is in your favour.</p>
      <h2>The rules</h2>
      <ul style="padding-left:20px"><li>There are ${total} flips. Before each one, choose how much of your money to stake.</li>
      <li>Heads wins the amount you staked. Tails loses it.</li>
      <li>The coin has no memory. Its odds are the same on every flip.</li>
      <li>If you fall below ${usd(E.COIN.bust)}, the game is over.</li></ul>
      <p>Try to finish with as much as you can.</p>
      <p><button class="btn" data-do="coin-start">Start</button></p></div>`, focus);
    const { seed, stakes } = state.sizing, flips = E.makeFlips(seed), r = E.playCoin(flips, stakes), n = stakes.length;
    if (r.over) return sizingReport(flips, stakes, r, focus);
    const won = flips[n - 1], change = n ? Math.abs(r.value - r.path[n - 1]) : 0;
    show(`<div class="wrap narrow page" style="padding-top:12px"><h1 style="font-size:24px;padding-block:8px">The sizing game</h1>
      <div class="desk-top"><dl><div><dt>Flip</dt><dd class="num">${n + 1} of ${total}</dd></div><div><dt>Your money</dt><dd class="num">${cash(r.value)}</dd></div></dl></div>
      <p id="last-flip" style="margin-top:14px;min-height:28px">${n ? `<b class="${won ? 'up' : 'down'}">${won ? '▲ Heads.' : '▽ Tails.'}</b> You ${won ? 'won' : 'lost'} ${cash(change)}.` : `Heads comes up ${pct(chance)} of the time.`}</p>
      <div class="share" style="margin-top:10px">${spark(r.path, start, `Your money after ${plural(n, 'flip')}: ${cash(r.value)}. The dashed line is the ${usd(start)} you started with.`, total)}</div>
      <h2 id="stake-h" style="font-size:18px;margin-top:22px">How much do you stake?</h2>
      <div class="stakes" role="group" aria-labelledby="stake-h">${E.COIN.stakes.map(s => `<button id="stake-${s}" data-do="stake" data-stake="${s}" aria-pressed="${stake === s}"><b>${s === 100 ? 'All of it' : s + '%'}</b><small>${cash(r.value * s / 100)}</small></button>`).join('')}</div>
      <p class="row" style="margin-top:18px"><button class="btn" id="flip" data-do="flip" aria-describedby="last-flip" ${stake ? '' : 'disabled'}>Flip the coin</button></p></div>`, focus);
}
function sizingReport(flips, stakes, r, focus) {
    const heads = flips.slice(0, stakes.length).filter(Boolean).length, ended = x => (x < E.COIN.bust ? 'Bust' : cash(x)), first = state.sizingResult;
    show(`<div class="wrap narrow page"><h1>${r.bust ? `You went bust after ${plural(stakes.length, 'flip')}` : `You finished with ${cash(r.value)}`}</h1>
      <p style="margin-top:14px">You staked ${Math.round(r.average)}% of your money on average, and ${heads} of your ${plural(stakes.length, 'flip')} came up heads${r.bust ? '' : ` (${E.COIN.flips * E.COIN.chance} is typical)`}.${r.bust ? ' Every bet was in your favour. The size of the bets did the damage.' : ''}</p>
      ${r.reacted ? `<p style="margin-top:12px">After tails you staked ${Math.round(r.afterLoss)}% on average, and after heads ${Math.round(r.afterWin)}%. The coin doesn't remember, so the last flip was no reason to change the share you stake.</p>` : ''}
      <section class="block"><h2>Same coin, different sizes</h2>
      <p class="soft" style="margin-top:8px">Holding one stake for all ${E.COIN.flips} flips. "Your flips" replays the coin you had. The other columns cover every way the coin could fall: you would beat the middle result about half the time.</p>
      <div class="scroll" tabindex="0" role="region" aria-label="Results by stake"><table class="tight"><thead><tr><th scope="col">Stake</th><th scope="col">Your flips</th><th scope="col">Middle result</th><th scope="col">Lose over half</th></tr></thead>
        <tbody>${E.COIN.stakes.map(s => { const f = E.fixedStake(s); return `<tr><td>${s}%</td><td>${ended(E.playCoin(flips, Array(E.COIN.flips).fill(s)).value)}</td><td>${ended(f.middle)}</td><td>${f.halved > 0.995 ? 'Over 99%' : f.halved < 0.005 ? 'Under 1%' : pct(f.halved)}</td></tr>`; }).join('')}</tbody></table></div></section>
      <section class="block"><h2>What to remember</h2>
      <p style="margin-top:10px">The edge never changed. Only the size did. For this coin, staking 20% of your money each time makes it grow fastest in the long run (Kelly, 1956). Staking less gives up some growth for a much smoother ride. At about 40% or more your money tends to shrink, even though every bet is a good one.</p>
      <p style="margin-top:12px">In a similar game, 28% of 61 finance students and young professionals went bust (Haghani and Dewey, 2016). Theirs allowed any stake, bets on tails and 30 minutes of betting, with winnings capped at $250.</p>
      <p style="margin-top:12px">Real trades are harder. Nobody tells you the odds, and it is easy to think you have an edge when you don't. That is a reason to stake less.</p></section>
      ${nextRow('<button class="btn quiet" data-do="coin-again">Play another coin</button>', true)}
      ${first ? '<p class="soft small" style="margin-top:10px">Your report keeps your first result.</p>' : ''}</div>`, focus);
}

/* ---------- report ---------- */
const TRAP_NOTE = '<p class="soft" style="margin-top:8px;max-width:70ch">Most wrong options were written to match a known bias. Picking one doesn\'t prove you have it: you may have guessed, or read the case differently. Use this as a list of what to revisit.</p>';
function missList(traps) {   // one player's counts are too small for bars: "1 of 1" would look alarming
    return `<dl class="misses">${traps.map(({ id, n, chances }) => `<div><dt><b>${esc(bias(id).name)}</b> <span class="soft">${n} of ${plural(chances, 'case')}</span></dt><dd>${esc(bias(id).antidote)}</dd></div>`).join('')}</dl>`;
}
function trapList(traps) {
    return `<div class="bars">${traps.map(({ id, n, chances }) => `<div><span><b>${esc(bias(id).name)}</b></span>${bar(n / chances)}<span class="num">${n} of ${plural(chances, 'case')}</span><span class="hint">${esc(bias(id).antidote)}</span></div>`).join('')}</div>`;
}
function certaintyBars(byLevel, who = 'you') {
    return `<div class="bars">${Object.entries(byLevel).map(([n, [right, total]]) => `<div><span><b>${E.CERTAINTY[n].label}</b> <span class="soft">(${E.CERTAINTY[n].hint})</span></span>${bar(total ? right / total : 0, n === '1' ? undefined : E.CERTAINTY[n].from)}<span class="num">${total ? `${right} of ${total}` : 'none'}</span></div>`).join('')}</div><p class="soft small" style="margin-top:12px">Bars show how often ${who} were right. The upright mark is the lowest score that makes that level pay off.</p>`;
}
// The market behind the recorded desk result. Null if it was saved before this was tracked and can't be told.
const myMarket = () => { const { desk, deskResult } = state; return deskResult ? deskResult.seed ?? (desk && !/-extra-\d+$/.test(desk.seed) ? desk.seed : null) : desk?.seed; };
const myResult = () => ({ name: state.name.trim(), className: state.className, answers: state.answers, cleared: state.cleared, before: rangeResult('A'), after: rangeResult('B'), desk: state.deskResult && { ...state.deskResult, market: myMarket() }, sizing: state.sizingResult, id: state.id, savedAt: state.savedAt });
const myCode = () => E.encodeResult(questions, myResult(), extras);
// Players in a class see the hand-in form; everyone else can open it.
const handIn = form => state.className ? `<section class="block stack"><h2>Hand in your results</h2>${form}</section><div class="folds"></div>`
    : `<div class="folds"></div><details class="fold"><summary>Taking this with a class? Hand in your results</summary><div class="stack">${form}</div></details>`;
function extraReport() {
    const s = E.summarise(extras, state.answers), g = state.sizingResult;
    return s.done || g ? `<section class="block"><h2>Extra: thinking like a trader</h2>
      ${s.done ? `<p style="margin-top:10px"><b>${s.right} of ${s.done}</b> cases right, ${signed(s.points)} ${Math.abs(s.points) === 1 ? 'point' : 'points'}. These don't count in the score above.</p>` : ''}
      ${g ? `<p style="margin-top:10px">You finished the sizing game with <b>${cash(g.value)}</b>, staking ${g.average}% on average.</p>` : ''}</section>` : '';
}
function report(focus) {
    const { gain, loss } = state.instinct, next = nextStep();
    const s = E.summarise(questions, state.answers), lvl = E.level(quiz.levels, s.points, s.done), up = quiz.levels[quiz.levels.indexOf(lvl) + 1];
    const before = rangeResult('A'), after = rangeResult('B');
    const d = state.deskResult && E.disposition(state.deskResult.count), started = s.done || before !== null || d;
    if (!started) return show(`<div class="wrap narrow page stack"><h1>Your report starts with your first round</h1><p>Finish any part of the training and you will see which biases catch you, whether you are as right as you are sure, and what your trades reveal.</p><p><a class="btn" href="#${next.id}">Start: ${esc(next.title)}</a></p></div>`, focus);
    show(`<div class="wrap page"><h1>${s.done ? esc(lvl.name) : 'Your report'}</h1>
      ${s.done ? `<p style="margin-top:12px">${signed(s.points)} points from ${plural(s.done, 'case')}, first attempts only.${up ? ` ${up.name} starts at ${up.minimumScore}.` : ''} The most possible is ${E.maxPoints(questions)}.</p>
      <div class="stats"><div><b class="num">${s.right} of ${s.done}</b><span>cases right</span></div><div><b class="num">${{ 'too few': 'Too early to say', 'in line': 'In line', 'too sure': 'Too sure', 'less sure': 'Not sure enough' }[s.calibration]}</b><span>${s.calibration === 'too few' ? 'your confidence against your results: needs 20 cases' : 'your confidence against your results'}</span></div>${before !== null ? `<div><b class="num">${before}${after !== null ? ` → ${after}` : ''} of 10</b><span>range test${after !== null ? 's, before and after' : ', aiming for 9'}</span></div>` : ''}</div>
      <p><a class="btn" href="#${next.id}">${next.id === 'certificate' ? 'Get your certificate' : `${next.verb}: ${esc(next.title)}`}</a></p>
      <section class="block"><h2>Are you right as often as you are sure?</h2>${certaintyBars(s.byLevel)}${s.calibration === 'less sure' ? '<p style="margin-top:12px">You were right more often than you claimed. That can be modesty, or it can be the −6 putting you off, which is loss aversion at work on you.</p>' : ''}</section>
      <section class="block"><h2>${s.traps.length ? 'Patterns in your missed cases' : 'No missed cases yet'}</h2>${s.traps.length ? TRAP_NOTE + missList(s.traps.slice(0, 5)) : '<p style="margin-top:10px">Every answer so far has been the best one.</p>'}${missed().length && next.id !== 'review' ? `<p style="margin-top:18px"><a class="btn quiet" href="#review">Try again: ${plural(missed().length, 'missed case')}</a></p>` : ''}</section>` : before !== null ? `<p style="margin-top:12px">Range test: ${before} of 10 inside your ranges, aiming for 9.</p>` : ''}
      ${d ? `<section class="block"><h2>${dispositionText(d)[0]}</h2>${d.enough ? winLose(d) : `<p style="margin-top:10px">${dispositionText(d)[1]}</p>`}<p style="margin-top:12px">You finished the trading desk with <b>${usd(state.deskResult.value)}</b>.</p></section>` : ''}
      ${extraReport()}
      ${handIn(`<p>Add your name and send this code to your teacher. It holds your name, class and answers, when you last played, and a random number that tells apart students with the same name. If your teacher issues certificates, finish the training first and give your name as it should appear.</p>
        <div class="fields"><div><label for="name">Your name</label><input id="name" data-field="name" maxlength="80" autocomplete="off" value="${esc(state.name)}"></div><div><label for="class">Class (if you were given one)</label><input id="class" data-field="className" maxlength="30" autocomplete="off" value="${esc(state.className)}"></div></div>
        <p class="code" id="code">${esc(myCode())}</p><p><button class="btn quiet" data-do="copy-code">Copy code</button></p>`)}
      ${gain && loss ? `<details class="fold"><summary>Your opening choices</summary><div><h2>${opening()[0]}</h2>${opening()[1]}</div></details>` : ''}
      <details class="fold"><summary>Field guide: ${Object.keys(quiz.concepts).length} biases explained</summary><div>${Object.values(quiz.concepts).map(c => `<details><summary>${esc(c.name)}</summary><div><p>${esc(c.description)}</p><p><b>Try this:</b> ${esc(c.antidote)}</p></div></details>`).join('')}</div></details>
      <section class="block" id="reset-box"><button class="btn quiet" data-do="reset-ask">Start over</button></section></div>`, focus);
}

/* ---------- teacher ---------- */
let roster = '', rosterIsSample = false;
try { roster = sessionStorage.getItem('bfq-roster') || ''; } catch { /* fine without it */ }
const classLink = c => (/claude/.test(location.hostname) ? PUBLIC_URL : location.origin + location.pathname) + '#class-' + encodeURIComponent(slug(c));
const played = s => (s ? new Date(s * 1000).toLocaleString('sv').slice(0, 16) : '–');   // 2026-12-30 14:05, which spreadsheets read as a date
function rosterRow(r) {
    const s = E.summarise(questions, r.answers), d = r.desk && E.disposition(r.desk.count);
    return [r.name || 'No name', s.done, s.done ? pct(s.accuracy) : '–', s.done ? signed(s.points) : '–', s.done ? signed(Math.round(s.gap * 100)) : '–', r.before ?? '–', r.after ?? '–', d?.enough ? signed(Math.round(d.gap * 100)) : '–', r.desk ? usd(r.desk.value) : '–', played(r.savedAt), r.desk?.market ?? '–'];
}
const COLS = ['Student', 'Cases', 'Right', 'Points', 'Too sure by', 'Range test 1', 'Range test 2', 'Winners minus losers sold', 'Desk value', 'Last played', 'Desk market'];
const EXTRA_COLS = ['Extra cases right', 'Sizing game', 'Average stake', 'Coin'];   // shown only when someone has played the optional round
const TEXT_COLS = new Set(['Student', 'Desk market', 'Coin']);
const didExtra = r => !!r.sizing || extras.some(q => r.answers[q.id]);
function extraRow(r) {
    const s = E.summarise(extras, r.answers), g = r.sizing;
    return [s.done ? s.right : '–', g ? '$' + g.value.toFixed(2) : '–', g ? g.average + '%' : '–', g?.flips ?? '–'];
}
// The class table: what the page shows and what the copy button copies.
function classTable(students) {
    const extra = students.some(didExtra);
    return { cols: extra ? [...COLS, ...EXTRA_COLS] : COLS, rows: students.map(r => (extra ? [...rosterRow(r), ...extraRow(r)] : rosterRow(r))) };
}
// Students who had the same coin, side by side: the same luck at different sizes. No names, so it can go on a screen.
function sizingClass(students) {
    const coins = new Map(); for (const { sizing: g } of students) if (g?.flips) coins.set(g.flips, [...(coins.get(g.flips) ?? []), g]);
    const shared = [...coins].filter(([, list]) => list.length > 1), played = students.filter(r => extras.some(q => r.answers[q.id]));
    if (!shared.length && !played.length) return '';
    return `<section class="block"><h2>Extra: thinking like a trader</h2>
      ${shared.map(([coin, list]) => { const top = Math.max(...list.map(g => g.value)); return `<h3 style="margin-top:18px">Same coin, different sizes: ${esc(coin)}</h3><p class="soft">Each bar is one student's final sum, from the smallest average stake to the largest.</p>
        <div class="bars">${[...list].sort((x, y) => x.average - y.average).map(g => `<div><span>Staked ${g.average}%</span>${bar(top ? g.value / top : 0)}<span class="num">${cash(g.value)}</span></div>`).join('')}</div>`; }).join('')}
      ${played.length ? `<h3 style="margin-top:24px">The five cases with the fewest right answers</h3>${caseList(E.summariseClass(extras, played).hardest)}` : ''}</section>`;
}
// For spreadsheets: numbers it can add up, and names it can't mistake for a formula.
const plainNumber = c => String(c).replace('−', '-').replace(/[+$,]/g, '');
const plainText = c => String(c).replace(/[\s"]+/g, ' ').trim().replace(/^(?=[=+\-@])/, "'");   // a quote mark would hide what follows it
const caseList = list => list.map(({ q, answers: a, share }) => `<details><summary><span>${pct(share)} right: ${esc(q.takeaway)}</span></summary><div><p>${esc(q.text).replace(/\n+/g, '<br>')}</p><div class="bars" style="color:var(--ink)">${E.optionOrder(q).map((o, i) => { const n = a.filter(x => x.option === o.id).length; return `<div><span>${'ABCD'[i]}. ${esc(o.text)}${o.id === q.correctAnswer ? ' <b class="up">(best)</b>' : ''}</span>${bar(n / a.length)}<span class="num">${pct(n / a.length)}</span></div>`; }).join('')}</div></div></details>`).join('');
function classResults() {
    if (!roster.trim()) return '';
    const { students, bad, sameName } = E.decodeResults(questions, roster, extras);
    const warn = bad.length ? `<p class="error">${plural(bad.length, 'code')} could not be read, probably because part was cut off. Ask for ${bad.length === 1 ? 'it' : 'them'} again: ${bad.map(esc).join(', ')}…</p>` : '';
    const twins = sameName.length ? `<p class="note" style="margin-top:14px">More than one playthrough was sent under the name ${sameName.map(n => `<b>${esc(n)}</b>`).join(', ')}. They may be different students, so each one counts. If you know that one is a replay, "Last played" in the table shows which came later: delete its code above and that row goes.</p>` : '';
    if (!students.length) return warn || '<p class="error">No codes found. A code starts with BFQ2.</p>';
    const c = E.summariseClass(questions, students), table = classTable(students);
    return `${warn}${twins}${rosterIsSample ? '<p class="note" style="margin-top:14px">These are made-up students, to show what a class looks like.</p>' : ''}
      <div class="stats"><div><b class="num">${students.length}</b><span>students</span></div><div><b class="num">${c.done ? pct(c.accuracy) : '–'}</b><span>of case answers right</span></div><div><b class="num">${c.before ?? '–'}${c.after !== null ? ` → ${c.after}` : ''}</b><span>range test median, out of 10</span></div><div><b class="num">${c.judged ? `${c.soldWinners} of ${c.judged}` : '–'}</b><span>clearly sold winners more readily than losers</span></div></div>
      ${c.done ? `<section class="block"><h2>Were they right as often as they were sure?</h2>${certaintyBars(c.byLevel, 'they')}</section>
      <section class="block"><h2>Patterns in the class's missed cases</h2><p class="soft">How often a wrong option written to match each bias was chosen, out of the times it was on offer. A guess counts too.</p>${trapList(c.traps.slice(0, 6))}</section>
      <section class="block"><h2>Cases worth discussing</h2><p class="soft">The five with the fewest right answers.</p>${caseList(c.hardest)}</section>` : ''}
      ${sizingClass(students)}
      <section class="block"><h2>Students</h2><div class="scroll" tabindex="0" role="region" aria-label="Student results"><table><thead><tr>${table.cols.map(c => `<th scope="col">${c}</th>`).join('')}</tr></thead><tbody>${table.rows.map(row => `<tr>${row.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
      <p class="soft small" style="margin-top:12px">"Too sure by" is how many percentage points results fell short of the confidence claimed (0 means in line, a minus sign means better than claimed). "Winners minus losers sold" is in percentage points too. For one student, differences below about 15 points are often luck. Compare desk values only where "Desk market" is the same. A student who opened the desk before using your link has a market of their own, with a random name.${students.some(didExtra) ? ' The same goes for "Sizing game" and "Coin".' : ''} A dash means too little to go on.</p>
      <p style="margin-top:14px"><button class="btn quiet" data-do="copy-table">Copy table for a spreadsheet</button></p></section>
      ${issueView(students)}`;
}
function teacher(focus) {
    show(`<div class="wrap page"><h1>Run it with a class</h1>
      <p style="margin-top:14px;max-width:66ch">No accounts and no server. Students play in their own browser and send you a short code. Paste the codes here to see where the class is overconfident and which wrong reasons appeal to them.</p>
      <section class="block stack"><h2>Make a class link</h2><p>Everyone who opens it trades the same market, so results can be compared.</p>
        <div class="fields"><div><label for="new-class">Class name</label><input id="new-class" placeholder="FIN 301" maxlength="30" autocomplete="off"></div></div>
        <p class="code" id="class-link" hidden></p><p><button class="btn" data-do="copy-link" id="copy-link" disabled>Copy link</button></p></section>
      <section class="block stack"><h2>See class results</h2><label for="roster">Paste all the codes here, in any order. Text around them is ignored.</label>
        <textarea id="roster" spellcheck="false" autocomplete="off">${esc(rosterIsSample ? '' : roster)}</textarea>
        <p class="row"><button class="btn quiet" data-do="sample">Show a sample class</button></p></section>
      <div id="class-results">${classResults()}</div>
      <section class="block stack" style="max-width:72ch"><h2>A 75-minute session</h2><ol class="plan">
        <li><b>Before class, 6 minutes.</b> Students open your link, make the two opening choices and take the range test.</li>
        <li><b>Opening, 10 minutes.</b> Ask for a show of hands: who caught nine of ten? Few will have. Compare with the finance chiefs.</li>
        <li><b>Two or three rounds, 20 minutes.</b> Play individually. On average, honest confidence scores best.</li>
        <li><b>Trading desk, 10 minutes.</b> Everyone faces the same six shares.</li>
        <li><b>Debrief, 25 minutes.</b> Paste the codes above. Take the hardest cases first: who chose what, and why did it feel right?</li>
        <li><b>A week later, 6 minutes.</b> Set the second range test and compare it with the first. The questions differ, so look at the class median, not at single students.</li>
        <li><b>Optional, 20 minutes.</b> The extra round opens for students who have finished all eight parts, so leave it until after the second range test. Everyone gets the same coin: compare how much they staked with where they ended up.</li></ol>
        <h2 style="margin-top:28px">What to expect</h2><p>A comparable game with personal feedback cut measured bias by at least 31% straight away and 23% two months later (Morewedge and others, 2015). Evidence that such training changes people's real decisions is still thin (Korteling and others, 2021), so treat this as a start, not a cure.</p>
        <h2 style="margin-top:28px">Before you grade it</h2><p>Codes catch accidental damage, not cheating: a determined student could forge one or replay in a new browser. Use this for participation and discussion, not for exam marks.</p></section></div>`, focus);
}
function sampleClass() {
    const random = E.rng(7), names = Array.from({ length: 12 }, (_, i) => `Student ${i + 1}`), m = E.makeMarket('sample'), n = E.MARKET.quarters;
    const lucky = E.rng(11), flips = E.makeFlips('sample');   // a separate stream, so the main results stay as they were
    return names.map(name => {
        const skill = 0.45 + random() * 0.4, answers = {};
        questions.forEach(q => { const ok = random() < skill; answers[q.id] = { option: ok ? q.correctAnswer : q.options.filter(o => o.id !== q.correctAnswer)[Math.floor(random() * random() * 3)].id, certainty: random() < 0.45 ? 3 : random() < 0.6 ? 2 : 1 }; });
        extras.forEach(q => { answers[q.id] = { option: lucky() < 0.6 ? q.correctAnswer : q.options.filter(o => o.id !== q.correctAnswer)[Math.floor(lucky() * 3)].id, certainty: 1 + Math.floor(lucky() * 3) }; });
        const usual = Math.floor(lucky() * 5), stakes = [];
        while (!E.playCoin(flips, stakes).over) stakes.push(E.COIN.stakes[Math.max(0, usual - (lucky() < 0.3 ? 1 : 0))]);
        const coin = E.playCoin(flips, stakes);
        const trades = [], fond = random() * 0.7;
        for (let t = 1; t < n; t++) { const r = E.replay(m, trades, t); r.shares.forEach((h, s) => { if (h > 0.01 && random() < (m.prices[s][t] > r.cost[s] ? 0.05 + fond * 0.35 : 0.12)) trades.push({ t, s, side: 'sell', shares: h / 2 }); }); }
        const end = E.replay(m, trades, n);
        return E.encodeResult(questions, { name, className: 'sample', answers, cleared: random() < 0.75 ? Object.fromEntries(questions.map(q => [q.id, true])) : {}, before: 2 + Math.floor(random() * 5), after: 5 + Math.floor(random() * 5), desk: { value: end.value, count: end.count }, sizing: { value: Math.round(coin.value * 100) / 100, average: Math.round(coin.average), flips: 'sample' } }, extras);
    }).join('\n');
}

/* ---------- certificates ---------- */
const today = () => { const d = new Date(), two = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`; };
let shape = 'post', issuing = null, preview = null, drawing = 0, timer;   // issuing: the teacher's current choice; preview: the image on screen
const shareable = () => { try { return navigator.canShare?.({ files: [new File(['x'], 'x.png', { type: 'image/png' })] }) && matchMedia('(pointer: coarse)').matches; } catch { return false; } };
const imageBox = id => `<div class="cert" id="${id}"></div>`;
const shapePicker = () => `<div class="row" role="group" aria-label="Image shape">${Object.entries(C.SHAPES).map(([id, s]) => `<button class="btn quiet" data-do="shape" data-shape="${id}" id="shape-${id}" aria-pressed="${shape === id}">${s.label} <span class="soft small">${s.hint}</span></button>`).join('')}</div>`;
function certificate(focus) {
    const left = remaining();
    if (!left.done) {
        const todo = [
            left.before && ['before', 'Take the first range test'], left.open && ['home', `Answer ${plural(left.open, 'more case')}`],
            left.missed && ['review', `Get ${plural(left.missed, 'missed case')} right on a later try`],
            left.desk && ['desk', 'Finish the trading desk'], left.after && ['after', 'Take the second range test']].filter(Boolean);
        return show(`<div class="wrap narrow page stack"><h1>Your certificate: ${plural(todo.length, 'step')} to go</h1>
          <p>It is for finishing the training and correcting your mistakes. Your score doesn't matter, so there is no reason to look answers up.</p>
          <ul class="todo">${todo.map(([id, text]) => `<li><a href="#${id}">${text}</a></li>`).join('')}</ul></div>`, focus);
    }
    show(`<div class="wrap page stack"><h1>Your certificate</h1>
      <div class="fields"><div><label for="cert-name">Name on the certificate</label><input id="cert-name" data-field="name" maxlength="80" autocomplete="name" value="${esc(state.name)}"></div></div>
      ${shapePicker()}${imageBox('cert-image')}
      <p class="row"><button class="btn" data-do="cert-save" id="cert-save" disabled>Download image</button>${shareable() ? '<button class="btn quiet" data-do="cert-share">Share</button>' : ''}</p>
      <section class="block stack" style="max-width:70ch"><h2>Put it on LinkedIn</h2>
        <ol class="plan"><li><b>As a post:</b> start a post, add the image, and say what you learned about your own decisions.</li>
        <li><b>On your profile:</b> <a target="_blank" rel="noopener" href="${esc(C.linkedIn({ date: state.completedOn }, PUBLIC_URL))}">open LinkedIn's certification form</a>. The details are filled in, and you can add the image under Media.</li>
        <li><b>As a banner:</b> choose "Profile banner" above. The words sit to the right, clear of your photo.</li></ol>
        <p class="soft">This shows that you completed the training. It isn't a professional qualification, so describe it as training.</p></section></div>`, focus);
    paint();
}
const mine = () => ({ name: state.name.trim(), date: state.completedOn });
function paint() { clearTimeout(timer); timer = setTimeout(paintNow, 120); }
const dataUrl = blob => new Promise((ok, fail) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = fail; r.readAsDataURL(blob); });
async function paintNow() {
    const teaching = !!document.getElementById('issue-image'), box = document.getElementById(teaching ? 'issue-image' : 'cert-image');
    if (!box) return;
    const cert = teaching ? issued(issuing) : mine(), button = document.getElementById(teaching ? 'issue-save' : 'cert-save'), as = teaching ? 'post' : shape, ticket = ++drawing;
    const need = !cert.name ? 'Type a name to see the certificate.' : teaching && !cert.issuer ? 'Type who is issuing it to see the certificate.' : !cert.date ? 'Choose a date to see the certificate.' : '';
    preview = null; button.disabled = true;
    if (need) { box.innerHTML = `<p class="soft">${need}</p>`; return; }
    const canvas = await C.draw(cert, as), blob = await C.toBlob(canvas);
    // Something newer may be on its way: checked below, once the last slow step is over.
    const img = new Image(); img.alt = `Certificate for ${cert.name}`; img.width = canvas.width / 2; img.height = canvas.height / 2; img.src = await dataUrl(blob);
    if (ticket !== drawing || !box.isConnected) return;
    box.replaceChildren(img); preview = { blob, file: C.fileName(cert, as) }; button.disabled = false;
}
async function download({ blob, file }) {
    if (/claude/.test(location.hostname)) { const d = await window.claude?.use?.('downloads'); if (!d) throw new Error('downloads unavailable'); return d.save({ filename: file, data: blob }); }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file; document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
async function attempt(button, work) {   // run a slow action and say on the button if it failed
    const label = button.textContent; button.disabled = true;
    try { await work(button); button.textContent = label; } catch (e) { if (e?.name !== 'AbortError') { button.textContent = 'That did not work. Press and hold the image to save it'; setTimeout(() => { button.textContent = label; }, 5000); } }
    button.disabled = false;
}
let earned = [], chosen = '', certNames = {}   // chosen and certNames go by student, so they survive a new code being pasted
let issueDate = '';
const issued = i => ({ name: (certNames[earned[i]?.key] ?? earned[i]?.name ?? '').trim(), issuer: state.issuer.trim(), course: state.course.trim(), date: issueDate });
function issueView(students) {
    earned = students.filter(r => r.name.trim() && E.remaining(questions, r).done); issuing = Math.max(0, earned.findIndex(r => r.key === chosen)); issueDate ||= today();
    const waiting = students.length - earned.length;
    const intro = `<h2>Issue certificates</h2><p style="max-width:70ch">For students who gave a name, finished every part and got each missed case right on a later try. Check that each one really did the work: your name is what gives the certificate value.</p>`;
    if (!earned.length) return `<section class="block stack">${intro}<p class="note">No student here has finished yet. When they do, ask them for a new code.</p></section>`;
    setTimeout(paint);
    return `<section class="block stack">${intro}
      <div class="fields"><div><label for="issuer">Issued by</label><input id="issuer" data-field="issuer" maxlength="80" autocomplete="off" placeholder="Your name, or your school if it agrees" value="${esc(state.issuer)}"></div>
        <div><label for="course">Course (optional)</label><input id="course" data-field="course" maxlength="60" autocomplete="off" value="${esc(state.course)}"></div>
        <div><label for="issue-date">Date</label><input id="issue-date" type="date" value="${issueDate}"></div></div>
      <div class="fields"><div><label for="issue-who">Student</label><select id="issue-who">${earned.map((r, i) => `<option value="${i}" ${i === issuing ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}</select></div>
        <div><label for="issue-name">Name on the certificate</label><input id="issue-name" maxlength="80" autocomplete="off" value="${esc(issued(issuing).name)}"></div></div>
      ${imageBox('issue-image')}
      <p class="row"><button class="btn" data-do="cert-save" id="issue-save" disabled>Download this one</button><button class="btn quiet" data-do="issue-all" id="issue-all">Download all ${earned.length}</button><button class="btn quiet" data-do="issue-link">Copy LinkedIn link for students</button></p>
      <p class="soft small" style="max-width:72ch">${waiting ? `${plural(waiting, 'student')} not listed: unfinished, or no name given. ` : ''}Send each student their image with the LinkedIn link, which opens LinkedIn's certification form with your details filled in. Your browser may ask before saving several files. Nobody can check these certificates online, so keep your own list of who received one.</p></section>`;
}

/* ---------- routing and events ---------- */
function route(focus = true) {
    let h = ''; try { h = decodeURIComponent(location.hash.slice(1)); } catch { /* a damaged link opens the home screen */ }
    if (!state.completedOn && remaining().done) { state.completedOn = today(); save(); }
    if (h.startsWith('class-')) { state.className = slug(h.slice(6)); if (state.desk && !state.desk.t && !state.desk.trades.length) state.desk = null; if (!state.sizing?.stakes.length) state.sizing = null; save(); history.replaceState(null, '', '#home'); return home(focus); }
    if (h.startsWith('round-') || h === 'trader') return round(h, focus);
    ({ before: () => ranges('A', focus), after: () => ranges('B', focus), desk: () => desk(focus), sizing: () => sizing(focus), review: () => review(focus), report: () => report(focus), teacher: () => teacher(focus), certificate: () => certificate(focus) }[h] || (() => home(focus)))();
}
const redraw = id => { route(false); (id && document.getElementById(id) && !document.getElementById(id).disabled ? document.getElementById(id) : null)?.focus({ preventScroll: true }); };
const settle = () => { save(); route(false); const r = document.getElementById('result'); r.scrollIntoView({ block: 'start' }); r.focus({ preventScroll: true }); };

const openDesk = (suffix = '') => { state.desk = { seed: (state.className || randomId()) + suffix, t: 0, trades: [] }; save(); desk(true); };
const actions = {
    instinct: el => { state.instinct[el.dataset.side] = el.dataset.pick; save(); home(true); },
    'skip-instinct': () => { state.instinct.skipped = true; save(); home(true); },
    pick: (el, e) => {   // no redraw, so the page keeps its place
        pick = el.dataset.id; lastOnce = e.timeStamp;   // the page scrolls, so a double tap could land on a certainty button
        main.querySelectorAll('.option').forEach(o => o.setAttribute('aria-pressed', o === el));
        main.querySelectorAll('.sure button, #check').forEach(b => { b.disabled = false; });
        document.getElementById('sure-hint')?.remove();
        main.querySelector('.sure, #check').scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    },
    answer: el => {
        const m = casesAt(location.hash.slice(1)), q = m.questions.find(x => !state.answers[x.id]);
        state.answers[q.id] = { option: pick, certainty: +el.dataset.certainty }; shown = q.id; settle();
    },
    check: () => { const q = questions.find(x => x.id === reviewId); shown = q.id; if (pick === q.correctAnswer) state.cleared[q.id] = true; settle(); },
    next: () => { if (reviewId === shown) { const left = missed(); reviewId = left[(left.findIndex(q => q.id === shown) + 1) % left.length]?.id ?? null; } shown = pick = null; route(); },
    'desk-start': () => openDesk(),
    'desk-again': () => openDesk(`-extra-${++state.markets}`),
    trade: el => { const o = E.order(deskMarket(), state.desk.trades, state.desk.t, +el.dataset.s, el.dataset.side); if (o) state.desk.trades.push(o); save(); redraw(el.id); },
    undo: () => { state.desk.trades.pop(); save(); redraw('undo'); },
    advance: () => {
        state.desk.t++;
        const done = state.desk.t >= E.MARKET.quarters;
        if (done && !state.deskResult) { const r = E.replay(deskMarket(), state.desk.trades, state.desk.t); state.deskResult = { seed: state.desk.seed, value: Math.round(r.value), count: r.count }; }
        save(); done ? desk(true) : redraw('advance');
    },
    'coin-start': () => openCoin(),
    'coin-again': () => openCoin(`-extra-${++state.coins}`),
    stake: el => { stake = +el.dataset.stake; main.querySelectorAll('[data-do=stake]').forEach(b => b.setAttribute('aria-pressed', b === el)); document.getElementById('flip').disabled = false; },
    flip: () => {
        const { seed, stakes } = state.sizing; stakes.push(stake);
        const r = E.playCoin(E.makeFlips(seed), stakes);
        if (r.over && !state.sizingResult) state.sizingResult = { flips: seed, value: Math.round(r.value * 100) / 100, average: Math.round(r.average) };
        save(); r.over ? sizing(true) : redraw('flip');
    },
    shape: el => { shape = el.dataset.shape; main.querySelectorAll('[data-do=shape]').forEach(b => b.setAttribute('aria-pressed', b === el)); paint(); },
    'cert-save': el => attempt(el, () => download(preview)),
    'cert-share': el => preview && attempt(el, () => navigator.share({ files: [new File([preview.blob], preview.file, { type: 'image/png' })] })),
    'issue-all': el => attempt(el, async () => {
        if (!state.issuer.trim() || !issueDate) return document.getElementById(state.issuer.trim() ? 'issue-date' : 'issuer').focus();
        for (let i = 0; i < earned.length; i++) {
            const cert = issued(i); if (!cert.name) continue;
            el.textContent = `Saving ${i + 1} of ${earned.length}`;
            // The number keeps two students with one name from overwriting each other.
            await download({ blob: await C.toBlob(await C.draw(cert)), file: `${String(i + 1).padStart(2, '0')}-${C.fileName(cert)}` });
            await new Promise(r => setTimeout(r, 300));   // browsers drop downloads that come too fast
        }
    }),
    'issue-link': el => state.issuer.trim() && issueDate ? copy(C.linkedIn({ issuer: state.issuer.trim(), date: issueDate }, PUBLIC_URL), el) : document.getElementById('issuer').focus(),
    'copy-code': el => copy(myCode(), el),
    'copy-link': el => copy(document.getElementById('class-link').textContent, el),
    'copy-table': el => { const { cols, rows } = classTable(E.decodeResults(questions, roster, extras).students); return copy([cols, ...rows.map(row => row.map((c, i) => (TEXT_COLS.has(cols[i]) ? plainText(c) : plainNumber(c))))].map(r => r.join('\t')).join('\n'), el); },
    sample: () => { roster = sampleClass(); rosterIsSample = true; document.getElementById('roster').value = ''; const box = document.getElementById('class-results'); box.innerHTML = classResults(); box.scrollIntoView(); },
    'reset-ask': () => { document.getElementById('reset-box').innerHTML = '<p>This clears all your answers in this browser. There is no undo.</p><p class="row" style="margin-top:12px"><button class="btn" data-do="reset">Clear everything</button><button class="btn quiet" data-do="reset-no">Keep my progress</button></p>'; },
    'reset-no': () => redraw(),
    reset: () => { const { className } = state; state = { ...fresh(), className }; pick = shown = reviewId = null; save(); location.hash = '#home'; }
};
// These redraw the page, so the second half of a double click would land on whatever comes next.
let lastOnce = 0;
// The coin is flipped 40 times in one spot, so its guard is shorter: quick clicks count, a double click doesn't.
const ONCE = new Set(['instinct', 'answer', 'next', 'advance', 'coin-start', 'coin-again', 'flip']);
document.querySelector('.skip').addEventListener('click', e => { e.preventDefault(); main.focus(); });   // the hash belongs to the router
document.addEventListener('click', e => { const el = e.target.closest('button[data-do]'); if (!el || el.disabled) return; if (ONCE.has(el.dataset.do)) { if (e.detail > 1 && e.timeStamp - lastOnce < (el.id === 'flip' ? 200 : 350)) return; lastOnce = e.timeStamp; } actions[el.dataset.do]?.(el, e); });
document.addEventListener('submit', e => { e.preventDefault(); if (e.target.dataset.do === 'ranges') submitRanges(e.target.dataset.set); });
document.addEventListener('input', e => {
    const el = e.target, range = el.id.match(/^([ab]\d+)-(lo|hi)$/);
    if (range) { const pair = state.ranges[range[1]] || ['', '']; pair[range[2] === 'lo' ? 0 : 1] = el.value; state.ranges[range[1]] = pair; save(); }
    else if (el.dataset.field) { state[el.dataset.field] = el.dataset.field === 'className' ? slug(el.value) : el.value; save(); const code = document.getElementById('code'); if (code) code.textContent = myCode(); paint(); }
    else if (el.id === 'issue-who') { issuing = +el.value; chosen = earned[issuing].key; document.getElementById('issue-name').value = issued(issuing).name; paint(); }
    else if (el.id === 'issue-name') { chosen = earned[issuing].key; certNames[chosen] = el.value; paint(); }
    else if (el.id === 'issue-date') { issueDate = el.value; paint(); }
    else if (el.id === 'new-class') { const s = slug(el.value), link = document.getElementById('class-link'); link.hidden = !s; link.textContent = s ? classLink(s) : ''; document.getElementById('copy-link').disabled = !s; }
    else if (el.id === 'roster') { roster = el.value; rosterIsSample = false; try { sessionStorage.setItem('bfq-roster', roster); } catch { /* fine without it */ } document.getElementById('class-results').innerHTML = classResults(); }
});
document.getElementById('theme').addEventListener('click', () => {
    const root = document.documentElement, dark = root.dataset.theme ? root.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
    root.dataset.theme = dark ? 'light' : 'dark';
    try { localStorage.setItem('bfq-theme', root.dataset.theme); } catch { /* fine without it */ }
});
// Another tab has saved: take its progress, or this tab's next save would wipe it.
addEventListener('storage', e => { if (e.key !== KEY) return; load(); pick = shown = reviewId = null; if (location.hash !== '#teacher') route(false); });
addEventListener('hashchange', () => { pick = shown = reviewId = null; route(); });

try {
    const response = await fetch('financial_education_game.json?v=7');
    if (!response.ok) throw new Error('HTTP ' + response.status);
    quiz = await response.json();
    questions = quiz.modules.flatMap(m => m.questions);
    extras = quiz.extra.questions;   // optional: never part of the score, the review or the certificate
    load();
    route(false);
} catch (error) {
    console.error(error);
    main.innerHTML = '<div class="wrap page stack"><h1>The quiz did not load</h1><p>Check your connection and reload the page. If you opened the file directly, run a local server instead: see the README.</p></div>';
}
