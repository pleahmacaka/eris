use std::sync::Mutex;
use std::sync::atomic::{AtomicBool, Ordering};

use serde::Serialize;
use tauri::AppHandle;

#[derive(Clone, Serialize)]
pub struct MediaStatus {
    pub title: String,
    pub artist: String,
    pub app: String,
    pub source: String,
    pub playing: bool,
    pub art: Option<String>,
}

#[derive(Clone, Serialize)]
pub struct MediaTimeline {
    pub start: f64,
    pub end: f64,
    pub position: f64,
    pub rate: f64,
}

// single flight; overlapping polls would stack 1.5 s waits on the blocking pool
static POLL_IN_FLIGHT: AtomicBool = AtomicBool::new(false);
static LAST_STATUS: Mutex<Option<MediaStatus>> = Mutex::new(None);

#[tauri::command]
pub async fn media_status(app: AppHandle) -> Option<MediaStatus> {
    if POLL_IN_FLIGHT.swap(true, Ordering::Relaxed) {
        return LAST_STATUS.lock().unwrap().clone();
    }

    let status = tauri::async_runtime::spawn_blocking(move || win::status(app))
        .await
        .ok()
        .flatten();

    *LAST_STATUS.lock().unwrap() = status.clone();
    POLL_IN_FLIGHT.store(false, Ordering::Relaxed);

    status
}

#[tauri::command]
pub async fn media_command(action: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || win::command(&action))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn media_timeline() -> Option<MediaTimeline> {
    tauri::async_runtime::spawn_blocking(win::timeline)
        .await
        .ok()
        .flatten()
}

#[tauri::command]
pub async fn media_seek(position: f64) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || win::seek(position))
        .await
        .map_err(|e| e.to_string())?
}

fn app_name(id: &str) -> String {
    if let Some((name, _)) = id
        .rsplit_once('.')
        .filter(|(_, ext)| ext.eq_ignore_ascii_case("exe"))
    {
        return name.to_string();
    }

    let tail = id.rsplit('!').next().unwrap_or(id);
    let package = tail.split('_').next().unwrap_or(tail);
    let name = package.rsplit('.').next().unwrap_or(package);

    let hashed = name.len() >= 8
        && name
            .chars()
            .all(|c| c.is_ascii_hexdigit() && !c.is_ascii_lowercase());

    if hashed {
        return String::new();
    }

    name.to_string()
}

mod win {
    use std::sync::{Mutex, OnceLock};
    use std::thread::sleep;
    use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

    use base64::Engine;
    use tauri::{AppHandle, Emitter};
    use windows::Foundation::TypedEventHandler;
    use windows::Media::Control::{
        GlobalSystemMediaTransportControlsSession as Session,
        GlobalSystemMediaTransportControlsSessionManager as Manager,
        GlobalSystemMediaTransportControlsSessionMediaProperties as Properties,
        GlobalSystemMediaTransportControlsSessionPlaybackStatus as Playback,
    };
    use windows::Storage::Streams::{Buffer, DataReader, InputStreamOptions};

    use super::{MediaStatus, MediaTimeline, app_name};

    struct Bound {
        session: Session,
        properties: i64,
        playback: i64,
    }

    static APP: OnceLock<AppHandle> = OnceLock::new();
    static MANAGER: Mutex<Option<Manager>> = Mutex::new(None);
    static BOUND: Mutex<Option<Bound>> = Mutex::new(None);
    static ART: Mutex<Option<(String, Option<String>)>> = Mutex::new(None);

    const BUDGET: Duration = Duration::from_millis(1500);
    const STEP: Duration = Duration::from_millis(5);

    const TICKS_PER_MS: f64 = 10_000.0;

    const UNIX_EPOCH_TICKS: i64 = 116_444_736_000_000_000;

