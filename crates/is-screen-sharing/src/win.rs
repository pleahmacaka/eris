use windows::Win32::Foundation::{CloseHandle, FILETIME, HWND, LPARAM, RECT};
use windows::Win32::System::Diagnostics::ToolHelp::{
    CreateToolhelp32Snapshot, PROCESSENTRY32W, Process32FirstW, Process32NextW, TH32CS_SNAPPROCESS,
};
use windows::Win32::System::SystemInformation::{GetSystemTimeAsFileTime, GetTickCount64};
use windows::Win32::System::Threading::{
    GetProcessTimes, OpenProcess, PROCESS_NAME_WIN32, PROCESS_QUERY_LIMITED_INFORMATION,
    QueryFullProcessImageNameW,
};
use windows::Win32::UI::WindowsAndMessaging::{EnumWindows, GetWindowRect, GetWindowTextW};
use windows::core::{BOOL, PWSTR};
use winreg::RegKey;
use winreg::enums::HKEY_CURRENT_USER;

const CAPTURE_PROCESSES: [&str; 1] = ["cpthost.exe"];

const SHARE_PHRASES: [&str; 12] = [
    "is sharing your screen",
    "is sharing a window",
    "is sharing this tab",
    "is sharing a tab",
    "sharing control bar",
    "화면을 공유",
    "창을 공유",
    "탭을 공유",
    "画面を共有",
    "ウィンドウを共有",
    "タブを共有",
    "正在共享",
];

const CAPTURE_STORES: [&str; 2] = [
    r"Software\Microsoft\Windows\CurrentVersion\CapabilityAccessManager\ConsentStore\graphicsCaptureProgrammatic",
    r"Software\Microsoft\Windows\CurrentVersion\CapabilityAccessManager\ConsentStore\graphicsCaptureWithoutBorder",
];

// share bars are short strips and may be hidden; tall windows with these words are documents
const BAR_HEIGHT: i32 = 160;

struct Process {
    id: u32,
    name: String,
}

fn processes() -> Vec<Process> {
    let Ok(snapshot) = (unsafe { CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0) }) else {
        return Vec::new();
    };

    let mut entry = PROCESSENTRY32W {
        dwSize: std::mem::size_of::<PROCESSENTRY32W>() as u32,
        ..Default::default()
    };
    let mut list = Vec::new();
    let mut next = unsafe { Process32FirstW(snapshot, &mut entry) };

    while next.is_ok() {
        let length = entry
            .szExeFile
            .iter()
            .position(|&c| c == 0)
            .unwrap_or(entry.szExeFile.len());

        list.push(Process {
            id: entry.th32ProcessID,
            name: String::from_utf16_lossy(&entry.szExeFile[..length]).to_lowercase(),
        });
        next = unsafe { Process32NextW(snapshot, &mut entry) };
    }

    unsafe {
        let _ = CloseHandle(snapshot);
    }

    list
}

pub fn capture_process_running() -> bool {
    processes()
        .iter()
        .any(|process| CAPTURE_PROCESSES.contains(&process.name.as_str()))
}

fn ticks(time: FILETIME) -> u64 {
    (u64::from(time.dwHighDateTime) << 32) | u64::from(time.dwLowDateTime)
}

fn boot_time() -> u64 {
    let now = ticks(unsafe { GetSystemTimeAsFileTime() });

    now.saturating_sub(unsafe { GetTickCount64() } * 10_000)
}

fn image(id: u32) -> Option<(String, u64)> {
    let handle = unsafe { OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, id) }.ok()?;
    let mut buffer = [0u16; 1024];
    let mut length = buffer.len() as u32;
    let [mut created, mut exited, mut kernel, mut user] = [FILETIME::default(); 4];

    let named = unsafe {
        QueryFullProcessImageNameW(
            handle,
            PROCESS_NAME_WIN32,
            PWSTR(buffer.as_mut_ptr()),
            &mut length,
        )
    };
    let timed =
        unsafe { GetProcessTimes(handle, &mut created, &mut exited, &mut kernel, &mut user) };

    unsafe {
        let _ = CloseHandle(handle);
    }

    named.ok()?;
    timed.ok()?;

    Some((
        String::from_utf16_lossy(&buffer[..length as usize]).to_lowercase(),
        ticks(created),
    ))
}

fn launched_before(path: &str, start: u64, running: &[Process]) -> bool {
    let name = path.rsplit('\\').next().unwrap_or_default();

    running
        .iter()
        .filter(|process| process.name == name)
        .filter_map(|process| image(process.id))
        .any(|(image, created)| image == path && created <= start)
}

fn live_since(entry: &RegKey) -> Option<u64> {
    let start: u64 = entry.get_value("LastUsedTimeStart").unwrap_or(0);
    let stop: u64 = entry.get_value("LastUsedTimeStop").unwrap_or(1);

    (start != 0 && stop == 0).then_some(start)
}

// Windows logs each Graphics Capture session per app; a zero stop time means the capture is still live
pub fn capture_session_open() -> bool {
    let user = RegKey::predef(HKEY_CURRENT_USER);
    let boot = boot_time();
    let mut running: Option<Vec<Process>> = None;

    for store in CAPTURE_STORES {
        let Ok(store) = user.open_subkey(store) else {
            continue;
        };

        for name in store.enum_keys().flatten() {
            let Ok(entry) = store.open_subkey(&name) else {
                continue;
            };

            if name != "NonPackaged" {
                if live_since(&entry).is_some_and(|start| start > boot) {
                    return true;
                }

                continue;
            }

            for program in entry.enum_keys().flatten() {
                let Some(start) = entry
                    .open_subkey(&program)
                    .ok()
                    .and_then(|program| live_since(&program))
                else {
                    continue;
                };
                // a crashed or updated app never writes its stop time, so only the instance that started the capture counts
                let path = program.replace('#', "\\").to_lowercase();

                if launched_before(&path, start, running.get_or_insert_with(processes)) {
                    return true;
                }
            }
        }
    }

    false
}

unsafe extern "system" fn inspect(hwnd: HWND, lparam: LPARAM) -> BOOL {
    let found = unsafe { &mut *(lparam.0 as *mut bool) };
    let mut rect = RECT::default();

    if unsafe { GetWindowRect(hwnd, &mut rect) }.is_err() || rect.bottom - rect.top > BAR_HEIGHT {
        return BOOL(1);
    }

    let mut buffer = [0u16; 256];
    let length = unsafe { GetWindowTextW(hwnd, &mut buffer) }.max(0) as usize;
    let title = String::from_utf16_lossy(&buffer[..length]).to_lowercase();

    if SHARE_PHRASES.iter().any(|phrase| title.contains(phrase)) {
        *found = true;

        return BOOL(0);
    }

    BOOL(1)
}

pub fn share_bar_open() -> bool {
    let mut found = false;

    unsafe {
        let _ = EnumWindows(Some(inspect), LPARAM(&mut found as *mut bool as isize));
    }

    found
}
