#[tauri::command(async)]
pub fn set_taskbar_pin(path: String, pinned: bool) -> Result<(), String> {
    win::set_pin(&path, pinned)
}

mod win {
    use windows::Win32::System::Com::{
        CLSCTX_INPROC_SERVER, COINIT_APARTMENTTHREADED, CoCreateInstance, CoInitializeEx,
    };
    use windows::Win32::UI::Shell::Common::ITEMIDLIST;
    use windows::Win32::UI::Shell::{ILCreateFromPathW, ILFree};
    use windows::core::{GUID, HRESULT, HSTRING, IUnknown, IUnknown_Vtbl, interface};

    const TASKBAND_PIN: GUID = GUID::from_u128(0x90aa3a4e_1cba_4233_b8bb_535773d48449);

    const EXPLORER_CALLER: u32 = 4;

    // undocumented interface: the vtable order below is fixed, never reorder or trim
    #[interface("0dd79ae2-d156-45d4-9eeb-3b549769e940")]
    unsafe trait IPinnedList3: IUnknown {
        unsafe fn enum_objects(&self) -> HRESULT;
        unsafe fn get_pinnable_info(&self) -> HRESULT;
        unsafe fn is_pinnable(&self) -> HRESULT;
        unsafe fn resolve(&self) -> HRESULT;
        unsafe fn legacy_modify(&self) -> HRESULT;
        unsafe fn get_change_count(&self) -> HRESULT;
        unsafe fn is_pinned(&self, item: *const ITEMIDLIST) -> HRESULT;
        unsafe fn get_pinned_item(&self) -> HRESULT;
        unsafe fn get_app_id_for_pinned_item(&self) -> HRESULT;
        unsafe fn item_change_notify(&self) -> HRESULT;
        unsafe fn update_for_removed_items_as_necessary(&self) -> HRESULT;
        unsafe fn pin_shell_link(&self) -> HRESULT;
        unsafe fn get_pinned_item_for_app_id(&self) -> HRESULT;
        unsafe fn modify(
            &self,
            unpin: *const ITEMIDLIST,
            pin: *const ITEMIDLIST,
            caller: u32,
        ) -> HRESULT;
    }

    pub fn set_pin(path: &str, pinned: bool) -> Result<(), String> {
        let _ = unsafe { CoInitializeEx(None, COINIT_APARTMENTTHREADED) };

        let list: IPinnedList3 =
            unsafe { CoCreateInstance(&TASKBAND_PIN, None, CLSCTX_INPROC_SERVER) }
                .map_err(|e| e.to_string())?;
        let item = unsafe { ILCreateFromPathW(&HSTRING::from(path)) };

        if item.is_null() {
            return Err(format!("no shell item for {path}"));
        }

        let none = std::ptr::null();
        let (unpin, pin) = if pinned {
            (none, item.cast_const())
        } else {
            (item.cast_const(), none)
        };
        let result = unsafe { list.modify(unpin, pin, EXPLORER_CALLER) };

        unsafe { ILFree(Some(item)) };

        result.ok().map_err(|e| e.to_string())
    }
}
