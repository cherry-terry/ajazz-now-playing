// Now Playing - shows and controls the music of any program that reports to Windows media controls.
'use strict';

const fs = require('fs');
const path = require('path');
const WebSocket = require('./ulanzi');
const R = require('./render');
const makeHelper = require('./helper');

// ---------- log ----------
const logDir = path.join(__dirname, 'log');
try { fs.mkdirSync(logDir, { recursive: true }); } catch (_) {}
const logFile = path.join(logDir, 'plugin.log');
try { if (fs.statSync(logFile).size > 512 * 1024) fs.unlinkSync(logFile); } catch (_) {}
function log(...a) {
    try { fs.appendFileSync(logFile, `[${new Date().toISOString()}] ${a.map(x => typeof x === 'string' ? x : JSON.stringify(x)).join(' ')}\n`); } catch (_) {}
}
process.on('uncaughtException', e => log('uncaught', String(e && e.stack || e)));
process.on('unhandledRejection', e => log('unhandled', String(e && e.stack || e)));

// ---------- arguments from Stream Dock ----------
const arg = (name) => { const i = process.argv.indexOf(name); return i >= 0 ? process.argv[i + 1] : undefined; };
const port = arg('-port') || process.argv[3];
const pluginUUID = arg('-pluginUUID') || process.argv[5];
const registerEvent = arg('-registerEvent') || process.argv[7];

const PREFIX = 'com.diy.nowplaying.';
const DEFAULTS = { track: { player: '', look: 'cover', hold: 'next' }, play: { player: '' }, prev: { player: '' }, next: { player: '' }, volume: { player: '', step: 5, look: 'vu' },
    back: { player: '' }, forward: { player: '' }, mute: { player: '' }, shuffle: { player: '' }, repeat: { player: '' }, pick: {}, vu: { player: '', look: 'needle', hold: 'next' } };
const LOOKS = { track: ['cover', 'wave', 'full'], vu: ['needle', 'ladder', 'pulse'], volume: ['vu', 'cover', 'stereo', 'tape'] }; // volume: only on the touch strip of Stream Deck +
const PLAYERS = { spotify: 'Spotify', applemusic: 'Apple Music', deezer: 'Deezer', browser: 'Browser' }; // others are pinned by name
const HOLD_MS = 500, SHOW_MS = 1500, TICK_MS = 200, VU_MS = 100, JUMP = 10;

// ---------- state ----------
const contexts = new Map();   // context -> { kind, settings, lastSvg, timer, held, multiDone, deniedUntil, deniedName }
const inspectors = new Map(); // context -> action (open settings windows)
let sessions = [], current = '', lastId = ''; // sessions: what Windows reports, with at = when it came
const arts = new Map();       // session id -> base64 JPEG
const titles = new Map();     // session id -> { key, at }: when the title changed, for the running line
const volumes = new Map();    // session id -> { vol, until, denied }
const logged = new Set();
const mutes = new Map();      // session id -> true, false, or null when the program has no sound now
const levels = new Map();     // session id -> { raw, v, hold, holdAt, hist } for the VU keys
let broken = false, chosen = ''; // chosen: the session picked with the Player key

const helper = makeHelper(log, onHelper, (fails) => { sessions = []; heard = ''; if (fails >= 3) broken = true; drawAll(); broadcast(); });

