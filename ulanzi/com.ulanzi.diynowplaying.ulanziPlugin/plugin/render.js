// Now Playing: key faces 144x144. Titles are Inter outlines; letters the font lacks use a system font.
// No rgba(), filters, clipPath or patterns, so every renderer draws the same.
'use strict';
const F = require('./font.js');
const INK = '#000000', GREY = '#c8c9cb', SUB = '#96989d', DIM = '#66686d', DISC = '#242528', YELLOW = '#ffb800', RED = '#ff4b3a';
const n1 = (v) => +v.toFixed(2);
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const clean = (s) => String(s || '').normalize('NFC').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, ' ').replace(/\s+/g, ' ').trim();
const known = (s, f) => { for (const c of s) if (!F[f][c]) return false; return true; };
const guess = (c) => /[\u1100-\u11ff\u2e80-\ua4cf\uac00-\ud7af\uf900-\ufaff\uff00-\uff60\u{1f000}-\u{3ffff}]/u.test(c) ? 1000 : c === ' ' ? 300 : 600;
function width(s, size, f = 'reg') { let w = 0; const own = known(s, f); for (const c of s) w += own ? F[f][c][0] : guess(c); return w * size / 1000; }
function text(s, x, y, size, fill, f = 'reg', anchor = 0) {
    s = String(s);
    if (!known(s, f)) return `<text x="${n1(x)}" y="${n1(y)}" font-family="Segoe UI, Yu Gothic UI, Microsoft YaHei UI, Malgun Gothic, Segoe UI Emoji, sans-serif" font-size="${n1(size * .94)}" font-weight="500" fill="${fill}" text-anchor="${anchor === 1 ? 'end' : anchor ? 'middle' : 'start'}">${esc(s)}</text>`;
    let cx = 0, out = ''; const k = size / 1000; x -= width(s, size, f) * anchor;
    for (const c of s) { const q = F[f][c]; if (q[1]) out += `<path transform="translate(${n1(x + cx * k)} ${n1(y)}) scale(${+k.toFixed(4)} ${-k.toFixed(4)})" d="${q[1]}"/>`; cx += q[0]; }
    return `<g fill="${fill}">${out}</g>`;
}
const rect = (x, y, w, h, fill, r = 0) => `<rect x="${n1(x)}" y="${n1(y)}" width="${n1(Math.max(0, w))}" height="${n1(h)}" rx="${r}" fill="${fill}"/>`;
const circ = (x, y, r, fill) => `<circle cx="${n1(x)}" cy="${y}" r="${r}" fill="${fill}"/>`;
const path = (d, fill) => `<path d="${d}" fill="${fill}"/>`;
const R = 10, corners = path(`M0 0H${R}Q0 0 0 ${R}ZM144 0V${R}Q144 0 ${144 - R} 0ZM144 144H${144 - R}Q144 144 144 ${144 - R}ZM0 144V${144 - R}Q0 144 ${R} 144Z`, INK);
const svg = (body) => `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="144" height="144" viewBox="0 0 144 144">${rect(0, 0, 144, 144, INK)}${body}${corners}</svg>`;
function one(s, size, max) { // one line, cut with …
    s = clean(s); if (width(s, size) <= max) return s;
    const l = [...s]; while (l.length > 1 && width(l.join('') + '…', size) > max) l.pop();
    return l.join('').trimEnd() + '…';
}

function lines(s, size, max) { // two lines at most
    const l = []; let q = '';
    for (const w of clean(s).split(' ')) { const t = q ? q + ' ' + w : w; if (q && width(t, size) > max) { l.push(q); q = w; } else q = t; }
    l.push(q);
    if (l.length > 2) l.splice(1, l.length, l.slice(1).join(' '));
    return l.map(x => one(x, size, max));
}

// Long titles: stand 2 s, run once to the left, stand 6 s, and so on. t = seconds since the title came.
const GAP = 44, SPEED = 26;
const long = (s, size) => width(clean(s), size) > 126;
function marquee(s, y, size, fill, t) {
    s = clean(s); const w = width(s, size);
    if (w <= 126) return text(s, 9, y, size, fill);
    const run = (w + GAP) / SPEED, at = t < 2 ? 0 : (t - 2) % (run + 6), x = 9 - Math.min(at, run) * SPEED;
    return text(s, x, y, size, fill) + text(s, x + w + GAP, y, size, fill);
}
const moving = (s, size, t) => { if (!long(s, size) || t < 2) return false; const run = (width(clean(s), size) + GAP) / SPEED; return (t - 2) % (run + 6) <= run + .3; };

