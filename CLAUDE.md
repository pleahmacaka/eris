# Eris

Eris is a desktop environment built as one Tauri 2 app: the Windows shell (dock, top bar, launcher, notification center), the file explorer and the terminal. Paired devices share files over P2P.

## Stack

- SvelteKit with `adapter-static`, Svelte 5 runes, TailwindCSS v4, DaisyUI with the custom `eris-light`/`eris-dark` themes in `apps/eris/src/app.css`.
- Icons through `@iconify/svelte` plus `vite-plugin-iconify-embed`; write icon names as full literals.
- Paraglide messages in `packages/i18n/messages/{en,ko}.json` plus one folder per desktop area (`messages/<area>/{en,ko}.json`, keys prefixed `<area>_`, listed in `packages/i18n/project.inlang/settings.json`); every UI string goes through `m.*()` from `@eris/i18n/messages.js`.
- bun workspaces with the isolated linker, cargo for Rust. Each package declares every dependency it imports.

## Layout

- `apps/eris`: the one Tauri app that builds `eris.exe`. `src/routes` and `src-tauri` hold only routes and wiring.
- `apps/installer`: the separate installer app (component choice, change and uninstall on Windows, Linux and macOS).
- `packages/*`: Svelte and TypeScript packages consumed from source (`"exports": { "./*": "./src/*" }`). Inside a package, `#lib/*` points at its own `src`; across packages, import `@eris/<name>/<path>` with the file extension.
  - `i18n`: paraglide project, messages and generated output.
  - `core`: platform, logging, native calls, shared settings stores, the components file API (`components.ts`).
  - `ui`: shared components, motion, the context menu, shared settings rows, the updater UI.
  - `shell`: shell windows, desktop settings and device pairing (`devices/`).
  - `files`, `terminal`, `viewer`: the explorer, the terminal and the 3D model viewer.
- Package dependencies only point down: `ui`, `core` and `i18n` never import `shell`, `files`, `terminal` or `viewer`.
- `crates/*`: Rust crates. `shell` (`eris-shell`, Windows shell commands and the `handler!` macro), `files` and `terminal` (Tauri plugins), `net` (iroh P2P), `window-kit` (every window is built through it), `is-screen-sharing` (generic and publishable; every other crate sets `publish = false`).
- The app crate `apps/eris/src-tauri/src` holds wiring only: the P2P endpoint (`net.rs`), the tray (`tray.rs`), launch arguments (`launch.rs`) and the files host (`files_host.rs`).
- Tauri plugin crates stay direct dependencies of the app crate, because the capability files can only grant permissions of direct dependencies.

## Commands

- `bun run dev`: run the desktop app (`tauri dev` in `apps/eris`).
- `bun run check`: vite build plus svelte-check for every app. Must end with 0 errors and 0 warnings.
- `bunx biome check --write .`: format and lint.
- `cargo fmt --all` and `cargo clippy --workspace --all-targets`: both must be clean.
- `bun test packages`: unit tests in each package's `tests/`, mirroring its `src/`.

## Architecture

- Components are chosen in `~/.eris/desktop.json` (`shell`, `files` and `terminal`), read once at startup (`crates/shell/src/components.rs`); the settings window (`/shell/settings`, opened with `openDesktopSettings` or from the tray) and the installer write it. The shell is Windows-only and off by default.
- The main window stays hidden. It starts the P2P endpoint through `roster.start()` (`packages/shell/src/devices/roster.svelte.ts`) and keeps running with the tray.
- Shell windows are `create:false` templates in `apps/eris/src-tauri/tauri.conf.json` with routes under `apps/eris/src/routes/shell/*`; their code lives in `packages/shell` and `crates/shell`.
- The file explorer (`packages/files`, `crates/files`) and terminal (`packages/terminal`, `crates/terminal`) run as child windows. File sharing runs on the single `eris-net` endpoint and its paired-device roster.
- The shell hides the Windows taskbar while it runs; startup with the shell off restores a taskbar left hidden by a forced exit. Develop shell features with `--headless` first, because a running shell owns the taskbar.

## UI rules

- Island layout: `base-200` background with `rounded-box border border-base-300 bg-base-100` blocks. No horizontal divider lines inside a block.
- Selected items use `bg-primary/8 text-primary`. Motion stays at 120 to 200 ms.
- No px and no arbitrary Tailwind values.
- Settings rows carry a plain title and self-explanatory options only, without hint text. Every row explains itself through the `tip` of `SettingRow` (a one-sentence tooltip on hover and keyboard focus saying what the setting changes).

## Release

- The version lives in `apps/eris/package.json`, `apps/eris/src-tauri/tauri.conf.json` and `apps/eris/src-tauri/Cargo.toml`; keep them equal.
- Pushing to `main` runs `.github/workflows/release.yml`. When no release exists for the current version, it builds Windows (NSIS setup and installer), Linux (deb, AppImage and installer) and macOS (dmg, updater bundle and installer), and publishes a release tagged with the bare version, such as `0.2.0` without a `v`, with `latest.json` for the updater.
- Bump the version in all three files to ship a new release.
- Commits are one conventional-commit subject line.
