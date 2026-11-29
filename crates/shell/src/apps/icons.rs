use std::collections::HashMap;
use std::hash::{Hash, Hasher};
use std::path::PathBuf;
use std::sync::{Mutex, OnceLock};
use std::time::UNIX_EPOCH;

use base64::Engine;
use tauri::{AppHandle, Manager};

fn memory() -> &'static Mutex<HashMap<String, String>> {
    static MEMORY: OnceLock<Mutex<HashMap<String, String>>> = OnceLock::new();

    MEMORY.get_or_init(Default::default)
}

const CACHE_DIR: &str = "app-icons";

fn stamp(file: &str) -> String {
    std::fs::metadata(file)
        .ok()
        .map_or_else(String::new, |meta| {
            let modified = meta
                .modified()
                .ok()
                .and_then(|time| time.duration_since(UNIX_EPOCH).ok())
                .map_or(0, |since| since.as_secs());

            format!("{modified}-{}", meta.len())
        })
}

// an app updated in place keeps its path, so the key also carries the stamps of the files behind its icon
fn cache_key(path: &str) -> (String, String) {
    let target = crate::apps::launcher::shortcut_target(path);
    let stamps = std::iter::once(path)
        .chain(target.as_deref())
        .map(stamp)
        .collect::<Vec<_>>()
        .join("|");
    let base = crate::apps::launcher::stable_id(path);
    let version = crate::apps::launcher::stable_id(&stamps);

    (base.clone(), format!("{base}-{version}"))
}

fn cached_file(app: &AppHandle, key: &str) -> Option<PathBuf> {
    let dir = app.path().app_cache_dir().ok()?.join(CACHE_DIR);

    Some(dir.join(format!("{key}.png")))
}

fn drop_stale(file: &std::path::Path, base: &str) {
    let Some(dir) = file.parent() else {
        return;
    };

    let Ok(entries) = std::fs::read_dir(dir) else {
        return;
    };

    for entry in entries.flatten() {
        let path = entry.path();
        let name = entry.file_name().to_string_lossy().into_owned();

        if path != file && name.starts_with(&format!("{base}-")) {
            let _ = std::fs::remove_file(path);
        }
    }
}

pub fn render_png(path: &str) -> Option<Vec<u8>> {
    let (width, height, pixels) = win::pixels(path)?;
    let image = image::RgbaImage::from_raw(width, height, pixels)?;
    let mut png = std::io::Cursor::new(Vec::new());

    image.write_to(&mut png, image::ImageFormat::Png).ok()?;

    Some(png.into_inner())
}

fn data_url(png: Vec<u8>) -> String {
    format!(
        "data:image/png;base64,{}",
        base64::engine::general_purpose::STANDARD.encode(png)
    )
}

const ENCODED_LIMIT: usize = 256;

// animated tray icons cycle through a few frames, so each frame is encoded once
pub fn icon_url(handle: isize) -> Option<String> {
    static ENCODED: OnceLock<Mutex<HashMap<u64, String>>> = OnceLock::new();

    let (width, height, pixels) = win::icon_pixels(handle)?;
    let mut hasher = std::hash::DefaultHasher::new();

    (width, height, &pixels).hash(&mut hasher);

    let key = hasher.finish();
    let encoded = ENCODED.get_or_init(Default::default);

    if let Some(url) = encoded.lock().unwrap().get(&key) {
        return Some(url.clone());
    }

    let image = image::RgbaImage::from_raw(width, height, pixels)?;
    let mut png = std::io::Cursor::new(Vec::new());

    image.write_to(&mut png, image::ImageFormat::Png).ok()?;

    let url = data_url(png.into_inner());
    let mut encoded = encoded.lock().unwrap();

    if encoded.len() >= ENCODED_LIMIT {
        encoded.clear();
    }

    encoded.insert(key, url.clone());

    Some(url)
}

