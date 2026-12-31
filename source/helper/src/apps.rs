//! Which program a Windows media session belongs to.
pub struct App { pub key: &'static str, pub name: String, pub exes: Vec<String> }

const KNOWN: &[(&str, &str, &str, &[&str])] = &[
    ("spotify", "spotify", "Spotify", &["spotify.exe"]),
    ("applemusic", "applemusic", "Apple Music", &["applemusic.exe", "amplibraryagent.exe"]),
    ("itunes", "", "iTunes", &["itunes.exe"]),
    ("deezer", "deezer", "Deezer", &["deezer.exe"]),
    ("msedge", "browser", "Edge", &["msedge.exe"]),
    ("microsoftedge", "browser", "Edge", &["msedge.exe"]),
    ("brave", "browser", "Brave", &["brave.exe"]),
    ("vivaldi", "browser", "Vivaldi", &["vivaldi.exe"]),
    ("opera", "browser", "Opera", &["opera.exe"]),
    ("firefox", "browser", "Firefox", &["firefox.exe"]),
    ("308046b0af4a39cb", "browser", "Firefox", &["firefox.exe"]),
    ("chrome", "browser", "Chrome", &["chrome.exe"]),
    ("chromium", "browser", "Chromium", &["chrome.exe"]),
    ("zunemusic", "", "Media Player", &["microsoft.media.player.exe"]),
    ("vlc", "", "VLC", &["vlc.exe"]),
    ("foobar2000", "", "foobar2000", &["foobar2000.exe"]),
    ("tidal", "", "TIDAL", &["tidal.exe", "tidalplayer.exe"]),
];

pub fn app(id: &str, display: impl Fn() -> Option<String>) -> App {
    let low = id.to_lowercase();
    if let Some(k) = KNOWN.iter().find(|k| low.contains(k.0)) {
        return App { key: k.1, name: k.2.into(), exes: k.3.iter().map(|s| s.to_string()).collect() };
    }
    let file = id.rsplit(['\\', '/']).next().unwrap_or(id);
    let stem = if file.to_lowercase().ends_with(".exe") { &file[..file.len() - 4] } else { file };
    let stem = stem.split('!').next().unwrap_or(stem).split('_').next().unwrap_or(stem);
    let last = stem.rsplit('.').find(|s| !s.is_empty()).unwrap_or(stem);
    App { key: "", name: display().filter(|s| !s.trim().is_empty()).unwrap_or_else(|| last.to_string()), exes: vec![format!("{}.exe", last.to_lowercase())] }
}

/// "Name_hash!App" of a packaged program -> "name_hash", to compare with the package of a process.
pub fn family(id: &str) -> Option<String> { id.split_once('!').map(|(f, _)| f.to_lowercase()).filter(|f| f.contains('_')) }

#[cfg(test)]
mod tests {
    use super::*;
    #[test] fn names() {
        let n = |id| { let a = app(id, || None); (a.key, a.name, a.exes[0].clone()) };
        assert_eq!(n("Spotify.exe"), ("spotify", "Spotify".into(), "spotify.exe".into()));
        assert_eq!(n("SpotifyAB.SpotifyMusic_zpdnekdrzrea0!Spotify").0, "spotify");
        assert_eq!(n("AppleInc.AppleMusicWin_nzyj5cx40ttqa!App").1, "Apple Music");
        assert_eq!(n("com.deezer.deezer-desktop").0, "deezer");
        assert_eq!(n("Chrome._crx_cinhimbnkkghhklpknlkffjgod").1, "Chrome");
        assert_eq!(n("308046B0AF4A39CB").1, "Firefox");
        assert_eq!(n("C:\\Apps\\Winamp.exe"), ("", "Winamp".into(), "winamp.exe".into()));
        assert_eq!(app("X.Y_1!App", || Some("Nice".into())).name, "Nice");
        assert_eq!(family("AppleInc.AppleMusicWin_nzyj5cx40ttqa!App").unwrap(), "appleinc.applemusicwin_nzyj5cx40ttqa");
        assert!(family("Spotify.exe").is_none());
    }
}
