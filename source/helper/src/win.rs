use crate::{apps, art};
use base64::{engine::general_purpose::STANDARD as B64, Engine};
use serde_json::{json, Value};
use std::{collections::{hash_map::DefaultHasher, HashMap}, hash::{Hash, Hasher}, io::{BufRead, Write}, sync::{mpsc, Arc, Mutex}, time::{Duration, Instant, SystemTime, UNIX_EPOCH}};
use windows::{
    core::{Interface, Result, RuntimeType, HSTRING, PWSTR},
    ApplicationModel::AppInfo,
    Foundation::{AsyncStatus, IAsyncOperation},
    Media::Control::{
        GlobalSystemMediaTransportControlsSession as Session, GlobalSystemMediaTransportControlsSessionManager as Manager,
        GlobalSystemMediaTransportControlsSessionMediaProperties as Props, GlobalSystemMediaTransportControlsSessionPlaybackStatus as Status,
    },
    Media::MediaPlaybackAutoRepeatMode as Repeat,
    Storage::Streams::DataReader,
    Win32::{
        Foundation::{CloseHandle, E_FAIL},
        Media::Audio::{eRender, Endpoints::IAudioMeterInformation, IAudioSessionControl2, IAudioSessionManager2, IMMDeviceEnumerator, ISimpleAudioVolume, MMDeviceEnumerator, DEVICE_STATE_ACTIVE},
        Storage::Packaging::Appx::GetPackageFamilyName,
        System::{Com::{CoCreateInstance, CLSCTX_ALL}, Threading::{OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32, PROCESS_QUERY_LIMITED_INFORMATION}, WinRT::{RoInitialize, RO_INIT_MULTITHREADED}},
    },
};

const TICKS: i64 = 10_000_000; // 100 ns units in a second
const EPOCH: i64 = 116_444_736_000_000_000; // 1601 -> 1970

fn say(v: Value) { let mut o = std::io::stdout().lock(); if writeln!(o, "{v}").and_then(|_| o.flush()).is_err() { std::process::exit(0); } }

/// A program that hangs must not hang the helper, so every wait has an end.
fn wait<T: RuntimeType + 'static>(op: IAsyncOperation<T>, ms: u64) -> Result<T> {
    let t = Instant::now();
    loop {
        match op.Status()? {
            AsyncStatus::Completed => return op.GetResults(),
            AsyncStatus::Started if t.elapsed() < Duration::from_millis(ms) => std::thread::sleep(Duration::from_millis(3)),
            AsyncStatus::Started => { let _ = op.Cancel(); return Err(E_FAIL.into()); }
            _ => return Err(op.ErrorCode().map(|c| if c.is_err() { c } else { E_FAIL }).unwrap_or(E_FAIL).into()),
        }
    }
}

struct Art { title: String, step: usize, at: Instant, hash: u64 }
#[derive(Default)]
struct Memory { last: String, art: HashMap<String, Art>, names: HashMap<String, (String, String)>, errors: HashMap<String, Instant> }

