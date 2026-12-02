use std::collections::{HashMap, VecDeque};
use std::panic::{self, AssertUnwindSafe};
use std::sync::{Arc, Condvar, LazyLock, Mutex, Once};

use image::codecs::png::{CompressionType, FilterType, PngEncoder};
use image::{ExtendedColorType, ImageEncoder};
use percent_encoding::percent_decode_str;
use tauri::http::{header, Request, Response, StatusCode};
use tauri::{UriSchemeContext, UriSchemeResponder, Wry};
use windows::core::{HSTRING, PCWSTR};
use windows::Win32::Foundation::SIZE;
use windows::Win32::Graphics::Gdi::{
    DeleteObject, GetDC, GetDIBits, GetObjectW, ReleaseDC, BITMAP, BITMAPINFO, BITMAPINFOHEADER,
    BI_RGB, DIB_RGB_COLORS, HBITMAP, HGDIOBJ,
};
use windows::Win32::Storage::FileSystem::{
    GetDriveTypeW, FILE_ATTRIBUTE_NORMAL, FILE_FLAGS_AND_ATTRIBUTES,
};
use windows::Win32::UI::Shell::{
    IShellItemImageFactory, SHGetFileInfoW, SHFILEINFOW, SHGFI_PIDL, SHGFI_SYSICONINDEX,
    SHGFI_USEFILEATTRIBUTES, SIIGBF, SIIGBF_BIGGERSIZEOK, SIIGBF_ICONONLY, SIIGBF_RESIZETOFIT,
};

use crate::{com, listing};

const ICON_WORKERS: usize = 4;
const THUMB_WORKERS: usize = 2;
const REMOTE_WORKERS: usize = 2;
const DRIVE_REMOTE: u32 = 4;
const CACHE_BUDGET: usize = 64 * 1024 * 1024;
const THUMB_QUEUE: usize = 256;
const ICON_FLAGS: SIIGBF = SIIGBF(SIIGBF_ICONONLY.0 | SIIGBF_BIGGERSIZEOK.0);

type Image = Arc<Vec<u8>>;

#[derive(Clone, Copy)]
enum Kind {
    Icon,
    Item,
    Thumb,
}

struct Job {
    kind: Kind,
    size: i32,
    key: String,
    slot: String,
    version: String,
}

impl Job {
    fn waiting(&self) -> String {
        format!("{}?{}", self.slot, self.version)
    }
}

#[derive(Default)]
struct Cache {
    entries: HashMap<String, (String, Image)>,
    order: VecDeque<String>,
    holders: HashMap<usize, usize>,
    bytes: usize,
}

impl Cache {
    fn hold(&mut self, image: &Image) {
        let holders = self.holders.entry(Arc::as_ptr(image) as usize).or_default();

        if *holders == 0 {
            self.bytes += image.len();
        }

        *holders += 1;
    }

    fn release(&mut self, image: &Image) {
        let address = Arc::as_ptr(image) as usize;
        let Some(holders) = self.holders.get_mut(&address) else {
            return;
        };

        *holders -= 1;

        if *holders == 0 {
            self.holders.remove(&address);
            self.bytes -= image.len();
        }
    }

    fn get(&self, slot: &str, version: &str) -> Option<Image> {
        self.entries
            .get(slot)
            .filter(|(stored, _)| stored == version)
            .map(|(_, image)| image.clone())
    }

    fn put(&mut self, slot: String, version: String, image: Image) {
        self.hold(&image);

        match self.entries.insert(slot.clone(), (version, image)) {
            Some((_, replaced)) => self.release(&replaced),
            None => self.order.push_back(slot),
        }

        while self.bytes > CACHE_BUDGET {
            let Some(oldest) = self.order.pop_front() else {
                break;
            };

            if let Some((_, evicted)) = self.entries.remove(&oldest) {
                self.release(&evicted);
            }
        }
    }
}

struct Lane {
    jobs: Mutex<Vec<Job>>,
    ready: Condvar,
    limit: usize,
}

impl Lane {
    fn new(limit: usize) -> Self {
        Self {
            jobs: Mutex::default(),
            ready: Condvar::new(),
            limit,
        }
    }

    // requests scrolled past long ago would only delay the visible ones; the page retries them on remount
    fn push(&self, job: Job) {
        let dropped = {
            let mut jobs = self.jobs.lock().unwrap();

            jobs.push(job);

            (jobs.len() > self.limit).then(|| jobs.remove(0))
        };

        self.ready.notify_one();

        if let Some(job) = dropped {
            answer(&job, None);
        }
    }

    // the newest request is what the user scrolled to, so it renders before older ones
    fn next(&self) -> Job {
        let mut jobs = self.jobs.lock().unwrap();

        loop {
            if let Some(job) = jobs.pop() {
                return job;
            }

            jobs = self.ready.wait(jobs).unwrap();
        }
    }

    fn run(&self) {
        let _apartment = com::Apartment::enter();

        loop {
            work(self.next());
        }
    }
}