function onHelper(m) {
    if (m.type === 'sessions') {
        broken = false;
        const now = Date.now();
        sessions = (Array.isArray(m.list) ? m.list : []).map(s => Object.assign({}, s, { at: now }));
        current = m.current || '';
        const ids = new Set(sessions.map(s => s.id)); let fresh = false;
        for (const map of [arts, titles, volumes, mutes, levels]) for (const id of map.keys()) if (!ids.has(id)) map.delete(id);
        for (const s of sessions) {
            const key = s.title + '\n' + s.artist, t = titles.get(s.id);
            if (!t || t.key !== key) titles.set(s.id, { key, at: now });
            if (!logged.has(s.id)) { logged.add(s.id); log('player', s.name, s.id, 'length', s.len > 0, 'next', s.next, 'prev', s.prev); send1('vol 0 ' + s.id); }
            if (!mutes.has(s.id)) { mutes.set(s.id, null); fresh = true; }
        }
        if (fresh) askMute();
        listen(); drawAll(); broadcast();
    } else if (m.type === 'level') {
        const l = level(m.id); l.raw = m.v; l.rawL = m.l; l.rawR = m.r;
        if (m.v === null && !l.told) { l.told = true; log('no sound level of', m.id); }
    } else if (m.type === 'mute') {
        mutes.set(m.id, m.muted);
        if (m.asked) { const w = waiting.findIndex(q => q.cmd === 'mute' && q.id === m.id), q = w >= 0 ? waiting.splice(w, 1)[0] : null; if (q && m.muted === null) deny(q.context, q.name); }
        drawAll();
    } else if (m.type === 'art') {
        if (m.data) arts.set(m.id, m.data); else arts.delete(m.id);
        drawAll();
    } else if (m.type === 'vol') {
        const old = volumes.get(m.id), shown = asked.delete(m.id), v = { vol: m.vol, denied: m.vol === null, until: shown ? Date.now() + SHOW_MS : old && old.vol === m.vol ? old.until : 0 };
        if (!old) log('sound of', m.id, m.vol === null ? 'not found' : 'volume ' + m.vol + ' level ' + m.peak);
        volumes.set(m.id, v);
        drawAll();
    } else if (m.type === 'done') {
        const w = waiting.findIndex(q => q.cmd === m.cmd && q.id === m.id), q = w >= 0 ? waiting.splice(w, 1)[0] : null;
        if (!m.ok) { log('refused', m.cmd, m.id); if (q) deny(q.context, q.name); }
    } else if (m.type === 'error') {
        log('helper', m.what, m.text);
        if (m.what === 'manager') { broken = true; drawAll(); broadcast(); }
    }
}
const send1 = (line) => helper.send(line);
const asked = new Set();  // sessions whose volume a knob is changing
const waiting = [];       // commands sent to the helper: { cmd, id, context, name, at }

const matches = (s, pin) => PLAYERS[pin] ? s.app === pin : s.name === pin;
const pinName = (pin) => PLAYERS[pin] || pin;
function pick(pin) { // the session a key works with
    if (pin) { const l = sessions.filter(s => matches(s, pin)); return l.find(s => s.playing) || l[0] || null; }
    const own = chosen && sessions.find(s => s.id === chosen);
    if (own) return own;
    const cur = sessions.find(s => s.id === current);
    const s = cur && cur.playing ? cur : sessions.find(q => q.playing && q.id === lastId) || sessions.find(q => q.playing) || sessions.find(q => q.id === lastId) || cur || sessions[0] || null;
    if (s) lastId = s.id;
    return s;
}

// ---------- Stream Dock ----------
const ws = new WebSocket(`ws://127.0.0.1:${port}`);
function send(o) { if (ws.readyState === 1) ws.send(JSON.stringify(o)); }
ws.on('open', () => send({ event: registerEvent, uuid: pluginUUID }));
ws.on('error', e => log('socket', String(e.message)));
ws.on('close', () => { helper.run(false); setTimeout(() => process.exit(0), 50); });
ws.on('message', raw => {
    let m; try { m = JSON.parse(raw); } catch (_) { return; }
    const { event, context, action, payload } = m, kind = String(action || '').replace(PREFIX, '');
    switch (event) {
        case 'willAppear':
            if (!DEFAULTS[kind]) return;
            contexts.set(context, { kind, knob: !!(payload && payload.controller === 'Encoder'), settings: clean(kind, payload && payload.settings), lastSvg: null });
            helper.run(true); if (kind === 'mute' || kind === 'volume') askMute(); listen(); draw(context, true);
            break;
        case 'willDisappear': { const c = contexts.get(context); if (c) { clearTimeout(c.timer); clearTimeout(c.turn); } contexts.delete(context); listen(); idle(); break; }
        case 'didReceiveSettings': setSettings(context, payload && payload.settings); break;
        case 'propertyInspectorDidAppear': inspectors.set(context, action); sendState(context, action); break;
        case 'propertyInspectorDidDisappear': inspectors.delete(context); break;
        case 'sendToPlugin':
            if (!payload) return;
            if (payload.type === 'hello') { inspectors.set(context, action); sendState(context, action); }
            else if (payload.type === 'settings') setSettings(context, payload.settings);
            break;
        case 'keyDown': case 'dialDown': pressDown(context, payload || {}); break;
        case 'keyUp': case 'dialUp': pressUp(context, payload || {}); break;
        case 'dialPress': (payload && payload.pressed === false ? pressUp : pressDown)(context, {}); break; // older SDKs
        case 'touchTap': pressDown(context, {}); pressUp(context, {}); break; // the strip works like pressing the dial
        case 'dialRotate': rotate(context, (payload && payload.ticks) || 0); break;
    }
});
let idleTimer = null;
function idle() { // a page switch removes the keys and brings them back at once, so wait a little
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => { if (!contexts.size) { helper.run(false); sessions = []; arts.clear(); titles.clear(); volumes.clear(); mutes.clear(); levels.clear(); heard = ''; asked.clear(); waiting.length = 0; } }, 10000);
}
function clean(kind, s) {
    const c = Object.assign({}, DEFAULTS[kind], s);
    c.player = typeof c.player === 'string' ? c.player : '';
    if (LOOKS[kind] && !LOOKS[kind].includes(c.look)) c.look = LOOKS[kind][0];
    if (DEFAULTS[kind].hold) { if (!['next', 'prev', 'none'].includes(c.hold)) c.hold = 'next'; }
    if (kind === 'volume') c.step = [2, 5, 10].includes(+c.step) ? +c.step : 5;
    return c;
}
function setSettings(context, s) {
    const c = contexts.get(context);
    if (!c || !s) return;
    c.settings = clean(c.kind, s);
    listen();
    draw(context, true);
}