    // IAsyncOperation::get() waits INFINITE, so a stalled SMTC provider parks the thread for good
    macro_rules! settle {
        ($operation:expr) => {{
            let operation = $operation;
            let deadline = Instant::now() + BUDGET;

            loop {
                match operation.Status().map(|status| status.0) {
                    Ok(0) if Instant::now() < deadline => sleep(STEP),
                    Ok(0) | Err(_) => {
                        let _ = operation.Cancel();

                        break None;
                    }
                    Ok(_) => break operation.GetResults().ok(),
                }
            }
        }};
    }

    fn changed() {
        if let Some(app) = APP.get() {
            let _ = app.emit("media-changed", ());
        }
    }

    fn release(bound: Bound) {
        let _ = bound.session.RemoveMediaPropertiesChanged(bound.properties);
        let _ = bound.session.RemovePlaybackInfoChanged(bound.playback);
    }

    fn bind(manager: &Manager) {
        let current = manager.GetCurrentSession().ok();
        let mut bound = BOUND.lock().unwrap();

        if bound.as_ref().map(|bound| &bound.session) == current.as_ref() {
            return;
        }

        if let Some(old) = bound.take() {
            release(old);
        }

        let Some(session) = current else {
            return;
        };

        let properties = session.MediaPropertiesChanged(&TypedEventHandler::new(|_, _| {
            changed();

            Ok(())
        }));
        let playback = session.PlaybackInfoChanged(&TypedEventHandler::new(|_, _| {
            changed();

            Ok(())
        }));

        if let (Ok(properties), Ok(playback)) = (properties, playback) {
            *bound = Some(Bound {
                session,
                properties,
                playback,
            });
        }
    }

    fn rebind() {
        std::thread::spawn(|| {
            if let Some(manager) = MANAGER.lock().unwrap().clone() {
                bind(&manager);
            }

            changed();
        });
    }

    // the manager owns the change events, so one instance lives for the process instead of one per poll
    fn manager() -> Option<Manager> {
        let mut cached = MANAGER.lock().unwrap();

        if let Some(manager) = cached.as_ref() {
            return Some(manager.clone());
        }

        let manager = settle!(Manager::RequestAsync().ok()?)?;

        manager
            .SessionsChanged(&TypedEventHandler::new(|_, _| {
                rebind();

                Ok(())
            }))
            .ok()?;
        manager
            .CurrentSessionChanged(&TypedEventHandler::new(|_, _| {
                rebind();

                Ok(())
            }))
            .ok()?;

        bind(&manager);
        *cached = Some(manager.clone());

        Some(manager)
    }

    fn forget() {
        *MANAGER.lock().unwrap() = None;

        if let Some(bound) = BOUND.lock().unwrap().take() {
            release(bound);
        }
    }

    pub fn status(app: AppHandle) -> Option<MediaStatus> {
        let _ = APP.set(app);
        let session = session()?;
        let properties = settle!(session.TryGetMediaPropertiesAsync().ok()?)?;
        let title = properties.Title().ok()?.to_string();

        if title.is_empty() {
            return None;
        }

        let source = text(session.SourceAppUserModelId());
        let playback = session
            .GetPlaybackInfo()
            .and_then(|info| info.PlaybackStatus())
            .unwrap_or(Playback::Closed);

        let artist = text(properties.Artist());
        let art = cached_art(&properties, format!("{source}|{title}|{artist}"));

        Some(MediaStatus {
            title,
            artist,
            app: app_name(&source),
            source,
            playing: playback == Playback::Playing,
            art,
        })
    }

    fn cached_art(properties: &Properties, key: String) -> Option<String> {
        if let Some((known, art)) = ART.lock().unwrap().as_ref()
            && *known == key
        {
            return art.clone();
        }

        let art = read_art(properties);

        *ART.lock().unwrap() = Some((key, art.clone()));

        art
    }

