<script lang="ts">
import Icon from "@iconify/svelte"
import { fly, slide } from "svelte/transition"
import { tooltip } from "#lib/attachments/tooltip.js"
import { logoPainter } from "#lib/brand/ascii/sources.js"
import AsciiArt from "#lib/components/brand/AsciiArt.svelte"
import AsciiField from "#lib/components/brand/AsciiField.svelte"
import { i18n } from "#lib/i18n/i18n.svelte.js"
import {
  type AuthOptions,
  type IdentityProvider,
  probeAuth,
} from "#lib/matrix/auth.js"
import { discoverHomeserver } from "#lib/matrix/discovery.js"
import {
  DEFAULT_HOMESERVER,
  hasSignedIn,
  normalizeHomeserver,
  splitUserId,
} from "#lib/matrix/session.js"
import { duration, SHEET_MS } from "#lib/motion/durations.js"
import { sessionStore } from "#lib/store/session.svelte.js"

type Step = "identity" | "account" | "password"

const MATRIX_ICON = "simple-icons:matrix"

const HINT_DELAY_MS = 5000

const IDLE_EVENTS = ["pointermove", "pointerdown", "keydown", "wheel"]

const HOSTS = [
  { domain: "matrix.org", icon: MATRIX_ICON },
  { domain: "mozilla.org", icon: "simple-icons:mozilla" },
  { domain: "kde.org", icon: "simple-icons:kde" },
  { domain: "fedora.im", icon: "simple-icons:fedora" },
]

const BRAND_ICONS: Record<string, string> = {
  apple: "simple-icons:apple",
  facebook: "simple-icons:facebook",
  github: "simple-icons:github",
  gitlab: "simple-icons:gitlab",
  google: "simple-icons:google",
  twitter: "simple-icons:x",
}

let step = $state<Step>("identity")
let direction = $state(1)
let identity = $state("")
let domain = $state("")
let homeserver = $state("")
let methods = $state<AuthOptions | null>(null)
let resolving = $state<string | null>(null)
let unreachable = $state(false)
let userId = $state("")
let password = $state("")
let passwordBack = $state<Step>("account")
let redirectIcon = $state(MATRIX_ICON)
let redirectName = $state("")
let hinting = $state(false)

const firstRun = !hasSignedIn(localStorage)

const authorizing = $derived(sessionStore.status === "authorizing")
const signingIn = $derived(sessionStore.status === "signing-in")
const view = $derived(authorizing ? "browser" : step)
const account = $derived(splitUserId(userId))
const typed = $derived(
  identity.trim().startsWith("@") ? splitUserId(identity) : null,
)
const identityReady = $derived(
  typed
    ? typed.localpart !== "" && typed.domain !== null
    : identity.trim() !== "",
)
const providers = $derived(methods && !methods.oauth ? (methods.sso ?? []) : [])
const shift = $derived(32 * direction * (i18n.dir === "rtl" ? -1 : 1))
const showHint = $derived(
  hinting && view === "identity" && identity === "" && resolving === null,
)

$effect(() => {
  if (!firstRun || hinting || view !== "identity") {
    return
  }

  let timer = 0
  const wait = () => {
    clearTimeout(timer)
    timer = window.setTimeout(() => {
      hinting = true
    }, HINT_DELAY_MS)
  }

  wait()

  for (const name of IDLE_EVENTS) {
    addEventListener(name, wait, { passive: true })
  }

  return () => {
    clearTimeout(timer)

    for (const name of IDLE_EVENTS) {
      removeEventListener(name, wait)
    }
  }
})

const focus = (node: HTMLElement) => {
  node.focus()
}

const go = (next: Step, towards: 1 | -1) => {
  direction = towards
  sessionStore.error = null
  step = next
}

const resolve = async (input: string) =>
  input.includes("://")
    ? normalizeHomeserver(input)
    : ((await discoverHomeserver(input).catch(() => null)) ??
      normalizeHomeserver(input))

const redirect = (
  icon: string,
  name: string,
  options: { providerId?: string; register?: boolean } = {},
) => {
  if (!methods) {
    return
  }

  redirectIcon = icon
  redirectName = name
  direction = 1

  void sessionStore.loginWithRedirect(
    homeserver,
    methods,
    {
      title: i18n.t("auth.loopback.title"),
      body: i18n.t("auth.loopback.body"),
      lang: i18n.locale,
    },
    options,
  )
}

const choose = async (input: string, icon = MATRIX_ICON, register = false) => {
  const value = input.trim()

  if (value === "" || resolving !== null) {
    return
  }

  const user = value.startsWith("@") ? splitUserId(value) : null
  const target = user?.domain ?? value

  resolving = value
  unreachable = false
  sessionStore.error = null

  try {
    const base = await resolve(target)
    const found = await probeAuth(base).catch(() => null)

    if (!found || (!found.oauth && !found.sso && !found.password)) {
      unreachable = true
      return
    }

    homeserver = base
    methods = found
    domain = target.includes("://") ? new URL(base).host : target

    if (found.oauth || !found.password) {
      redirect(icon, domain, { register })
      return
    }

    if (user) {
      userId = value
      passwordBack = "identity"
      go("password", 1)
      return
    }

    passwordBack = "account"
    go("account", 1)
  } finally {
    resolving = null
  }
}