// ---------- parts of the style ----------
const two = (n) => String(n).padStart(2, '0');
const clock = (s) => { s = Math.max(0, Math.floor(s)); const h = Math.floor(s / 3600); return (h ? h + ':' + two(Math.floor(s / 60) % 60) : Math.floor(s / 60)) + ':' + two(s % 60); };
const time = (s, x, y, size, max, a = 0) => { const c = clock(s), w = width(c, size, 'thin'); return text(c, x, y, w > max ? size * max / w : size, '#ffffff', 'thin', a); };
const part = (o) => o.len > 0 ? Math.max(0, Math.min(1, o.pos / o.len)) : 0;
const left = (s, y, size, fill) => text(s, 9, y, size, fill);
const mid = (s, y, size, fill) => text(s, 72, y, size, fill, 'reg', .5);
const glyph = { // drawn around 0,0, about 28 px high
  pause: (c) => rect(-11, -14, 8, 28, c, 1) + rect(3, -14, 8, 28, c, 1),
  play: (c) => path('M-9 -16L16 0L-9 16Z', c),
  next: (c) => path('M-14 -15L8 0L-14 15Z', c) + rect(9, -15, 6, 30, c, 1),
  prev: (c) => path('M14 -15L-8 0L14 15Z', c) + rect(-15, -15, 6, 30, c, 1),
    speaker: (c) => path('M-17 -6H-9L2 -16V16L-9 6H-17Z', c) + `<path d="M8 -7Q13 0 8 7M14 -13Q23 0 14 13" fill="none" stroke="${c}" stroke-width="4" stroke-linecap="round"/>`,
    shuffle: (c) => `<path d="M-18 -9H-10L6 9H12M-18 9H-10L-5 3.500M1 -3.500L6 -9H12" fill="none" stroke="${c}" stroke-width="4.500"/>` + path('M11 -16L21 -9L11 -2ZM11 2L21 9L11 16Z', c),
    repeat: (c) => `<path d="M-16 1V-3Q-16 -10 -9 -10H9M16 -1V3Q16 10 9 10H-9" fill="none" stroke="${c}" stroke-width="4.500"/>` + path('M8 -17L18 -10L8 -3ZM-8 17L-18 10L-8 3Z', c),
  muted: (c) => path('M-17 -6H-9L2 -16V16L-9 6H-17Z', c) + `<path d="M8 -6L20 6M20 -6L8 6" stroke="${c}" stroke-width="4" stroke-linecap="round"/>`,
};
const put = (g, x, y, k, c) => `<g transform="translate(${n1(x)} ${n1(y)}) scale(${n1(k)})">${glyph[g](c)}</g>`;
const note = (x, y, k, c) => `<g transform="translate(${x} ${y}) scale(${k})"><path d="M18 6L46 0V34H40V13L24 16V42H18Z" fill="${c}"/><ellipse cx="15" cy="42" rx="9" ry="7" fill="${c}"/><ellipse cx="37" cy="35" rx="9" ry="7" fill="${c}"/></g>`;
const named = (g, on, name, c) => svg(circ(72, 56, 43, on ? YELLOW : DISC) + put(g, 72, 56, 1.15, c || (on ? INK : '#ffffff')) + mid(name, 130, 20, on ? '#ffffff' : GREY));
const disc = (g, on) => svg(circ(72, 72, 54, on ? YELLOW : DISC) + put(g, 72, 72, 1.35, on ? INK : '#ffffff'));
const button = (o, x, y, r) => circ(x, y, r, YELLOW) + put(o.paused ? 'play' : 'pause', x, y, r / 32, INK);
const head = (x, y0, y1, r, hot) => rect(x - 1.5, y0, 3, y1 - y0, hot) + circ(x, y0, r, hot);