pub fn run() {
    unsafe { let _ = RoInitialize(RO_INIT_MULTITHREADED); }
    let (tx, rx) = mpsc::channel::<String>();
    std::thread::spawn(move || { for l in std::io::stdin().lock().lines() { match l { Ok(l) => { if tx.send(l).is_err() { break; } } Err(_) => break } } });
    let ids = Arc::new(Mutex::new(Vec::<String>::new()));
    { let ids = ids.clone(); std::thread::spawn(move || levels(&ids)); }
    let (mut man, mut m, mut on, mut quick) = (None::<Manager>, Memory::default(), true, Instant::now());
    loop {
        if man.is_none() {
            match Manager::RequestAsync().and_then(|o| wait(o, 5000)) { Ok(x) => man = Some(x), Err(e) => fail(&mut m, "manager", &e) }
        }
        if let (Some(x), true) = (&man, on) { if let Err(e) = poll(x, &mut m) { fail(&mut m, "poll", &e); man = None; } }
        let pause = if !on { 3_600_000 } else if quick > Instant::now() { 110 } else { 400 };
        match rx.recv_timeout(Duration::from_millis(pause)) {
            Ok(first) => {
                let mut next = Some(first);
                while let Some(l) = next {
                    let (cmd, arg) = l.trim().split_once(' ').unwrap_or((l.trim(), ""));
                    if cmd == "watch" { on = arg == "1"; m.last.clear(); m.art.clear(); }
                    else if cmd == "level" { if let Ok(mut l) = ids.lock() { *l = arg.split('\t').filter(|s| !s.is_empty()).map(String::from).collect(); } }
                    else if !cmd.is_empty() { command(man.as_ref(), cmd, arg); }
                    if cmd != "muted" && cmd != "level" && !arg.starts_with("0 ") { quick = Instant::now() + Duration::from_millis(1800); } // players answer a little later
                    next = rx.try_recv().ok();
                }
            }
            Err(mpsc::RecvTimeoutError::Timeout) => {}
            Err(_) => return,
        }
    }
}

fn fail(m: &mut Memory, what: &str, e: &windows::core::Error) {
    if m.errors.get(what).is_some_and(|t| t.elapsed() < Duration::from_secs(60)) { return; }
    m.errors.insert(what.into(), Instant::now());
    say(json!({"type": "error", "what": what, "text": format!("{e}")}));
}

fn poll(man: &Manager, m: &mut Memory) -> Result<()> {
    let current = man.GetCurrentSession().and_then(|s| s.SourceAppUserModelId()).map(|s| s.to_string()).unwrap_or_default();
    let (list, mut out, mut arts, mut mark) = (man.GetSessions()?, Vec::new(), Vec::new(), String::new());
    for i in 0..list.Size()? {
        let Ok(s) = list.GetAt(i) else { continue };
        let Ok(id) = s.SourceAppUserModelId().map(|s| s.to_string()) else { continue };
        let Ok(p) = s.TryGetMediaPropertiesAsync().and_then(|o| wait(o, 1500)) else { continue };
        let Ok(info) = s.GetPlaybackInfo() else { continue };
        let playing = info.PlaybackStatus().map(|x| x == Status::Playing).unwrap_or(false);
        let can = info.Controls().map(|c| [c.IsNextEnabled().unwrap_or(true), c.IsPreviousEnabled().unwrap_or(true), c.IsPlaybackPositionEnabled().unwrap_or(true), c.IsShuffleEnabled().unwrap_or(false), c.IsRepeatEnabled().unwrap_or(false)]).unwrap_or([true, true, true, false, false]);
        let shuffle = can[3].then(|| shuffled(&s)); // null: the player does not offer it
        let repeat = can[4].then(|| match repeats(&s) { Repeat::Track => "one", Repeat::List => "all", _ => "off" });
        let (key, name) = m.names.entry(id.clone()).or_insert_with(|| { let a = apps::app(&id, || display(&id)); (a.key.into(), a.name) }).clone();
        let (title, artist) = (p.Title().unwrap_or_default().to_string(), p.Artist().unwrap_or_default().to_string());
        let (pos, len, raw) = timeline(&s, playing, info.PlaybackRate().and_then(|r| r.Value()).unwrap_or(1.0));
        let v = json!({"id": id, "app": key, "name": name, "title": title, "artist": artist, "playing": playing, "len": len, "next": can[0], "prev": can[1], "seek": can[2], "shuffle": shuffle, "repeat": repeat});
        mark += &format!("{v}{raw}");
        let mut v = v; v["pos"] = json!(pos); out.push(v);
        arts.push((id, format!("{title}\u{1}{artist}"), p, key == "spotify"));
    }
    mark += &current;
    if mark != m.last { m.last = mark; say(json!({"type": "sessions", "current": current, "list": out})); }
    m.art.retain(|k, _| arts.iter().any(|a| &a.0 == k));
    for (id, title, p, spotify) in arts { picture(m, id, title, &p, spotify); }
    Ok(())
}