#[tauri::command(async)]
pub fn app_icon(app: AppHandle, path: String) -> Option<String> {
    if let Some(png) = super::own::icon(&path) {
        return Some(data_url(png.to_vec()));
    }

    let (base, key) = cache_key(&path);

    if let Some(hit) = memory().lock().unwrap().get(&key) {
        return Some(hit.clone());
    }

    let file = cached_file(&app, &key);

    let png = file
        .as_ref()
        .and_then(|file| std::fs::read(file).ok())
        .or_else(|| {
            let png = render_png(&path)?;

            if let Some(file) = &file {
                let _ = file.parent().map(std::fs::create_dir_all);
                let _ = std::fs::write(file, &png);
                drop_stale(file, &base);
            }

            Some(png)
        })?;

    let url = data_url(png);

    memory().lock().unwrap().insert(key, url.clone());

    Some(url)
}

#[tauri::command]
pub fn clear_icon_cache(app: AppHandle) -> Result<(), String> {
    memory().lock().unwrap().clear();

    let Ok(dir) = app.path().app_cache_dir() else {
        return Ok(());
    };

    let icons = dir.join(CACHE_DIR);

    if !icons.is_dir() {
        return Ok(());
    }

    std::fs::remove_dir_all(icons).map_err(|e| e.to_string())
}

mod win {
    use windows::Win32::Foundation::S_OK;
    use windows::Win32::Foundation::SIZE;
    use windows::Win32::Graphics::Gdi::{
        BI_RGB, BITMAP, BITMAPINFO, BITMAPINFOHEADER, CreateCompatibleDC, CreateDIBSection,
        DIB_RGB_COLORS, DeleteDC, DeleteObject, GetDC, GetDIBits, GetObjectW, HBITMAP, HGDIOBJ,
        ReleaseDC, SelectObject,
    };
    use windows::Win32::System::Com::{COINIT_APARTMENTTHREADED, CoInitializeEx};
    use windows::Win32::UI::Shell::{
        BHID_SFUIObject, GIL_NOTFILENAME, IExtractIconW, IShellItem, IShellItemImageFactory,
        SHCreateItemFromParsingName, SHDefExtractIconW, SIIGBF_BIGGERSIZEOK, SIIGBF_ICONONLY,
    };
    use windows::Win32::UI::WindowsAndMessaging::{DI_NORMAL, DestroyIcon, DrawIconEx, HICON};
    use windows::core::{HSTRING, PCWSTR};

    const ICON_SIZE: i32 = 64;
    const TRAY_SIZE: i32 = 32;

    unsafe fn image_of(path: &str) -> Option<HBITMAP> {
        let factory: IShellItemImageFactory =
            unsafe { SHCreateItemFromParsingName(&HSTRING::from(path), None) }.ok()?;

        let size = SIZE {
            cx: ICON_SIZE,
            cy: ICON_SIZE,
        };

        unsafe { factory.GetImage(size, SIIGBF_ICONONLY | SIIGBF_BIGGERSIZEOK) }.ok()
    }

    // the image factory upscales exes without a large icon inside a framed tile, so extract the icon itself first
    unsafe fn extracted(path: &str) -> Option<(u32, u32, Vec<u8>)> {
        let item: IShellItem =
            unsafe { SHCreateItemFromParsingName(&HSTRING::from(path), None) }.ok()?;
        let extract: IExtractIconW = unsafe { item.BindToHandler(None, &BHID_SFUIObject) }.ok()?;

        let mut file = [0u16; 1024];
        let mut index = 0;
        let mut flags = 0;

        unsafe { extract.GetIconLocation(0, &mut file, &mut index, &mut flags) }.ok()?;

        if flags & GIL_NOTFILENAME != 0 {
            index = 0;
        }

        let mut icon = HICON::default();
        let found = unsafe {
            SHDefExtractIconW(
                PCWSTR(file.as_ptr()),
                index,
                0,
                Some(&mut icon),
                None,
                ICON_SIZE as u32,
            )
        };

        if found != S_OK || icon.is_invalid() {
            return None;
        }

        let pixels = draw(icon, ICON_SIZE);

        unsafe {
            let _ = DestroyIcon(icon);
        }

        pixels
    }