// Cover: o.art is a base64 JPEG 144x144, 'sample' is our own drawing for the settings window.
const SAMPLE = rect(0, 0, 144, 144, '#25306e') + circ(98, 48, 30, '#ffe2b8') + path('M0 92Q36 62 74 88T144 78V144H0Z', '#ff8a5c') + path('M0 118Q40 92 86 114T144 108V144H0Z', '#d94a2b');
function cover(o, x, y, size) {
    if (o.art && o.art !== 'sample') { const u = 'data:image/jpeg;base64,' + o.art; return `<image x="${x}" y="${y}" width="${size}" height="${size}" href="${u}" xlink:href="${u}"/>`; }
    return `<g transform="translate(${x} ${y}) scale(${+(size / 144).toFixed(4)})">${o.art ? SAMPLE : rect(0, 0, 144, 144, '#2b2d31') + note(34, 28, 1.5, SUB)}</g>`;
}
const round = (x, y, s, r) => path(`M${x} ${y}h${r}q${-r} 0 ${-r} ${r}zM${x + s} ${y}v${r}q0 ${-r} ${-r} ${-r}zM${x + s} ${y + s}h${-r}q${r} 0 ${r} ${-r}zM${x} ${y + s}v${-r}q0 ${r} ${r} ${r}z`, INK);
function bars(title) { // a steady pattern made from the title; Windows does not give the shape of a whole track
    let h = 7; for (const c of title) h = (h * 31 + c.codePointAt(0)) % 99991;
    return Array.from({ length: 21 }, (_, i) => { h = (h * 1103 + 377) % 99991; return 8 + Math.round((h % 100) / 100 * 32 * (0.45 + 0.55 * Math.abs(Math.sin(i * 0.7 + 0.6)))); });
}