struct Thumbs {
    cache: Mutex<Cache>,
    pending: Mutex<HashMap<String, Vec<UriSchemeResponder>>>,
    icons: Lane,
    thumbs: Lane,
    remote: Lane,
}

static THUMBS: LazyLock<Thumbs> = LazyLock::new(|| Thumbs {
    cache: Mutex::default(),
    pending: Mutex::default(),
    icons: Lane::new(usize::MAX),
    thumbs: Lane::new(THUMB_QUEUE),
    remote: Lane::new(THUMB_QUEUE),
});

fn thumbs() -> &'static Thumbs {
    static WORKERS: Once = Once::new();

    WORKERS.call_once(|| {
        for _ in 0..ICON_WORKERS {
            std::thread::spawn(|| THUMBS.icons.run());
        }

        for _ in 0..THUMB_WORKERS {
            std::thread::spawn(|| THUMBS.thumbs.run());
        }

        for _ in 0..REMOTE_WORKERS {
            std::thread::spawn(|| THUMBS.remote.run());
        }
    });

    &THUMBS
}

fn remote(key: &str) -> bool {
    let bytes = key.as_bytes();

    if key.starts_with(r"\\") {
        return true;
    }

    bytes.get(1) == Some(&b':')
        && key
            .get(..3)
            .is_some_and(|root| unsafe { GetDriveTypeW(&HSTRING::from(root)) } == DRIVE_REMOTE)
}

// thumbnails decode whole images and videos, and an unreachable share blocks for tens of seconds, so neither may starve local icons
fn lane(job: &Job) -> &'static Lane {
    if remote(&job.key) {
        return &thumbs().remote;
    }

    match job.kind {
        Kind::Thumb => &thumbs().thumbs,
        Kind::Icon | Kind::Item => &thumbs().icons,
    }
}

#[tauri::command]
pub async fn generic_icons(extensions: Vec<String>) -> crate::error::Result<Vec<String>> {
    com::sta(move || {
        let generic = type_icon(".atrix-unregistered");

        extensions
            .into_iter()
            .filter(|extension| type_icon(extension) == generic)
            .collect()
    })
    .await
}

fn type_icon(extension: &str) -> i32 {
    let mut info = SHFILEINFOW::default();

    unsafe {
        SHGetFileInfoW(
            &HSTRING::from(format!("file{extension}")),
            FILE_ATTRIBUTE_NORMAL,
            Some(&mut info),
            std::mem::size_of::<SHFILEINFOW>() as u32,
            SHGFI_SYSICONINDEX | SHGFI_USEFILEATTRIBUTES,
        );
    }

    info.iIcon
}

// a virtual parsing name such as "::{CLSID}" resolves to the generic folder slot, so only real paths and pidls share
fn icon_index(key: &str) -> Option<i32> {
    let bytes = key.as_bytes();
    let path = (bytes.len() > 2 && bytes[1] == b':') || key.starts_with(r"\\");

    if !path && !key.starts_with("pidl:") {
        return None;
    }

    let mut info = SHFILEINFOW::default();
    let size = std::mem::size_of::<SHFILEINFOW>() as u32;

    let found = if key.starts_with("pidl:") {
        let pidl = com::pidl(key).ok()?;

        unsafe {
            SHGetFileInfoW(
                PCWSTR(pidl.as_ptr() as *const u16),
                FILE_FLAGS_AND_ATTRIBUTES(0),
                Some(&mut info),
                size,
                SHGFI_SYSICONINDEX | SHGFI_PIDL,
            )
        }
    } else {
        unsafe {
            SHGetFileInfoW(
                &HSTRING::from(key),
                FILE_FLAGS_AND_ATTRIBUTES(0),
                Some(&mut info),
                size,
                SHGFI_SYSICONINDEX,
            )
        }
    };

    (found != 0).then_some(info.iIcon)
}

// items sharing a system image list slot share one rendering; links keep their own because of the arrow
fn item_image(key: &str, size: i32) -> Option<Image> {
    let link = matches!(listing::extension(key).as_str(), ".lnk" | ".url");
    let shared = icon_index(key).map(|index| format!("index:{size}:{index}:{link}"));

    if let Some(hit) = shared
        .as_ref()
        .and_then(|shared| thumbs().cache.lock().unwrap().get(shared, ""))
    {
        return Some(hit);
    }

    let image = Arc::new(render(key, size, ICON_FLAGS)?);

    if let Some(shared) = shared {
        thumbs()
            .cache
            .lock()
            .unwrap()
            .put(shared, String::new(), image.clone());
    }

    Some(image)
}

fn png(image: Image) -> Response<Vec<u8>> {
    Response::builder()
        .header(header::CONTENT_TYPE, "image/png")
        .header(header::CACHE_CONTROL, "max-age=86400")
        .body(image.to_vec())
        .unwrap_or_default()
}