fn shuffled(s: &Session) -> bool { s.GetPlaybackInfo().and_then(|i| i.IsShuffleActive()).and_then(|r| r.Value()).unwrap_or(false) }
fn repeats(s: &Session) -> Repeat { s.GetPlaybackInfo().and_then(|i| i.AutoRepeatMode()).and_then(|r| r.Value()).unwrap_or(Repeat::None) }

/// Position now, length in seconds, and a mark that changes when the player reports a new position.
fn timeline(s: &Session, playing: bool, rate: f64) -> (f64, f64, String) {
    let Ok(t) = s.GetTimelineProperties() else { return (0.0, 0.0, String::new()) };
    let g = |r: Result<windows::Foundation::TimeSpan>| r.map(|x| x.Duration).unwrap_or(0);
    let (a, b, p) = (g(t.StartTime()), g(t.EndTime()), g(t.Position()));
    let at = t.LastUpdatedTime().map(|d| d.UniversalTime).unwrap_or(0);
    let now = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| (d.as_nanos() / 100) as i64).unwrap_or(0) + EPOCH;
    let len = (b - a).max(0);
    let mut pos = (p - a).max(0);
    if playing && at > EPOCH && now > at && (now - at) < 12 * 3600 * TICKS { pos += ((now - at) as f64 * rate) as i64; }
    if len > 0 { pos = pos.min(len); }
    (pos as f64 / TICKS as f64, len as f64 / TICKS as f64, format!("{p}/{at}"))
}

fn display(id: &str) -> Option<String> { AppInfo::GetFromAppUserModelId(&HSTRING::from(id)).ok()?.DisplayInfo().ok()?.DisplayName().ok().map(|s| s.to_string()) }

/// Players often send the title first and the right cover a moment later, so look a few times.
fn picture(m: &mut Memory, id: String, title: String, p: &Props, spotify: bool) {
    const AGAIN: [u64; 4] = [500, 1200, 3000, 6000];
    let now = Instant::now();
    let a = m.art.entry(id.clone()).or_insert(Art { title: "\u{2}".into(), step: 0, at: now, hash: 1 });
    if a.title != title { a.title = title; a.step = 0; a.at = now; }
    if a.at > now || a.step > AGAIN.len() { return; }
    a.at = now + Duration::from_millis(*AGAIN.get(a.step).unwrap_or(&0));
    a.step += 1;
    let bytes = read(p).unwrap_or_default();
    if bytes.is_empty() && a.step <= 2 { return; } // maybe not there yet
    let mut h = DefaultHasher::new(); bytes.hash(&mut h);
    let h = if bytes.is_empty() { 0 } else { h.finish() };
    if h == a.hash { return; }
    a.hash = h;
    let data = art::cover(&bytes, spotify).map(|j| B64.encode(j));
    say(json!({"type": "art", "id": id, "data": data}));
}
fn read(p: &Props) -> Result<Vec<u8>> {
    let s = wait(p.Thumbnail()?.OpenReadAsync()?, 1500)?;
    let n = s.Size()?.min(12_000_000) as u32;
    let r = DataReader::CreateDataReader(&s)?;
    let op = r.LoadAsync(n)?;
    let got = wait(op.cast::<IAsyncOperation<u32>>()?, 1500)?;
    let mut b = vec![0u8; got as usize];
    r.ReadBytes(&mut b)?;
    Ok(b)
}

