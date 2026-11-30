use std::ffi::OsStr;
use std::path::PathBuf;
use std::process::Command;

use process_wrap::std::CommandWrap;

pub use imp::{make_executable, make_private};

pub fn tree(command: Command) -> CommandWrap {
    let mut command = CommandWrap::from(command);

    #[cfg(windows)]
    command
        .wrap(process_wrap::std::CreationFlags(
            windows::Win32::System::Threading::CREATE_NO_WINDOW.0,
        ))
        .wrap(process_wrap::std::JobObject);

    #[cfg(unix)]
    command.wrap(process_wrap::std::ProcessGroup::leader());

    command
}

#[cfg(windows)]
pub fn hidden(program: impl AsRef<OsStr>) -> Command {
    use std::os::windows::process::CommandExt;

    let mut command = Command::new(program);

    command.creation_flags(windows::Win32::System::Threading::CREATE_NO_WINDOW.0);

    command
}

#[cfg(not(windows))]
pub fn hidden(program: impl AsRef<OsStr>) -> Command {
    Command::new(program)
}

#[cfg(windows)]
pub fn saved_path() -> Vec<PathBuf> {
    use std::ffi::OsString;
    use std::os::windows::ffi::OsStringExt;
    use windows::Win32::System::Registry::{
        HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE, RRF_RT_REG_SZ, RegGetValueW,
    };
    use windows::core::w;

    [
        (
            HKEY_LOCAL_MACHINE,
            w!(r"SYSTEM\CurrentControlSet\Control\Session Manager\Environment"),
        ),
        (HKEY_CURRENT_USER, w!("Environment")),
    ]
    .into_iter()
    .filter_map(|(root, key)| {
        let read = |buffer: Option<&mut [u16]>, size: &mut u32| unsafe {
            RegGetValueW(
                root,
                key,
                w!("Path"),
                RRF_RT_REG_SZ,
                None,
                buffer.map(|b| b.as_mut_ptr().cast()),
                Some(size),
            )
        };
        let mut size = 0u32;

        read(None, &mut size).ok().ok()?;

        let mut buffer = vec![0u16; size as usize / 2 + 1];

        read(Some(&mut buffer), &mut size).ok().ok()?;

        let end = buffer.iter().position(|&c| c == 0).unwrap_or(buffer.len());

        Some(OsString::from_wide(&buffer[..end]))
    })
    .flat_map(|list| std::env::split_paths(&list).collect::<Vec<_>>())
    .collect()
}

#[cfg(not(windows))]
pub fn saved_path() -> Vec<PathBuf> {
    Vec::new()
}

#[cfg(unix)]
mod imp {
    use std::fs::{self, Permissions};
    use std::io;
    use std::os::unix::fs::PermissionsExt;
    use std::path::Path;

    pub fn make_executable(path: &Path) -> io::Result<()> {
        fs::set_permissions(path, Permissions::from_mode(0o755))
    }

    pub fn make_private(path: &Path) -> io::Result<()> {
        fs::set_permissions(path, Permissions::from_mode(0o600))
    }
}

#[cfg(not(unix))]
mod imp {
    use std::io;
    use std::path::Path;

    pub fn make_executable(_: &Path) -> io::Result<()> {
        Ok(())
    }

    pub fn make_private(_: &Path) -> io::Result<()> {
        Ok(())
    }
}