fn missing() -> Response<Vec<u8>> {
    Response::builder()
        .status(StatusCode::NOT_FOUND)
        .body(Vec::new())
        .unwrap_or_default()
}

fn dropped() -> Response<Vec<u8>> {
    Response::builder()
        .status(StatusCode::SERVICE_UNAVAILABLE)
        .header(header::CACHE_CONTROL, "no-store")
        .body(Vec::new())
        .unwrap_or_default()
}

fn answer(job: &Job, rendered: Option<Option<Image>>) {
    let waiting = thumbs()
        .pending
        .lock()
        .unwrap()
        .remove(&job.waiting())
        .unwrap_or_default();

    for responder in waiting {
        responder.respond(match &rendered {
            Some(Some(image)) => png(image.clone()),
            Some(None) => missing(),
            None => dropped(),
        });
    }
}

fn draw(job: &Job) -> Option<Image> {
    match job.kind {
        Kind::Icon => render(&job.key, job.size, ICON_FLAGS).map(Arc::new),
        Kind::Item => item_image(&job.key, job.size),
        Kind::Thumb => render(&job.key, job.size, SIIGBF_RESIZETOFIT).map(Arc::new),
    }
}

// a crashing thumbnail handler must not take the worker and every queued request with it
fn work(job: Job) {
    let rendered = panic::catch_unwind(AssertUnwindSafe(|| draw(&job)))
        .ok()
        .flatten();

    if let Some(image) = &rendered {
        thumbs()
            .cache
            .lock()
            .unwrap()
            .put(job.slot.clone(), job.version.clone(), image.clone());
    }

    answer(&job, Some(rendered));
}

pub fn serve(
    _: UriSchemeContext<'_, Wry>,
    request: Request<Vec<u8>>,
    responder: UriSchemeResponder,
) {
    let raw = request.uri().path().trim_start_matches('/');
    let decoded = percent_decode_str(raw).decode_utf8_lossy().to_string();
    let version = request.uri().query().unwrap_or_default();

    let mut parts = decoded.splitn(3, '/');
    let (Some(mode), Some(size), Some(key)) = (parts.next(), parts.next(), parts.next()) else {
        return responder.respond(missing());
    };

    let size = size.parse::<i32>().unwrap_or(32).clamp(16, 512);

    let (kind, slot, version) = match mode {
        "icon" => (
            Kind::Icon,
            format!("icon:{size}:{}", listing::extension(key)),
            "",
        ),
        "item" => (Kind::Item, format!("item:{size}:{key}"), version),
        "thumb" => (Kind::Thumb, format!("thumb:{size}:{key}"), version),
        _ => return responder.respond(missing()),
    };

    if let Some(hit) = thumbs().cache.lock().unwrap().get(&slot, version) {
        return responder.respond(png(hit));
    }

    let job = Job {
        kind,
        size,
        key: key.to_string(),
        slot,
        version: version.to_string(),
    };

    {
        let mut waiting = thumbs().pending.lock().unwrap();

        if let Some(queued) = waiting.get_mut(&job.waiting()) {
            queued.push(responder);

            return;
        }

        waiting.insert(job.waiting(), vec![responder]);
    }

    lane(&job).push(job);
}

fn render(key: &str, size: i32, flags: SIIGBF) -> Option<Vec<u8>> {
    let item = com::item(key).or_else(|_| com::named_item(key));
    let factory: IShellItemImageFactory = item.ok().and_then(|item| {
        use windows::core::Interface;

        item.cast().ok()
    })?;

    let bitmap = unsafe { factory.GetImage(SIZE { cx: size, cy: size }, flags) }.ok()?;
    let png = bitmap_png(bitmap);

    let _ = unsafe { DeleteObject(HGDIOBJ(bitmap.0)) };

    png
}

pub(crate) fn bitmap_png(bitmap: HBITMAP) -> Option<Vec<u8>> {
    let (width, height, pixels) = rgba(bitmap)?;
    let mut out = Vec::new();

    PngEncoder::new_with_quality(&mut out, CompressionType::Fast, FilterType::NoFilter)
        .write_image(&pixels, width, height, ExtendedColorType::Rgba8)
        .ok()?;

    Some(out)
}

fn rgba(bitmap: HBITMAP) -> Option<(u32, u32, Vec<u8>)> {
    let mut info = BITMAP::default();

    unsafe {
        GetObjectW(
            HGDIOBJ(bitmap.0),
            std::mem::size_of::<BITMAP>() as i32,
            Some(&mut info as *mut _ as *mut _),
        )
    };

    let (width, height) = (info.bmWidth as u32, info.bmHeight.unsigned_abs());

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

    let screen = unsafe { GetDC(None) };

    let copied = unsafe {
        GetDIBits(
            screen,
            bitmap,
            0,
            height,
            Some(buffer.as_mut_ptr() as *mut _),
            &mut header,
            DIB_RGB_COLORS,
        )
    };

    unsafe { ReleaseDC(None, screen) };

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
