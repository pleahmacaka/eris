use tauri::AppHandle;

pub const BANDS: usize = 24;

#[tauri::command]
pub fn spectrum_start(app: AppHandle) {
    win::start(app);
}

#[tauri::command]
pub fn spectrum_stop() {
    win::stop();
}

pub struct Levels {
    bands: [f32; BANDS],
    reference: f32,
}

impl Default for Levels {
    fn default() -> Self {
        Self {
            bands: [0.0; BANDS],
            reference: QUIET_DB,
        }
    }
}

const FLOOR_DB: f32 = -78.0;

const QUIET_DB: f32 = -60.0;

pub fn bands_from(samples: &[f32], rate: f32, levels: &mut Levels) -> [f32; BANDS] {
    use rustfft::{FftPlanner, num_complex::Complex};

    const SMOOTH_UP: f32 = 0.8;
    const SMOOTH_DOWN: f32 = 0.3;
    const RANGE_DB: f32 = 42.0;
    const RELEASE_DB: f32 = 0.35;
    const LOW_HZ: f32 = 40.0;

    let previous = &mut levels.bands;

    if samples.is_empty() || rate <= 0.0 {
        return *previous;
    }

    let size = samples.len();
    let mut buffer: Vec<Complex<f32>> = samples
        .iter()
        .enumerate()
        .map(|(index, sample)| {
            let phase = std::f32::consts::TAU * index as f32 / (size - 1).max(1) as f32;
            let window = 0.5 - 0.5 * phase.cos();

            Complex::new(sample * window, 0.0)
        })
        .collect();

    FftPlanner::new()
        .plan_fft_forward(size)
        .process(&mut buffer);

    let bins = size / 2;
    let top = (rate / 2.0).min(16_000.0);
    let ratio = (top / LOW_HZ).powf(1.0 / BANDS as f32);
    let mut decibels = [FLOOR_DB; BANDS];

    for (band, slot) in decibels.iter_mut().enumerate() {
        let start = LOW_HZ * ratio.powi(band as i32);
        let end = start * ratio;
        let first = ((start / rate * size as f32) as usize).max(1);
        let last = ((end / rate * size as f32) as usize).min(bins.saturating_sub(1));

        let peak = (first..=last.max(first))
            .filter_map(|bin| buffer.get(bin))
            .map(|value| value.norm())
            .fold(0.0f32, f32::max);

        *slot = 20.0 * (peak / (size as f32 / 4.0)).max(1e-6).log10();
    }

    // loopback audio is already scaled by the app and master volume, so follow the loudest band instead of a fixed scale
    let loudest = decibels.iter().copied().fold(FLOOR_DB, f32::max);

    levels.reference = loudest.max(levels.reference - RELEASE_DB).max(QUIET_DB);

    let base = levels.reference - RANGE_DB;
    let mut next = [0.0f32; BANDS];

    for band in 0..BANDS {
        let level = ((decibels[band] - base) / RANGE_DB).clamp(0.0, 1.0);
        let rate = if level > previous[band] {
            SMOOTH_UP
        } else {
            SMOOTH_DOWN
        };

        next[band] = previous[band] + (level - previous[band]) * rate;
    }

    *previous = next;

    next
}

mod win {
    use std::sync::Mutex;
    use std::sync::atomic::{AtomicU64, Ordering};
    use std::time::{Duration, Instant};

    use tauri::{AppHandle, Emitter};
    use windows::Win32::Media::Audio::{
        AUDCLNT_BUFFERFLAGS_SILENT, AUDCLNT_SHAREMODE_SHARED, AUDCLNT_STREAMFLAGS_LOOPBACK,
        IAudioCaptureClient, IAudioClient, IMMDeviceEnumerator, MMDeviceEnumerator,
        WAVEFORMATEXTENSIBLE, eConsole, eRender,
    };
    use windows::Win32::Media::KernelStreaming::WAVE_FORMAT_EXTENSIBLE;
    use windows::Win32::Media::Multimedia::{
        KSDATAFORMAT_SUBTYPE_IEEE_FLOAT, WAVE_FORMAT_IEEE_FLOAT,
    };
    use windows::Win32::System::Com::{
        CLSCTX_ALL, COINIT_APARTMENTTHREADED, CoCreateInstance, CoInitializeEx, CoTaskMemFree,
    };

    use super::{BANDS, bands_from};
    use crate::system::audio::win::device_id;

    const WINDOW: usize = 1024;
    const TICK: Duration = Duration::from_millis(33);
    const EMIT_EVERY: Duration = Duration::from_millis(40);
    const BUFFER_NANOS: i64 = 2_000_000;
    const FOLLOW: Duration = Duration::from_secs(1);
    const RETRY: Duration = Duration::from_secs(1);

    // a stop then start can overlap the old thread's last tick, so a thread only runs while its generation is current
    static GENERATION: AtomicU64 = AtomicU64::new(0);

    // the dock and the media card both mount a view, so the capture outlives whichever closes first
    static VIEWERS: Mutex<usize> = Mutex::new(0);

    fn current(generation: u64) -> bool {
        GENERATION.load(Ordering::Relaxed) == generation
    }

    pub fn stop() {
        let mut viewers = VIEWERS.lock().unwrap();

        *viewers = viewers.saturating_sub(1);

        if *viewers == 0 {
            GENERATION.fetch_add(1, Ordering::Relaxed);
        }
    }

    pub fn start(app: AppHandle) {
        let mut viewers = VIEWERS.lock().unwrap();

        *viewers += 1;

        if *viewers > 1 {
            return;
        }

        let generation = GENERATION.fetch_add(1, Ordering::Relaxed) + 1;

        std::thread::spawn(move || run(&app, generation));
    }

