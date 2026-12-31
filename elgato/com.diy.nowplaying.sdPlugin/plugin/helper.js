// Talks to bin/nowplaying.exe, which reads the Windows media sessions. One JSON per line comes back.
'use strict';
const path = require('path');
const { spawn } = require('child_process');
const EXE = path.join(__dirname, '..', 'bin', 'nowplaying.exe');

module.exports = (log, onMessage, onState) => {
    let child = null, wanted = false, fails = 0, timer = null, startedAt = 0;
    function start() {
        clearTimeout(timer); timer = null;
        if (child || !wanted) return;
        let p; startedAt = Date.now();
        try { p = spawn(EXE, [], { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] }); } catch (e) { return gone(null, String(e.message)); }
        child = p;
        let buf = '';
        p.stdout.setEncoding('utf8');
        p.stdout.on('data', (d) => {
            buf += d;
            for (let i; (i = buf.indexOf('\n')) >= 0;) {
                const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
                if (!line) continue;
                let m; try { m = JSON.parse(line); } catch (_) { log('helper line', line.slice(0, 200)); continue; }
                onMessage(m);
            }
        });
        p.stdin.on('error', () => {});
        p.on('error', (e) => gone(p, String(e.message)));
        p.on('exit', (code) => gone(p, 'exit ' + code));
    }
    function gone(p, why) {
        if (p !== child && p) return;
        child = null;
        if (!wanted) return;
        fails = Date.now() - startedAt > 60000 ? 1 : fails + 1;
        log('helper stopped', why, 'times', fails);
        onState(fails);
        clearTimeout(timer);
        timer = setTimeout(start, Math.min(30000, 500 * 2 ** Math.min(fails, 6)));
    }
    return {
        run(on) { // no keys on the page: the helper is closed
            if (on === wanted) return;
            wanted = on;
            if (on) { fails = 0; start(); return; }
            clearTimeout(timer); timer = null;
            const p = child; child = null;
            if (p) { try { p.stdin.end(); } catch (_) {} setTimeout(() => { try { p.kill(); } catch (_) {} }, 3000).unref(); }
        },
        send(line) { if (!child) return false; try { child.stdin.write(line + '\n'); return true; } catch (_) { return false; } }
    };
};
