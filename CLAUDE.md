# Atrix

Atrix ships as two installable products built from one Tauri 2 app. Atrix DE is a complete desktop environment on its own: the Windows shell (dock, top bar, launcher, panel, notification center), the file explorer and the terminal. Atrix AI is the desktop and web client for coding-agent harnesses (Claude Agent, Codex and others) over ACP plus every AI-native feature: paired devices drive a desktop's harnesses over P2P, and sessions share a markdown knowledge graph and message each other through Atrix. DE features that depend on Atrix AI (the launcher's Atrix group and knowledge links) stay hidden while Atrix AI is off; device pairing for file sharing lives in both Atrix DE settings and Atrix AI settings.

## Stack

- SvelteKit with `adapter-static`, Svelte 5 runes, TailwindCSS v4, DaisyUI with the custom `atrix-light`/`atrix-dark` themes in `apps/atrix/src/app.css`.
- Icons through `@iconify/svelte` plus `vite-plugin-iconify-embed`; write icon names as full literals.
- Paraglide messages in `packages/i18n/messages/{en,ko}.json` plus one folder per desktop area (`messages/<area>/{en,ko}.json`, keys prefixed `<area>_`, listed in `packages/i18n/project.inlang/settings.json`); every UI string goes through `m.*()` from `@atrix/i18n/messages.js`.
- bun workspaces with the isolated linker, cargo for Rust. Each package declares every dependency it imports.

## Layout

- `apps/atrix`: the one Tauri app that builds `atrix.exe`. `src/routes` and `src-tauri` hold only routes and wiring.
- `apps/installer`: the separate installer app (component choice, change and uninstall on Windows, Linux and macOS).
- `packages/*`: Svelte and TypeScript packages consumed from source (`"exports": { "./*": "./src/*" }`). Inside a package, `#lib/*` points at its own `src`; across packages, import `@atrix/<name>/<path>` with the file extension.
  - `i18n`: paraglide project, messages and generated output.
  - `core`: platform, logging, native calls, shared settings stores, the components file API (`components.ts`).
  - `ui`: shared components, motion, the context menu, shared settings rows, the updater UI.
  - `host`: the runtime that keeps running with Atrix AI off: ACP host, P2P, knowledge, calendar data, channels, harness data, device pairing, the rich editor.
  - `calendar`: calendar views over `host`.
  - `ai`: Atrix AI screens (workspace, chat, knowledge, harness, settings).
  - `pcb`: PCB views plus the derive scripts bundled as app resources.
  - `shell`: Atrix DE shell windows and DE settings.
  - `files`, `terminal`, `viewer`: the explorer, the terminal and the 3D model viewer.
- Package dependencies only point down: `ai` and `shell` never import each other, and `ui`, `core` and `i18n` never import `host` or anything above it. The app route composes them, for example the Android files page passed into `Workspace`.
- `crates/*`: Rust crates. `shell` (`atrix-shell`, Windows shell commands and the `handler!` macro), `files` and `terminal` (Tauri plugins), `net` (iroh P2P), `web` (wasm client), `calendar-sync` (Android), `window-kit` (every window is built through it), `acp-harness` and `is-screen-sharing` (generic and publishable; every other crate sets `publish = false`).
- The app crate `apps/atrix/src-tauri/src` holds the AI host core: process spawning (`agents.rs`), file access (`files.rs`), presence (`presence.rs`), MCP HTTP listener (`bridge.rs`), versitygw process (`kg.rs`), PCB derive (`pcb.rs`), Claude usage bridge (`claude_usage.rs`).
- Tauri plugin crates stay direct dependencies of the app crate, because the capability files can only grant permissions of direct dependencies.

## Commands

- `bun run dev`: run the desktop app (`tauri dev` in `apps/atrix`).
- `bun run check`: vite build plus svelte-check for every app. Must end with 0 errors and 0 warnings.
- `bunx biome check --write .`: format and lint.
- `cargo fmt --all` and `cargo clippy --workspace --all-targets`: both must be clean.
- `bun test packages`: unit tests in each package's `tests/`, mirroring its `src/`.

## Architecture