// ---------- presses ----------
function pressDown(context, payload) {
    const c = contexts.get(context);
    if (!c) return;
    if (payload.isInMultiAction) { c.multiDone = true; tap(context, c); return; } // no hold inside a Multi Action
    c.held = false; c.multiDone = false;
    clearTimeout(c.timer);
    if (c.kind === 'pick') c.timer = setTimeout(() => { c.held = true; chosen = ''; listen(); drawAll(); }, HOLD_MS); // back to automatic
    if (c.settings.hold && c.settings.hold !== 'none') c.timer = setTimeout(() => { c.held = true; command(context, c, c.settings.hold); }, HOLD_MS);
}
function pressUp(context, payload) {
    const c = contexts.get(context);
    if (!c) return;
    clearTimeout(c.timer);
    if (c.multiDone) { c.multiDone = false; return; }
    if (payload.isInMultiAction || !c.held) tap(context, c);
}
const COMMAND = { prev: 'prev', next: 'next', mute: 'mute', shuffle: 'shuffle', repeat: 'repeat' };
function tap(context, c) {
    if (c.kind === 'pick') return choose();
    if (c.kind === 'back' || c.kind === 'forward') return jump(context, c, c.kind === 'back' ? -JUMP : JUMP);
    command(context, c, COMMAND[c.kind] || 'toggle');
}
function choose() { // the next open program
    if (!sessions.length) return;
    const now = pick(''), i = sessions.indexOf(now);
    chosen = sessions[chosen ? (i + 1) % sessions.length : sessions.length > 1 ? (i + 1) % sessions.length : i].id;
    listen(); drawAll();
}
const jumps = new Map(); // session id -> { pos, at }: Windows tells the new position late, so quick taps count from here
function jump(context, c, by) {
    const s = pick(c.settings.player), now = Date.now();
    if (!s) return;
    if (s.seek === false || !(s.len > 0)) { deny(context, s.name); return; }
    const j = jumps.get(s.id), from = j && now - j.at < 1500 ? j.pos : s.pos + (s.playing ? (now - s.at) / 1000 : 0);
    const pos = Math.round(Math.max(0, Math.min(s.len - 1, from + by)) * 10) / 10;
    if (!send1(`seek ${pos} ${s.id}`)) return;
    jumps.set(s.id, { pos, at: now });
    remember('seek', s, context);
}
function command(context, c, cmd) {
    const s = pick(c.settings.player);
    if (!s) return;
    if ((cmd === 'next' && s.next === false) || (cmd === 'prev' && s.prev === false) || (cmd === 'shuffle' && s.shuffle === null) || (cmd === 'repeat' && s.repeat === null)) { deny(context, s.name); return; }
    if (send1(cmd + ' ' + s.id)) remember(cmd, s, context);
}
function remember(cmd, s, context) {
    const now = Date.now();
    while (waiting.length && now - waiting[0].at > 10000) waiting.shift();
    waiting.push({ cmd, id: s.id, context, name: s.name, at: now });
}
function deny(context, name) {
    const c = contexts.get(context);
    if (!c) return;
    c.deniedUntil = Date.now() + SHOW_MS; c.deniedName = name;
    draw(context);
}
function rotate(context, ticks) { // quick turns are sent together
    const c = contexts.get(context);
    if (!c || c.kind !== 'volume' || !ticks) return;
    c.ticks = (c.ticks || 0) + ticks;
    if (c.turn) return;
    c.turn = setTimeout(() => {
        const d = Math.max(-100, Math.min(100, c.ticks * c.settings.step)), s = pick(c.settings.player);
        c.turn = null; c.ticks = 0;
        if (s && d && send1(`vol ${d > 0 ? '+' : ''}${d} ${s.id}`)) asked.add(s.id);
    }, 40);
}