    fn run(app: &AppHandle, generation: u64) {
        let _ = unsafe { CoInitializeEx(None, COINIT_APARTMENTTHREADED) };
        let mut failing = false;

        while current(generation) {
            match capture(app, generation) {
                Ok(()) => failing = false,
                Err(error) => {
                    if !failing {
                        log::warn!("spectrum capture lost its device: {error}");
                    }

                    failing = true;

                    let _ = app.emit("spectrum", [0.0f32; BANDS]);

                    std::thread::sleep(RETRY);
                }
            }
        }

        if *VIEWERS.lock().unwrap() == 0 {
            let _ = app.emit("spectrum", [0.0f32; BANDS]);
        }
    }

    fn capture(app: &AppHandle, generation: u64) -> windows::core::Result<()> {
        unsafe {
            let enumerator: IMMDeviceEnumerator =
                CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL)?;
            let device = enumerator.GetDefaultAudioEndpoint(eRender, eConsole)?;
            let opened = device_id(&device);
            let client: IAudioClient = device.Activate(CLSCTX_ALL, None)?;
            let format = client.GetMixFormat()?;

            client.Initialize(
                AUDCLNT_SHAREMODE_SHARED,
                AUDCLNT_STREAMFLAGS_LOOPBACK,
                BUFFER_NANOS,
                0,
                format,
                None,
            )?;

            let channels = (*format).nChannels as usize;
            let rate = (*format).nSamplesPerSec as f32;
            let bits = (*format).wBitsPerSample as usize;
            // 32-bit samples are integer PCM just as often as float, so the tag decides
            let float = match u32::from((*format).wFormatTag) {
                WAVE_FORMAT_IEEE_FLOAT => true,
                WAVE_FORMAT_EXTENSIBLE => {
                    let extensible = format as *const WAVEFORMATEXTENSIBLE;
                    let sub_format = std::ptr::addr_of!((*extensible).SubFormat).read_unaligned();

                    sub_format == KSDATAFORMAT_SUBTYPE_IEEE_FLOAT
                }
                _ => false,
            };

            CoTaskMemFree(Some(format as *const _));

            let reader: IAudioCaptureClient = client.GetService()?;

            client.Start()?;

            let mut window = vec![0.0f32; WINDOW];
            let mut filled = 0usize;
            let mut previous = super::Levels::default();
            let mut checked = Instant::now();
            let mut emitted: Option<Instant> = None;

            while current(generation) {
                if checked.elapsed() >= FOLLOW {
                    checked = Instant::now();

                    let default = enumerator.GetDefaultAudioEndpoint(eRender, eConsole)?;

                    if device_id(&default) != opened {
                        break;
                    }
                }

                let mut frames = reader.GetNextPacketSize()?;

                if frames == 0 {
                    std::thread::sleep(TICK);
                }

                while frames > 0 {
                    let mut data = std::ptr::null_mut();
                    let mut count = 0u32;
                    let mut flags = 0u32;

                    reader.GetBuffer(&mut data, &mut count, &mut flags, None, None)?;

                    let silent = flags & AUDCLNT_BUFFERFLAGS_SILENT.0 as u32 != 0;

                    for frame in 0..count as usize {
                        let value = if silent || data.is_null() {
                            0.0
                        } else if float {
                            let samples = data as *const f32;

                            (0..channels)
                                .map(|channel| *samples.add(frame * channels + channel))
                                .sum::<f32>()
                                / channels as f32
                        } else if bits == 32 {
                            let samples = data as *const i32;

                            (0..channels)
                                .map(|channel| {
                                    *samples.add(frame * channels + channel) as f32
                                        / 2_147_483_648.0
                                })
                                .sum::<f32>()
                                / channels as f32
                        } else {
                            let samples = data as *const i16;

                            (0..channels)
                                .map(|channel| {
                                    f32::from(*samples.add(frame * channels + channel)) / 32768.0
                                })
                                .sum::<f32>()
                                / channels as f32
                        };

                        window[filled] = value;
                        filled += 1;

                        if filled == WINDOW {
                            let bands = bands_from(&window, rate, &mut previous);

                            if emitted.is_none_or(|at| at.elapsed() >= EMIT_EVERY) {
                                emitted = Some(Instant::now());
                                let _ = app.emit("spectrum", bands);
                            }

                            filled = 0;
                        }
                    }

                    reader.ReleaseBuffer(count)?;
                    frames = reader.GetNextPacketSize()?;
                }
            }

            let _ = client.Stop();

            Ok(())
        }
    }
}

#[cfg(test)]
mod tests {
    use super::{BANDS, bands_from};

    #[test]
    fn a_pure_tone_lands_in_one_band() {
        let rate = 48_000.0;
        let samples: Vec<f32> = (0..1024)
            .map(|index| (std::f32::consts::TAU * 1_000.0 * index as f32 / rate).sin() * 0.5)
            .collect();

        let mut previous = super::Levels::default();

        for _ in 0..40 {
            bands_from(&samples, rate, &mut previous);
        }

        let loudest = previous
            .bands
            .iter()
            .enumerate()
            .max_by(|a, b| a.1.total_cmp(b.1))
            .map(|(index, _)| index)
            .unwrap();

        let low = 40.0 * (16_000.0f32 / 40.0).powf(loudest as f32 / BANDS as f32);
        let high = low * (16_000.0f32 / 40.0).powf(1.0 / BANDS as f32);

        assert!(
            low <= 1_400.0 && high >= 900.0,
            "1 kHz landed in band {loudest} covering {low}..{high}"
        );
    }

    #[test]
    fn silence_stays_at_the_floor() {
        let mut previous = super::Levels::default();
        let bands = bands_from(&vec![0.0; 1024], 48_000.0, &mut previous);

        assert!(bands.iter().all(|level| *level < 0.05));
    }
}