// ---------- Track ----------
// o = { title, artist, art, pos, len, paused, t }; len 0 = the player gives no length
const SIZE = { cover: 20, wave: 21, full: 0 };
const track = {
    wave(o) {
        const x = 9 + 126 * part(o), hot = o.paused ? SUB : YELLOW, has = o.len > 0;
        const w = bars(clean(o.title)).map((h, i) => { const bx = 9 + i * 6.15; return !has || bx + 1.5 < x ? rect(bx, 74 - h / 2, 3, h, o.paused ? SUB : '#ffffff') : rect(bx, 72, 3, 4, DIM); }).join('');
        return svg(marquee(o.title, 28, SIZE.wave, o.paused ? GREY : '#ffffff', o.t) + w + (has ? rect(x - 5, 48, 10, 54, INK) + head(x, 47, 102, 5, hot) + time(o.pos, 9, 133, 32, 88) : left(one(o.artist, 17, 88), 128, 17, SUB)) + button(o, 119, 121, 16));
    },
    cover(o) {
        const has = o.len > 0, x = 9 + 126 * part(o), hot = o.paused ? SUB : YELLOW; let d = '';
        for (let q = 9; q < 134; q += 6.15) if (q > x + 6) d += rect(q, 104.5, 3, 3, DIM);
        return svg(cover(o, 9, 9, 78) + round(9, 9, 78, 9) + button(o, 116, 28, 19) + (has ? time(o.pos, 138, 86, 21, 47, 1) + rect(9, 104.5, x - 9, 3, o.paused ? SUB : '#ffffff') + d + head(x, 96, 115, 4.5, hot) : text(one(o.artist, 16, 126), 9, 110, 16, SUB)) + marquee(o.title, 135, SIZE.cover, o.paused ? GREY : '#ffffff', o.t));
    },
    full(o) { // the whole key is the cover, the head runs across it
        const has = o.len > 0, x = 7 + 130 * part(o); let d = '';
        for (let q = 9; q < 135; q += 6.15) d += rect(q, 131, 3, 4, q < x ? '#ffffff' : DIM);
        return svg(cover(o, 0, 0, 144) + (has ? rect(0, 122, 144, 22, INK) + d + rect(x - 4, 124, 8, 20, INK) + head(x, 110, 140, 5, o.paused ? SUB : YELLOW) : '') + (o.paused ? circ(72, 60, 29, YELLOW) + put('play', 72, 60, .95, INK) : ''));
    }
};
function volume(o) {
    let s = ''; for (let i = 0; i < 21; i++) { const h = 8 + i * 2; s += rect(9 + i * 6.15, 88 - h, 3, h, o.vol && i / 20 <= o.vol / 100 ? YELLOW : '#45474c'); }
    return svg(left(one(o.name, 19, 126), 28, 19, SUB) + s + text(String(o.vol), 9, 133, 38, '#ffffff', 'thin') + (o.vol ? '' : put('muted', 116, 120, .8, RED)));
}
// ---------- touch strip of Stream Deck +, 200x100 per dial ----------
// o = Track fields + { name, vol, turn, fresh, v, l, r, hold, hist }; vol null = the program has no sound now
const plate = (body) => `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="200" height="100" viewBox="0 0 200 100">${rect(0, 0, 200, 100, INK)}${body}</svg>`;
const loud = (o) => typeof o.vol === 'number' ? String(o.vol) : '';
const both = (o, y) => text(one(o.name, 19, 110), 12, y - 1, 19, SUB) + text(loud(o), 188, y, 28, '#ffffff', 'thin', 1);
const wide = {
    vu(o) { // the needle follows the sound; above it the volume, or the title of a new track
        const at = (d, q) => { const a = d * Math.PI / 180; return n1(100 + Math.sin(a) * q) + ' ' + n1(150 - Math.cos(a) * q); }, v = o.paused ? 0 : o.v; let s = '';
        for (let i = 0; i < 35; i++) { const k = i / 34, d = 46 * (2 * k - 1); s += `<path d="M${at(d, 91)}L${at(d, 109)}" stroke="${o.paused ? '#45474c' : k <= v ? tint(k) : mix('#000000', tint(k), .38)}" stroke-width="2.4"/>`; }
        const d = 46 * (2 * v - 1), l = `<path d="M${at(d, 48)}L${at(d, 116)}"`;
        return plate(s + `${l} stroke="${INK}" stroke-width="10"/>${l} stroke="${o.paused ? SUB : '#ffffff'}" stroke-width="4.5" stroke-linecap="round"/>` +
            (o.paused && !o.turn ? text('Paused', 100, 24, 20, YELLOW, 'reg', .5) : !o.turn && (o.fresh || !loud(o)) ? text(one(o.title, 20, 176), 100, 24, 20, '#ffffff', 'reg', .5) : text(loud(o), 100, 27, 27, '#ffffff', 'thin', .5)));
    },
    cover(o) {
        const v = o.turn ? (o.vol || 0) / 100 : part(o), x = 102 + 88 * v, hot = o.paused ? SUB : YELLOW, l = lines(o.title, 19, 88); let d = '';
        for (let q = 102; q < 189; q += 6) if (q > x + 6) d += rect(q, 86.5, 3, 3, DIM);
        return plate(cover(o, 8, 8, 84) + round(8, 8, 84, 9) + (o.turn ? text(loud(o), 102, 46, 42, '#ffffff', 'thin') + text(one(o.name, 14, 94), 102, 68, 14, SUB) : l.map((q, i) => text(q, 102, 25 + i * 21, 19, o.paused ? GREY : '#ffffff')).join('') + text(one(o.artist, 14, 88), 102, 27 + l.length * 20, 14, SUB)) +
            (o.turn || o.len > 0 ? rect(102, 86.5, x - 102, 3, o.paused ? SUB : '#ffffff') + d + head(x, 78, 97, 4.5, hot) : ''));
    },
    stereo(o) { // left and right channel with a peak mark
        const row = (y, v) => { let s = ''; for (let i = 0; i < 28; i++) { const k = i / 27; s += rect(12 + i * 6.35, y, 4, 17, !o.paused && v > 0 && k <= v ? tint(k) : '#2b2d31'); } return s; };
        const peak = (y) => o.paused || o.hold < .05 ? '' : rect(12 + Math.round(o.hold * 27) * 6.35, y, 4, 17, YELLOW);
        return plate((o.turn ? both(o, 31) : text(one(o.title, 21, 176), 12, 30, 21, o.paused ? GREY : '#ffffff')) + row(48, o.l) + row(71, o.r) + peak(48) + peak(71));
    },
    tape(o) { // the real level of the last seconds runs to the left of the head
        const h = o.hist.slice(-23), hot = o.paused ? SUB : YELLOW; let s = '';
        h.forEach((v, i) => { const q = 4 + v * 44; s += rect(126 - (h.length - i) * 4.9, 64 - q / 2, 2.6, q, o.paused ? SUB : '#ffffff'); });
        for (let i = 0; i < 11; i++) s += rect(134 + i * 4.9, 62, 2.6, 4, DIM);
        return plate(s + head(128.5, 38, 92, 4.5, hot) + (o.turn ? both(o, 27) : text(one(o.title, 19, o.len > 0 ? 112 : 176), 12, 25, 19, o.paused ? GREY : '#ffffff') + (o.len > 0 ? time(o.pos, 188, 25, 21, 58, 1) : '')));
    }
};
const say = (a, b) => plate(text(one(a, 22, 180), 100, 48, 22, '#ffffff', 'reg', .5) + (b ? text(one(b, 17, 180), 100, 74, 17, SUB, 'reg', .5) : ''));