// ---------- drawing ----------
function view(s) {
    const now = Date.now(), t = titles.get(s.id), pos = s.pos + (s.playing ? (now - s.at) / 1000 : 0);
    return { title: s.title || s.name, artist: s.artist, art: arts.get(s.id), pos: Math.floor(s.len > 0 ? Math.min(s.len, pos) : pos), len: s.len, paused: !s.playing, t: t ? (now - t.at) / 1000 : 0 };
}
function image(c) {
    const now = Date.now();
    if (c.deniedUntil > now) return R.denied(c.deniedName);
    const pin = c.settings.player, s = pick(pin);
    switch (c.kind) {
        case 'track': {
            if (broken) return R.broken();
            if (!s) return pin ? R.closed(pinName(pin)) : R.none();
            const v = volumes.get(s.id);
            if (v && v.until > now) return v.denied ? R.denied(s.name) : R.volume({ name: s.name, vol: v.vol });
            const o = view(s), size = R.SIZE[c.settings.look];
            if (!size || !R.moving(o.title, size, o.t)) o.t = 0; // the line stands still
            return R.track[c.settings.look](o);
        }
        case 'play': return s ? R.play({ paused: !s.playing }) : R.off('play');
        case 'prev': return s ? R.prev() : R.off('prev');
        case 'next': return s ? R.next() : R.off('next');
        case 'back': return s ? R.back() : R.off('prev');
        case 'forward': return s ? R.forward() : R.off('next');
        case 'mute': return s && typeof mutes.get(s.id) === 'boolean' ? R.mute({ on: mutes.get(s.id) }) : R.idle('speaker', 'Sound');
        case 'shuffle': return s && typeof s.shuffle === 'boolean' ? R.shuffle({ on: s.shuffle }) : R.idle('shuffle', 'Shuffle');
        case 'repeat': return s && s.repeat ? R.repeat({ mode: s.repeat }) : R.idle('repeat', 'Repeat');
        case 'pick': return broken ? R.broken() : s ? R.pick({ name: s.name, n: sessions.length, i: sessions.indexOf(s), auto: s.id !== chosen }) : R.none();
        case 'vu': {
            if (broken) return R.broken();
            if (!s) return pin ? R.closed(pinName(pin)) : R.none();
            const o = Object.assign(view(s), level(s.id));
            if (o.paused || !R.moving(o.title, 20, o.t)) o.t = 0;
            return R.vu[c.settings.look](o);
        }
        case 'volume': return s && volumes.get(s.id) && !volumes.get(s.id).denied ? R.volume({ name: s.name, vol: volumes.get(s.id).vol }) : R.idle('speaker', 'Volume'); // Ulanzi dials show a picture
    }
}
function strip(c, s) {
    if (broken) return R.say('No access to', 'Windows media');
    if (!s) return c.settings.player ? R.say(pinName(c.settings.player), 'Not running') : R.say('Nothing playing');
    const v = volumes.get(s.id), o = Object.assign(view(s), level(s.id)), turn = !!v && v.until > Date.now();
    if (turn && v.denied) return R.say('Not available', 'in ' + s.name);
    return R.wide[c.settings.look](Object.assign(o, { name: s.name, vol: v ? v.vol : null, turn, fresh: o.t < 4 }));
}
const uri = (svg) => 'data:image/svg+xml;base64,' + Buffer.from(svg, 'utf8').toString('base64');
function draw(context, force) {
    const c = contexts.get(context);
    if (!c) return;
    let svg;
    try { svg = image(c); } catch (e) { log('render', String(e && e.stack || e)); return; }
    if (!svg || (!force && svg === c.lastSvg)) return;
    c.lastSvg = svg;
    send(c.knob ? { event: 'setFeedback', context, payload: { strip: uri(svg) } } : { event: 'setImage', context, payload: { target: 0, image: uri(svg) } });
}
// ---------- VU ----------
const live = (c) => c.kind === 'vu' || (c.knob && c.settings.look !== 'cover'); // shows the sound level
function level(id) { let l = levels.get(id); if (!l) levels.set(id, l = { raw: 0, rawL: 0, rawR: 0, v: 0, l: 0, r: 0, hold: 0, holdAt: 0, hist: Array(23).fill(0) }); return l; }
let heard = '';
function listen() { // tells the helper whose sound level the VU keys on the page need
    const ids = [...new Set([...contexts.values()].filter(live).map(c => pick(c.settings.player)).filter(s => s && s.playing).map(s => s.id))].join('\t');
    if (ids !== heard && send1('level ' + ids)) heard = ids;
}
const scale = (raw) => raw > 0 ? Math.max(0, Math.min(1, 1 + 20 * Math.log10(raw) / 36)) : 0; // -36 dB .. 0 dB
setInterval(() => {
    const vus = [...contexts].filter(([, c]) => live(c));
    if (!vus.length) return;
    const now = Date.now(), on = new Set(heard.split('\t'));
    for (const [id, l] of levels) {
        const go = (from, raw) => { const to = on.has(id) ? scale(raw) : 0; return Math.round((to > from ? from + (to - from) * .75 : Math.max(to, from - .1)) * 100) / 100; }; // up fast, down slowly
        l.v = go(l.v, l.raw); l.l = go(l.l, l.rawL); l.r = go(l.r, l.rawR);
        if (l.v >= l.hold) { l.hold = l.v; l.holdAt = now; } else if (now - l.holdAt > 900) l.hold = Math.max(l.v, l.hold - .06);
        if (on.has(id)) l.hist = [...l.hist.slice(1), l.v];
    }
    for (const [ctx] of vus) draw(ctx);
}, VU_MS);
function askMute() { // also the volume for the touch strip; somebody can also mute the program in the Windows mixer
    for (const id of new Set([...contexts.values()].filter(c => c.kind === 'mute').map(c => pick(c.settings.player)).filter(Boolean).map(s => s.id))) send1('muted ' + id);
    for (const id of new Set([...contexts.values()].filter(c => c.kind === 'volume').map(c => pick(c.settings.player)).filter(Boolean).map(s => s.id))) send1('vol 0 ' + id);
}
setInterval(askMute, 2000);
function drawAll() { for (const [ctx, c] of contexts) if (!live(c)) draw(ctx); } // live pictures have their own clock
setInterval(drawAll, TICK_MS); // only a changed picture is sent