fn command(man: Option<&Manager>, cmd: &str, arg: &str) {
    let (num, id) = if cmd == "seek" || cmd == "vol" { arg.split_once(' ').unwrap_or(("", arg)) } else { ("", arg) };
    if cmd == "vol" {
        let r = volume(id, num.parse().unwrap_or(0));
        return say(json!({"type": "vol", "id": id, "vol": r.map(|x| x.0), "peak": r.map(|x| x.1)}));
    }
    if cmd == "mute" || cmd == "muted" { return say(json!({"type": "mute", "id": id, "muted": mute(id, cmd == "mute"), "asked": cmd == "mute"})); }
    let run = || -> Result<bool> {
        let Some(man) = man else { return Ok(false) };
        let l = man.GetSessions()?;
        for i in 0..l.Size()? {
            let s = l.GetAt(i)?;
            if s.SourceAppUserModelId()?.to_string() != id { continue; }
            return match cmd {
                "toggle" => {
                    let playing = s.GetPlaybackInfo()?.PlaybackStatus()? == Status::Playing;
                    let ok = wait(if playing { s.TryPauseAsync()? } else { s.TryPlayAsync()? }, 2500).unwrap_or(false);
                    if ok { Ok(true) } else { wait(s.TryTogglePlayPauseAsync()?, 2500) }
                }
                "next" => wait(s.TrySkipNextAsync()?, 2500),
                "prev" => wait(s.TrySkipPreviousAsync()?, 2500),
                "seek" => wait(s.TryChangePlaybackPositionAsync((num.parse::<f64>().unwrap_or(0.0) * TICKS as f64) as i64 + s.GetTimelineProperties().and_then(|t| t.StartTime()).map(|t| t.Duration).unwrap_or(0))?, 2500),
                "shuffle" => wait(s.TryChangeShuffleActiveAsync(!shuffled(&s))?, 2500),
                "repeat" => wait(s.TryChangeAutoRepeatModeAsync(match repeats(&s) { Repeat::None => Repeat::List, Repeat::List => Repeat::Track, _ => Repeat::None })?, 2500),
                _ => Ok(false),
            };
        }
        Ok(false)
    };
    say(json!({"type": "done", "cmd": cmd, "id": id, "ok": run().unwrap_or(false)}));
}

/// Ten times a second tells how loud the asked programs are. The list of their sounds is renewed every 2 s.
fn levels(ids: &Mutex<Vec<String>>) {
    unsafe { let _ = RoInitialize(RO_INIT_MULTITHREADED); }
    let (mut had, mut meters, mut at) = (Vec::new(), Vec::<(String, Vec<IAudioMeterInformation>, Option<[f32; 2]>)>::new(), Instant::now());
    loop {
        let want = ids.lock().map(|l| l.clone()).unwrap_or_default();
        if want.is_empty() { meters.clear(); had.clear(); std::thread::sleep(Duration::from_millis(200)); continue; }
        if want != had || at.elapsed() > Duration::from_secs(2) {
            let old = std::mem::take(&mut meters);
            for id in &want {
                let last = old.iter().find(|m| &m.0 == id).map(|m| m.2).unwrap_or(Some([-2.0; 2]));
                meters.push((id.clone(), sounds(id).iter().filter_map(|s| s.0.cast().ok()).collect(), last));
            }
            had = want; at = Instant::now();
        }
        let mut top: Vec<Option<[f32; 2]>> = vec![None; meters.len()];
        for _ in 0..4 {
            for (t, m) in top.iter_mut().zip(&meters) { for x in &m.1 { if let Some(v) = sides(x) { let o = t.unwrap_or([0.0; 2]); *t = Some([o[0].max(v[0]), o[1].max(v[1])]); } } }
            std::thread::sleep(Duration::from_millis(25));
        }
        for (t, m) in top.into_iter().zip(&mut meters) { if t != m.2 { m.2 = t; say(json!({"type": "level", "id": m.0, "v": t.map(|x| x[0].max(x[1])), "l": t.map(|x| x[0]), "r": t.map(|x| x[1])})); } }
    }
}