const prev = () => disc('prev'), next = () => disc('next'), play = (o) => disc(o.paused ? 'play' : 'pause', true);
const jump = (s) => svg(circ(72, 72, 54, DISC) + text(s, 72, 88, 42, '#ffffff', 'thin', .5));
const back = () => jump('-10'), forward = () => jump('+10');
const mute = (o) => o.on ? named('muted', false, 'Muted', RED) : named('speaker', false, 'Sound');
const shuffle = (o) => named('shuffle', o.on, 'Shuffle');
const repeat = (o) => named('repeat', o.mode !== 'off', o.mode === 'one' ? 'Repeat 1' : 'Repeat');
const idle = (g, name) => svg(circ(72, 56, 43, '#151618') + put(g, 72, 56, 1.15, '#45474c') + mid(name, 130, 20, DIM)); // not offered by this player
function pick(o) { // which program the keys follow; o = { name, n, i, auto }
    const l = lines(o.name, 28, 126);
    const n = Math.min(o.n, 9); let d = ''; for (let i = 0; i < n; i++) d += circ(13 + i * 14, 124, 4, i === o.i ? YELLOW : DIM);
    return svg(left(o.auto ? 'Auto' : 'Player', 28, 19, SUB) + l.map((s, i) => left(s, 66 + i * 32, 28, '#ffffff')).join('') + d);
}

// ---------- VU, for a small low-resolution key: few thick marks ----------
// o = { title, paused, t, v, hold, hist } v, hold = 0..1, hist = the last levels, newest at the end
const mix = (a, b, t) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('');
const tint = (k) => k < .5 ? mix('#5f86ff', '#e8e8ea', k * 2) : mix('#e8e8ea', '#ffbe3d', k * 2 - 1);
const lit = (o, k) => o.paused ? '#45474c' : k <= o.v ? tint(k) : mix('#000000', tint(k), .3);
const vuTitle = (o) => marquee(o.paused ? 'Paused' : o.title, 135, 20, o.paused ? YELLOW : '#ffffff', o.t);
const vu = {
    needle(o) {
        const at = (d, q) => { const a = d * Math.PI / 180; return n1(72 + Math.sin(a) * q) + ' ' + n1(114 - Math.cos(a) * q); }; let s = '';
        for (let i = 0; i < 15; i++) { const k = i / 14, d = 48 * (2 * k - 1); s += `<path d="M${at(d, 69)}L${at(d, 89)}" stroke="${lit(o, k)}" stroke-width="5"/>`; }
        const d = 48 * (2 * (o.paused ? 0 : o.v) - 1), l = `<path d="M${at(d, 26)}L${at(d, 95)}"`;
        return svg(s + `${l} stroke="${INK}" stroke-width="13"/>${l} stroke="${o.paused ? SUB : '#ffffff'}" stroke-width="6" stroke-linecap="round"/>` + rect(0, 105, 144, 39, INK) + vuTitle(o));
    },
    ladder(o) {
        let s = ''; for (let i = 0; i < 10; i++) { const k = i / 9, y = 98 - i * 10; s += rect(9, y, 126, 7, lit(o, k), 2); if (!o.paused && o.hold > .05 && Math.round(o.hold * 9) === i) s += rect(9, y, 126, 7, '#ffffff', 2); }
        return svg(s + vuTitle(o));
    },
    pulse(o) {
        let s = ''; o.hist.slice(-13).forEach((v, i) => { const h = 6 + 88 * v, x = 9 + i * 10; s += rect(x, 56 - h / 2, 6, h, o.paused ? '#45474c' : i === 12 ? YELLOW : i > 7 ? '#ffffff' : GREY, 3); });
        return svg(s + vuTitle(o));
    }
};
const off = (g) => svg(circ(72, 72, 54, '#151618') + put(g, 72, 72, 1.35, '#45474c'));
const none = () => svg(note(50, 26, .95, SUB) + mid('Nothing', 106, 20, GREY) + mid('playing', 129, 20, GREY));
const denied = (name) => svg(`<path d="M54 32L90 68M90 32L54 68" stroke="${RED}" stroke-width="7" stroke-linecap="round"/>` + mid('Not available', 106, 19, '#ffffff') + mid(one('in ' + name, 17, 126), 129, 17, SUB));
const closed = (name) => svg(left(one(name, 21, 126), 30, 21, GREY) + put('play', 72, 72, 1.1, DIM) + left('Not running', 130, 19, SUB));
const broken = () => svg(mid('No access to', 62, 17, '#ffffff') + mid('Windows media', 86, 17, '#ffffff') + mid('see settings', 116, 16, SUB));

module.exports = { track, volume, prev, next, play, back, forward, mute, shuffle, repeat, idle, pick, vu, wide, say, off, none, denied, closed, broken, clean, moving, SIZE };
