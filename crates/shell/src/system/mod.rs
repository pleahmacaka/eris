pub mod audio;
pub mod bluetooth;
pub mod com;
pub mod controls;
pub mod media;
pub mod meters;
pub mod mixer;
pub mod monitors;
pub mod quick;
pub mod share;
pub mod spectrum;

// WinRT joins, UAC prompts and shell calls park their thread, so they stay off the async workers
pub async fn blocking<T: Send + 'static>(
    work: impl FnOnce() -> Result<T, String> + Send + 'static,
) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(work)
        .await
        .map_err(|e| e.to_string())?
}