    unsafe fn rgba(bitmap: HBITMAP) -> Option<(u32, u32, Vec<u8>)> {
        let mut info = BITMAP::default();

        unsafe {
            GetObjectW(
                HGDIOBJ(bitmap.0),
                std::mem::size_of::<BITMAP>() as i32,
                Some(&mut info as *mut _ as *mut _),
            )
        };

        let (width, height) = (info.bmWidth as u32, info.bmHeight as u32);

        if width == 0 || height == 0 {
            return None;
        }

        let mut buffer = vec![0u8; (width * height * 4) as usize];

        let mut header = BITMAPINFO {
            bmiHeader: BITMAPINFOHEADER {
                biSize: std::mem::size_of::<BITMAPINFOHEADER>() as u32,
                biWidth: width as i32,
                biHeight: -(height as i32),
                biPlanes: 1,
                biBitCount: 32,
                biCompression: BI_RGB.0,
                ..Default::default()
            },
            ..Default::default()
        };

        let dc = unsafe { GetDC(None) };

        let copied = unsafe {
            GetDIBits(
                dc,
                bitmap,
                0,
                height,
                Some(buffer.as_mut_ptr() as *mut _),
                &mut header,
                DIB_RGB_COLORS,
            )
        };

        unsafe { ReleaseDC(None, dc) };

        if copied == 0 {
            return None;
        }

        let opaque = buffer.as_chunks::<4>().0.iter().all(|pixel| pixel[3] == 0);

        for pixel in buffer.as_chunks_mut::<4>().0 {
            pixel.swap(0, 2);

            let alpha = pixel[3] as u32;

            if opaque {
                pixel[3] = 255;
            } else if alpha > 0 && alpha < 255 {
                for channel in &mut pixel[..3] {
                    *channel = ((*channel as u32 * 255 + alpha / 2) / alpha).min(255) as u8;
                }
            }
        }

        Some((width, height, buffer))
    }

    pub fn icon_pixels(handle: isize) -> Option<(u32, u32, Vec<u8>)> {
        if handle == 0 {
            return None;
        }

        draw(HICON(handle as _), TRAY_SIZE)
    }

    fn draw(icon: HICON, size: i32) -> Option<(u32, u32, Vec<u8>)> {
        unsafe {
            let screen = GetDC(None);
            let canvas = CreateCompatibleDC(Some(screen));

            let header = BITMAPINFO {
                bmiHeader: BITMAPINFOHEADER {
                    biSize: std::mem::size_of::<BITMAPINFOHEADER>() as u32,
                    biWidth: size,
                    biHeight: -size,
                    biPlanes: 1,
                    biBitCount: 32,
                    biCompression: BI_RGB.0,
                    ..Default::default()
                },
                ..Default::default()
            };

            let mut bits = std::ptr::null_mut();
            let bitmap =
                CreateDIBSection(Some(canvas), &header, DIB_RGB_COLORS, &mut bits, None, 0);

            let pixels = bitmap.ok().and_then(|bitmap| {
                let previous = SelectObject(canvas, HGDIOBJ(bitmap.0));
                let drawn = DrawIconEx(canvas, 0, 0, icon, size, size, 0, None, DI_NORMAL);

                SelectObject(canvas, previous);

                let result = drawn.is_ok().then(|| rgba(bitmap)).flatten();

                let _ = DeleteObject(HGDIOBJ(bitmap.0));

                result
            });

            let _ = DeleteDC(canvas);
            ReleaseDC(None, screen);

            pixels
        }
    }

    pub fn pixels(path: &str) -> Option<(u32, u32, Vec<u8>)> {
        unsafe {
            let _ = CoInitializeEx(None, COINIT_APARTMENTTHREADED);

            if let Some(pixels) = extracted(path) {
                return Some(pixels);
            }

            let bitmap = image_of(path).or_else(|| {
                crate::apps::launcher::shortcut_target(path)
                    .as_deref()
                    .and_then(|target| image_of(target))
            })?;
            let result = rgba(bitmap);

            let _ = DeleteObject(HGDIOBJ(bitmap.0));

            result
        }
    }
}

#[cfg(test)]
mod tests {
    #[test]
    fn renders_an_icon_from_a_start_menu_shortcut() {
        let apps = crate::apps::launcher::list_apps();

        let png = apps
            .iter()
            .filter(|app| app.path.to_lowercase().ends_with(".lnk"))
            .find_map(|app| super::render_png(&app.path));

        assert!(
            png.is_some_and(|bytes| bytes.starts_with(b"\x89PNG")),
            "no icon rendered from any shortcut"
        );
    }
}