const providerIcon = (provider: IdentityProvider) =>
  (provider.brand && BRAND_ICONS[provider.brand]) || null

const cancel = () => {
  direction = -1
  sessionStore.cancelRedirect()
}

const submitIdentity = (event: SubmitEvent) => {
  event.preventDefault()

  if (identityReady) {
    void choose(identity)
  }
}

const submitAccount = (event: SubmitEvent) => {
  event.preventDefault()

  if (account.localpart !== "") {
    go("password", 1)
  }
}

const submitPassword = async (event: SubmitEvent) => {
  event.preventDefault()

  if (password === "" || signingIn) {
    return
  }

  await sessionStore.login(homeserver, account.localpart, password)
}

const reveal = (event: FocusEvent) => {
  const field = event.currentTarget as HTMLElement

  field.scrollIntoView({ block: "center" })
}
</script>

{#snippet back(label: string, to: Step)}
  <button
    type="button"
    class="btn btn-ghost btn-sm max-w-full self-start gap-1.5 px-2 font-medium"
    aria-label={`${i18n.t("ui.back")}: ${label}`}
    onclick={() => go(to, -1)}
  >
    <Icon icon="lucide:arrow-left" class="size-4 shrink-0 rtl:-scale-x-100" />
    <span class="truncate">{label}</span>
  </button>
{/snippet}

{#snippet next(disabled: boolean, pending: boolean)}
  <button
    type="submit"
    class="btn btn-primary btn-square join-item"
    aria-label={i18n.t("auth.next")}
    {@attach tooltip(i18n.t("auth.next"))}
    {disabled}
  >
    {#if pending}
      <span class="loading loading-spinner loading-sm"></span>
    {:else}
      <Icon icon="lucide:arrow-right" class="size-5 rtl:-scale-x-100" />
    {/if}
  </button>
{/snippet}

{#snippet logo(icon: string | null, name: string, pending: boolean, onclick: () => void)}
  <button
    type="button"
    class="btn btn-circle btn-lg"
    aria-label={i18n.t("auth.continueWith", { name })}
    {@attach tooltip(i18n.t("auth.continueWith", { name }))}
    disabled={resolving !== null}
    {onclick}
  >
    {#if pending}
      <span class="loading loading-spinner loading-sm"></span>
    {:else if icon}
      <Icon {icon} class="size-6" />
    {:else}
      <span class="font-bold text-lg">{name.slice(0, 1)}</span>
    {/if}
  </button>
{/snippet}

{#snippet hint()}
  <span class="pointer-events-none absolute -inset-1 text-success" aria-hidden="true">
    <svg class="size-full -rotate-90" viewBox="0 0 100 100" fill="none">
      <circle
        class="animate-draw"
        cx="50"
        cy="50"
        r="48"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-dasharray="1"
        pathLength="1"
        vector-effect="non-scaling-stroke"
      />
    </svg>
  </span>
  <span
    class="absolute inset-x-0 top-full z-10 h-0"
    transition:fly={{ y: -8, duration: duration(SHEET_MS), delay: duration(500) }}
  >
    <button
      type="button"
      class={[
        "menu-surface absolute start-0 top-3.25 flex w-max cursor-pointer items-center gap-1.5",
        "rounded-field px-3 py-2 text-xs",
      ]}
      onclick={() => choose(DEFAULT_HOMESERVER, MATRIX_ICON, true)}
    >
      <span class="text-muted">{i18n.t("auth.firstRun.question")}</span>
      <span class="font-semibold text-success">{i18n.t("auth.firstRun.start")}</span>
    </button>
    <span class="hint-arrow absolute inset-x-0 top-2 mx-auto size-2.5 rotate-45"></span>
  </span>
{/snippet}

<main class="relative isolate flex h-full flex-col overflow-hidden">
  <AsciiField class="absolute inset-0 -z-10 size-full" />
  <div class="vignette absolute inset-0 -z-10" aria-hidden="true"></div>

  <div class="flex min-h-0 flex-1 flex-col overflow-y-auto overflow-x-hidden">
    <div
      class={[
        "mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center",
        "gap-8 px-6 py-10 short:gap-4 short:py-4",
      ]}
    >
      <header class="flex w-full flex-col items-center gap-4 text-center">
        <AsciiArt
          paint={logoPainter}
          cols={64}
          rows={34}
          interactive
          class="w-full max-w-56 cursor-crosshair short:max-w-28"
        />
        <h1 class="font-black text-7xl leading-none tracking-tighter uppercase short:text-5xl">
          Eris
        </h1>
      </header>

      <section
        class={[
          "w-full overflow-hidden rounded-box border border-base-content/10",
          "bg-base-100/50 p-6 backdrop-blur-sm",
        ]}
      >
        <div class="grid">
          {#key view}
            <div
              class="col-start-1 row-start-1 flex min-w-0 flex-col gap-4"
              in:fly={{ x: shift, duration: duration(SHEET_MS), delay: duration(60) }}
              out:fly={{ x: -shift, duration: duration(SHEET_MS) }}
            >
              {#if view === "identity"}
                <form class="flex flex-col gap-3" onsubmit={submitIdentity}>
                  <p class="text-center text-muted text-sm">{i18n.t("auth.subtitle")}</p>
                  <div class="join w-full">
                    <input
                      class="input join-item w-full"
                      type="text"
                      inputmode="email"
                      autocomplete="username"
                      autocapitalize="none"
                      spellcheck="false"
                      aria-label={i18n.t("auth.identity")}
                      placeholder={i18n.t("auth.identity")}
                      readonly={resolving !== null}
                      onfocus={reveal}
                      bind:value={identity}
                      {@attach focus}
                    />
                    {@render next(
                      !identityReady || resolving !== null,
                      resolving !== null && resolving === identity.trim(),
                    )}
                  </div>
                </form>

                {#if unreachable}
                  <p class="text-center text-error text-sm" role="alert">
                    {i18n.t("auth.server.unreachable")}
                  </p>
                {/if}

                <div class="divider my-0 text-muted text-sm">{i18n.t("auth.or")}</div>

                <div class="flex flex-wrap justify-center gap-3">
                  {#each HOSTS as host (host.domain)}
                    <span class="relative">
                      {@render logo(host.icon, host.domain, resolving === host.domain, () =>
                        choose(host.domain, host.icon),
                      )}
                      {#if showHint && host.domain === DEFAULT_HOMESERVER}
                        {@render hint()}
                      {/if}
                    </span>
                  {/each}
                </div>

                {#if showHint}
                  <div class="-mt-4 h-11" aria-hidden="true" transition:slide={{ duration: duration(SHEET_MS) }}></div>
                {/if}
              {:else if view === "account"}
                <form class="flex flex-col gap-3" onsubmit={submitAccount}>
                  {@render back(domain, "identity")}
                  <div class="join w-full">
                    <input
                      class="input join-item w-full"
                      type="text"
                      autocomplete="username"
                      autocapitalize="none"
                      spellcheck="false"
                      aria-label={i18n.t("friends.add.userId")}
                      placeholder={i18n.t("friends.add.userId")}
                      onfocus={reveal}
                      bind:value={userId}
                      {@attach focus}
                    />
                    {@render next(account.localpart === "", false)}
                  </div>
                </form>

                {#if providers.length > 0}
                  <div class="divider my-0 text-muted text-sm">{i18n.t("auth.or")}</div>
                  <div class="flex flex-wrap justify-center gap-3">
                    {#each providers as provider (provider.id)}
                      {@const icon = providerIcon(provider)}
                      {@render logo(icon, provider.name, false, () =>
                        redirect(icon ?? MATRIX_ICON, provider.name, {
                          providerId: provider.id,
                        }),
                      )}
                    {/each}
                  </div>
                {/if}
              {:else if view === "password"}
                <form class="flex flex-col gap-3" onsubmit={submitPassword}>
                  {@render back(`@${account.localpart}:${domain}`, passwordBack)}
                  <input
                    class="input w-full"
                    type="password"
                    autocomplete="current-password"
                    aria-label={i18n.t("auth.password")}
                    placeholder={i18n.t("auth.password")}
                    disabled={signingIn}
                    onfocus={reveal}
                    bind:value={password}
                    {@attach focus}
                  />
                  <button
                    type="submit"
                    class="btn btn-primary"
                    disabled={password === "" || signingIn}
                  >
                    {#if signingIn}
                      <span class="loading loading-spinner loading-sm"></span>
                    {:else}
                      {i18n.t("auth.signIn")}
                    {/if}
                  </button>
                </form>
              {:else}
                <div class="flex flex-col items-center gap-5 py-2 text-center" aria-live="polite">
                  <div class="relative grid size-20 place-items-center">
                    <span class="absolute inset-0 animate-ripple rounded-full bg-primary/25"></span>
                    <span class="relative grid size-20 place-items-center rounded-full bg-base-200">
                      <Icon icon={redirectIcon} class="size-9" />
                    </span>
                  </div>
                  <div class="flex flex-col gap-1">
                    <p class="font-semibold">{i18n.t("auth.redirect.waiting")}</p>
                    <p class="text-muted text-sm">{redirectName}</p>
                  </div>
                  <button type="button" class="btn btn-ghost" onclick={cancel}>
                    {i18n.t("ui.cancel")}
                  </button>
                </div>
              {/if}

              {#if sessionStore.error && view !== "browser"}
                <p class="text-center text-error text-sm" role="alert">
                  {i18n.text(sessionStore.error)}
                </p>
              {/if}
            </div>
          {/key}
        </div>
      </section>
    </div>
  </div>
</main>
