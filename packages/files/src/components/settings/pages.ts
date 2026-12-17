import { m } from "@eris/i18n/messages.js"

export type FilesPage =
  | "files-general"
  | "files-decor"
  | "files-sidebar"
  | "files-menu"
  | "files-default"
  | "files-terminal"
  | "files-transcribe"
  | "files-about"

export const FILES_PAGES: { id: FilesPage; icon: string; label: string }[] = [
  {
    id: "files-general",
    icon: "lucide:settings-2",
    label: m.files_settings_pages_general(),
  },
  {
    id: "files-decor",
    icon: "lucide:highlighter",
    label: m.files_settings_pages_decor(),
  },
  {
    id: "files-sidebar",
    icon: "lucide:panel-left",
    label: m.files_settings_pages_sidebar(),
  },
  {
    id: "files-menu",
    icon: "lucide:square-menu",
    label: m.files_settings_pages_context_menu(),
  },
  {
    id: "files-default",
    icon: "lucide:folder-check",
    label: m.files_settings_pages_default_app(),
  },
  {
    id: "files-terminal",
    icon: "lucide:square-terminal",
    label: m.files_settings_pages_terminal(),
  },
  {
    id: "files-transcribe",
    icon: "lucide:audio-lines",
    label: m.files_settings_pages_transcribe(),
  },
  {
    id: "files-about",
    icon: "lucide:info",
    label: m.files_settings_pages_about(),
  },
]

export const isFilesPage = (page: string): page is FilesPage =>
  FILES_PAGES.some(entry => entry.id === page)