- `packages/host/src/acp/host.ts` (`Host`) owns ACP connections, sessions, the message postbox and the knowledge service. UI talks to it only through `HostView` (`packages/host/src/p2p/hostView.svelte.ts`) with `HostRequest`/`HostEvent` from `packages/host/src/p2p/protocol.ts`, so remote devices use the same path.
- Terminal sessions are mirrored from their files. Each harness kind is a `Source` adapter in `packages/host/src/acp/sources.ts` (presence, file location, line parser); `mirror.ts` is harness-agnostic. Add a harness by adding an adapter.
- Every session gets an HTTP MCP server named `atrix` (`bridge.ts`, `tools.ts`): `send_message`, `list_sessions` and the `kg_*` knowledge tools. The bearer token identifies the calling session.
- Knowledge documents live in versitygw (posix backend, sidecar metadata, versioning) under `~/.atrix/kg`. `packages/host/src/knowledge/store.ts` is the only write path: creates use `If-None-Match: *`, updates use `If-Match`, and the author is filled from the session. The schema is in `packages/host/src/knowledge/document.ts`; examples are in `packages/host/examples/knowledge`.
- versitygw is not bundled. The app runs `~/.atrix/bin/versitygw.exe` or `versitygw` on PATH.
- Components are chosen in `~/.atrix/desktop.json` (`agent` for Atrix AI; `shell`, `files` and `terminal` for Atrix DE), read once at startup (`crates/shell/src/components.rs`); the Atrix DE settings window (`/shell/settings`, opened with `openDesktopSettings`) and the installer write it. On Windows the shell or Atrix AI stays on; elsewhere Atrix AI is required. Atrix AI's own settings dialog holds no desktop settings. The shell is Windows-only and off by default; with Atrix AI off the main window stays hidden but keeps running as the host and bridge.
- Shell windows are `create:false` templates in `apps/atrix/src-tauri/tauri.conf.json` with routes under `apps/atrix/src/routes/shell/*`; their code lives in `packages/shell` and `crates/shell`. They are separate webviews: the root layout skips Atrix startup for them, and they reach Atrix data through the main window (`packages/host/src/p2p/float.svelte.ts` bridge, or main-window events such as the launcher's and `openDesktopSettings`).
- The file explorer (`packages/files`, `crates/files`) and terminal (`packages/terminal`, `crates/terminal`) run as child windows on desktop; the explorer is the `files` page on Android, and the terminal also backs the chat side panel. File sharing runs on the single `atrix-net` endpoint and its paired-device roster.
- The shell hides the Windows taskbar while it runs; startup with the shell off restores a taskbar left hidden by a forced exit. Develop shell features with `--headless` first, because a running shell owns the taskbar.

## UI rules

- Island layout: `base-200` background with `rounded-box border border-base-300 bg-base-100` blocks. No horizontal divider lines inside a block.
- Selected items use `bg-primary/8 text-primary`. Motion stays at 120 to 200 ms.
- No px and no arbitrary Tailwind values, except JSON Canvas node coordinates, which are pixels by spec.
- Settings rows carry a plain title and self-explanatory options only, without hint text. Every row explains itself through the `tip` of `SettingRow` (a one-sentence tooltip on hover and keyboard focus saying what the setting changes).
- Knowledge documents open locked; unlocking enables the Tiptap editor with autosave.

## Testing with live harnesses

- Use fresh sessions in a scratch folder. Codex runs on 6 Luna with Low effort; Claude runs on Haiku with Low effort.
- Never send test prompts into existing user sessions, and restore any setting changed during a test.

## Release

- The version lives in `apps/atrix/package.json`, `apps/atrix/src-tauri/tauri.conf.json` and `apps/atrix/src-tauri/Cargo.toml`; keep them equal.
- Pushing to `main` runs `.github/workflows/release.yml`. When no release exists for the current version, it builds Windows (NSIS setup and installer), Linux (deb, AppImage and installer), macOS (dmg, updater bundle and installer) and Android (arm64 APK), and publishes a release tagged with the bare version, such as `0.2.0` without a `v`, with `latest.json` for the updater.
- Bump the version in all three files to ship a new release.
- Commits are one conventional-commit subject line.