/// Left and right; a program with one channel gives the same on both sides.
fn sides(m: &IAudioMeterInformation) -> Option<[f32; 2]> { unsafe {
    let n = m.GetMeteringChannelCount().ok()? as usize;
    if n < 2 || n > 32 { return m.GetPeakValue().ok().map(|v| [v; 2]); }
    let mut b = vec![0f32; n];
    m.GetChannelsPeakValues(&mut b).ok()?;
    Some([b[0], b[1]])
} }
/// Every audio session of the program, with its sound level now, 0..1.
fn sounds(id: &str) -> Vec<(ISimpleAudioVolume, f32)> {
    let (exes, family) = (apps::app(id, || None).exes, apps::family(id));
    let mut found: Vec<(ISimpleAudioVolume, f32)> = Vec::new();
    let mut look = || -> Result<()> { unsafe {
        let e: IMMDeviceEnumerator = CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL)?;
        let devices = e.EnumAudioEndpoints(eRender, DEVICE_STATE_ACTIVE)?;
        for d in 0..devices.GetCount()? {
            let Ok(sm) = devices.Item(d).and_then(|d| d.Activate::<IAudioSessionManager2>(CLSCTX_ALL, None)) else { continue };
            let Ok(list) = sm.GetSessionEnumerator() else { continue };
            for i in 0..list.GetCount()? {
                let Ok(c) = list.GetSession(i).and_then(|c| c.cast::<IAudioSessionControl2>()) else { continue };
                let pid = c.GetProcessId().unwrap_or(0);
                if pid == 0 { continue; }
                let (exe, fam) = process(pid);
                if !exes.contains(&exe) && !(family.is_some() && fam == family) { continue; }
                let peak = c.cast::<IAudioMeterInformation>().and_then(|m| m.GetPeakValue()).unwrap_or(-1.0);
                if let Ok(v) = c.cast::<ISimpleAudioVolume>() { found.push((v, peak)); }
            }
        }
        Ok(())
    } };
    let _ = look();
    found
}
/// Muted only when every audio session of the program is. None: the program has no sound now.
fn mute(id: &str, flip: bool) -> Option<bool> {
    let found = sounds(id);
    if found.is_empty() { return None; }
    let all = found.iter().all(|f| unsafe { f.0.GetMute().map(|b| b.as_bool()).unwrap_or(false) });
    if !flip { return Some(all); }
    for (v, _) in &found { unsafe { let _ = v.SetMute(!all, std::ptr::null()); } }
    Some(!all)
}
/// Moves the volume of the program. Gives the new volume, 0..100, and the sound level now.
fn volume(id: &str, delta: i32) -> Option<(i32, f32)> {
    let found = sounds(id);
    let now = found.iter().filter_map(|f| unsafe { f.0.GetMasterVolume().ok() }).fold(None, |a: Option<f32>, b| Some(a.map_or(b, |a| a.max(b))))?;
    let to = ((now * 100.0).round() as i32 + delta).clamp(0, 100);
    if delta != 0 { for (v, _) in &found { unsafe { let _ = v.SetMasterVolume(to as f32 / 100.0, std::ptr::null()); if delta > 0 { let _ = v.SetMute(false, std::ptr::null()); } } } }
    Some((to, found.iter().map(|f| f.1).fold(-1.0, f32::max)))
}
fn process(pid: u32) -> (String, Option<String>) { unsafe {
    let Ok(h) = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid) else { return Default::default() };
    let (mut b, mut n) = ([0u16; 1024], 1024u32);
    let exe = if QueryFullProcessImageNameW(h, PROCESS_NAME_WIN32, PWSTR(b.as_mut_ptr()), &mut n).is_ok() { String::from_utf16_lossy(&b[..n as usize]).rsplit('\\').next().unwrap_or("").to_lowercase() } else { String::new() };
    let mut k = 1024u32;
    let fam = if GetPackageFamilyName(h, &mut k, PWSTR(b.as_mut_ptr())).0 == 0 && k > 1 { Some(String::from_utf16_lossy(&b[..k as usize - 1]).to_lowercase()) } else { None };
    let _ = CloseHandle(h);
    (exe, fam)
} }