    fn read_art(properties: &Properties) -> Option<String> {
        let stream = settle!(properties.Thumbnail().ok()?.OpenReadAsync().ok()?)?;
        let size = u32::try_from(stream.Size().ok()?)
            .ok()
            .filter(|size| *size > 0)?;
        let buffer = Buffer::Create(size).ok()?;
        let read = settle!(
            stream
                .ReadAsync(&buffer, size, InputStreamOptions::None)
                .ok()?
        )?;
        let reader = DataReader::FromBuffer(&read).ok()?;
        let mut bytes = vec![0; read.Length().ok()? as usize];

        reader.ReadBytes(&mut bytes).ok()?;

        let mime = text(stream.ContentType());
        let mime = if mime.is_empty() {
            "image/png".to_string()
        } else {
            mime
        };

        Some(format!(
            "data:{mime};base64,{}",
            base64::engine::general_purpose::STANDARD.encode(bytes)
        ))
    }

    pub fn command(action: &str) -> Result<(), String> {
        let session = session().ok_or("no active media session")?;

        let request = match action {
            "playpause" => session.TryTogglePlayPauseAsync(),
            "next" => session.TrySkipNextAsync(),
            "previous" => session.TrySkipPreviousAsync(),
            "stop" => session.TryStopAsync(),
            other => return Err(format!("unknown media action {other}")),
        };

        match settle!(request.map_err(|e| e.to_string())?) {
            Some(true) => Ok(()),
            Some(false) => Err(format!("session rejected {action}")),
            None => Err(format!("media session did not answer {action}")),
        }
    }

    pub fn timeline() -> Option<MediaTimeline> {
        let session = session()?;
        let info = session.GetPlaybackInfo().ok()?;
        let seekable = info
            .Controls()
            .and_then(|controls| controls.IsPlaybackPositionEnabled())
            .unwrap_or(false);
        let timeline = session.GetTimelineProperties().ok()?;
        let start = timeline.StartTime().ok()?.Duration;
        let end = timeline.EndTime().ok()?.Duration;

        if !seekable || end <= start {
            return None;
        }

        let rate = if info.PlaybackStatus().ok() == Some(Playback::Playing) {
            info.PlaybackRate()
                .and_then(|rate| rate.Value())
                .unwrap_or(1.0)
        } else {
            0.0
        };

        let updated = timeline.LastUpdatedTime().ok()?.UniversalTime;
        let since = if updated > 0 {
            (now_ticks() - updated).max(0)
        } else {
            0
        };
        let position = timeline.Position().ok()?.Duration as f64 + since as f64 * rate;

        Some(MediaTimeline {
            start: start as f64 / TICKS_PER_MS,
            end: end as f64 / TICKS_PER_MS,
            position: position.clamp(start as f64, end as f64) / TICKS_PER_MS,
            rate,
        })
    }

    pub fn seek(position: f64) -> Result<(), String> {
        let session = session().ok_or("no active media session")?;
        let request = session.TryChangePlaybackPositionAsync((position * TICKS_PER_MS) as i64);

        match settle!(request.map_err(|e| e.to_string())?) {
            Some(true) => Ok(()),
            Some(false) => Err("session rejected seek".to_string()),
            None => Err("media session did not answer seek".to_string()),
        }
    }

    fn now_ticks() -> i64 {
        let since = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap_or_default();

        UNIX_EPOCH_TICKS + (since.as_nanos() / 100) as i64
    }

    fn session() -> Option<Session> {
        match manager()?.GetCurrentSession() {
            Ok(session) => Some(session),
            Err(error) => {
                if error.code().is_err() {
                    forget();
                }

                None
            }
        }
    }

    fn text(value: windows::core::Result<windows::core::HSTRING>) -> String {
        value.map(|value| value.to_string()).unwrap_or_default()
    }
}

#[cfg(test)]
mod tests {
    use super::app_name;

    #[test]
    fn app_name_reads_executables_and_package_ids() {
        assert_eq!(app_name("Spotify.exe"), "Spotify");
        assert_eq!(
            app_name("SpotifyAB.SpotifyMusic_zpdnekdrzrea0!Spotify"),
            "Spotify"
        );
        assert_eq!(
            app_name("Microsoft.ZuneMusic_8wekyb3d8bbwe!Microsoft.ZuneMusic"),
            "ZuneMusic"
        );
        assert_eq!(app_name("308046B0AF4A39CB"), "");
        assert_eq!(app_name(""), "");
    }
}
