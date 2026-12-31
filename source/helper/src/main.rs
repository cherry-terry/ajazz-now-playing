//! Helper of the Now Playing plugin. Reads what plays from the Windows media sessions and controls it.
//! In, one per line:  watch 1|0 · toggle <id> · next <id> · prev <id> · seek <seconds> <id> · vol <+n|-n> <id>
//!   mute <id> · muted <id> (only asks) · shuffle <id> · repeat <id> · level <id>[TAB<id>...] (empty stops)
//! Out, one JSON per line:  sessions · art · done · vol · mute · level · error.   Ends when stdin closes.
#![cfg_attr(not(windows), allow(dead_code))]
mod apps;
mod art;
#[cfg(windows)]
mod win;

#[cfg(windows)]
fn main() { win::run(); }
#[cfg(not(windows))]
fn main() { eprintln!("Windows only"); }
