// Draws certificates as images. Words and layout only: engine.js decides who has earned one.
import { makeMarket, MARKET } from './engine.js?v=4';

export const SHAPES = {
    post: { label: 'Post or feature', hint: '1200 × 627', w: 1200, h: 627 },
    banner: { label: 'Profile banner', hint: '1584 × 396', w: 1584, h: 396 }
};
export const TITLE = 'Behavioral Finance Training';
const FACE = '"Instrument Sans", "Noto Sans", "Noto Sans Thai", system-ui, sans-serif';

// cert: { name, date: 'YYYY-MM-DD', issuer?, course? }. No issuer means the player made it themselves.
export async function draw(cert, shape = 'post') {
    const { w, h } = SHAPES[shape], wide = shape === 'banner', canvas = document.createElement('canvas'), g = canvas.getContext('2d');
    await Promise.all([document.fonts.load(`700 40px "Instrument Sans"`), document.fonts.load(`400 40px "Instrument Sans"`)]).catch(() => {});
    canvas.width = w * 2; canvas.height = h * 2; g.scale(2, 2);
    g.fillStyle = '#0b1220'; g.fillRect(0, 0, w, h);

    // The backdrop is a market like the one on the trading desk, different for each name.
    const m = makeMarket('certificate ' + cert.name), all = m.prices.flat(), lo = Math.min(...all), hi = Math.max(...all);
    const top = wide ? 40 : 330, bottom = wide ? h - 30 : h - 92, best = m.prices.map(p => p.at(-1)).reduce((b, v, i, a) => (v > a[b] ? i : b), 0);
    const x = i => (i / MARKET.quarters) * (w - 60), y = v => bottom - ((v - lo) / (hi - lo)) * (bottom - top);
    g.lineJoin = g.lineCap = 'round';
    m.prices.forEach((p, s) => {
        if (s === best) return;
        g.beginPath(); p.forEach((v, i) => g.lineTo(x(i), y(v)));
        g.strokeStyle = '#1d3157'; g.lineWidth = 3; g.stroke();
    });
    g.beginPath(); m.prices[best].forEach((v, i) => g.lineTo(x(i), y(v)));
    g.strokeStyle = wide ? '#264884' : '#5b9bfa'; g.lineWidth = 5; g.stroke();
    g.beginPath(); g.arc(x(MARKET.quarters), y(m.prices[best].at(-1)), 10, 0, 7); g.fillStyle = g.strokeStyle; g.fill();

    // LinkedIn lays the profile photo over a banner's lower left, so its words start further right.
    const left = wide ? 560 : 72, room = w - left - 72;
    const say = (text, baseline, size, weight, color, min = 16) => {
        do g.font = `${weight} ${size}px ${FACE}`; while (g.measureText(text).width > room && --size > min);
        g.fillStyle = color; g.fillText(text, left, baseline, room);
    };
    const [Y, M, D] = cert.date.split('-').map(Number);
    const day = new Date(Y, M - 1, D).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
    const by = cert.issuer ? `Issued by ${cert.issuer}${cert.course ? `, ${cert.course}` : ''}` : 'Self-paced online training';
    const line = wide ? [88, 172, 226, 268, 334] : [98, 200, 262, 304, h - 40];
    say(cert.issuer ? 'Certificate' : 'Certificate of completion', line[0], 26, 700, '#8fbaff');
    say(cert.name, line[1], wide ? 72 : 84, 700, '#ffffff');
    say(`completed ${TITLE}`, line[2], wide ? 34 : 38, 700, '#ffffff');
    say('30 investment cases, two range tests and a trading simulation', line[3], 24, 400, '#b9c5d8');
    say(`${by}  ·  ${day}`, line[4], 24, 700, '#ffffff');
    return canvas;
}
export const toBlob = canvas => new Promise((ok, no) => canvas.toBlob(b => (b ? ok(b) : no(new Error('no image'))), 'image/png'));
export const fileName = (cert, shape) => `${cert.name.normalize('NFC').replace(/[^\p{L}\p{M}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '') || 'certificate'}-behavioral-finance${shape === 'banner' ? '-banner' : ''}.png`;
// Opens LinkedIn's own form with the certificate filled in. It never carries the player's name.
export const linkedIn = (cert, url) => 'https://www.linkedin.com/profile/add?' + new URLSearchParams({
    startTask: 'CERTIFICATION_NAME', name: TITLE, organizationName: cert.issuer || 'Behavioral Finance Quiz',
    issueYear: +cert.date.slice(0, 4), issueMonth: +cert.date.slice(5, 7), certUrl: url
});