// ---------- settings window ----------
const EXAMPLE = { title: 'Night Tram', artist: 'Nova Kai', art: 'sample', pos: 72, len: 204, paused: false, t: 0 };
const VU = { name: 'Spotify', vol: 62, v: .7, l: .7, r: .6, hold: .9, hist: [.3, .6, .4, .8, .5, .2, .4, .7, .5, .9, .2, .5, .8, .4, .6, .9, .5, .3, .7, 1, .6, .4, .7] };
const previews = Object.fromEntries(Object.keys(LOOKS).map(k => [k, Object.fromEntries(LOOKS[k].map(l => [l, uri((k === 'volume' ? R.wide : R[k])[l](Object.assign({}, EXAMPLE, VU)))]))]));
function sendState(context, action) {
    const seen = [...new Set(sessions.map(s => PLAYERS[s.app] ? s.app : s.name))];
    send({ event: 'sendToPropertyInspector', action, context, payload: { type: 'state', previews: previews[action.replace(PREFIX, '')] || {}, broken, players: [...Object.entries(PLAYERS).map(([id, name]) => ({ id, name, open: seen.includes(id) })), ...seen.filter(p => !PLAYERS[p]).map(p => ({ id: p, name: p, open: true }))], now: sessions.map(s => ({ name: s.name, title: R.clean(s.title), playing: !!s.playing })) } });
}
let lastState = '';
function broadcast() {
    if (!inspectors.size) { lastState = ''; return; }
    const k = JSON.stringify([broken, sessions.map(s => [s.name, s.title, s.playing])]);
    if (k === lastState) return;
    lastState = k;
    for (const [ctx, action] of inspectors) sendState(ctx, action);
}
