<script lang="ts">
import Icon from "@iconify/svelte"
import Logo from "#lib/components/brand/Logo.svelte"
import LanguageMenu from "#lib/components/i18n/LanguageMenu.svelte"
import type { LocaleInfo } from "#lib/i18n/locales.js"
import { pageLinks, REPO } from "#lib/landing/content.js"
import type { Copy } from "#lib/server/copy.js"

type Props = { locale: LocaleInfo; t: Copy["nav"]; path?: string }

let { locale, t, path = "" }: Props = $props()

const links = $derived(pageLinks(t, path))
</script>

<header
  class={[
    "absolute inset-x-6 top-6 z-10 flex flex-wrap items-center justify-between gap-x-4 gap-y-2",
    "sm:inset-x-10 sm:top-8",
  ]}
>
  {#if path === ""}
    <Logo class="size-6" />
  {:else}
    <a class="btn btn-ghost btn-sm btn-square -ms-2" href="../" aria-label={t.home}>
      <Logo class="size-6" />
    </a>
  {/if}

  <nav class="order-last -mx-3 w-full md:order-none md:mx-0 md:w-auto" aria-label={t.main}>
    <ul class="flex flex-wrap gap-1">
      {#each links as link (link.href)}
        <li>
          <a
            class={[
              "btn btn-ghost btn-sm whitespace-nowrap",
              !link.current && "text-base-content/70",
            ]}
            href={link.href}
            aria-current={link.current ? "page" : undefined}
          >
            {link.label}
          </a>
        </li>
      {/each}
    </ul>
  </nav>

  <div class="flex items-center gap-1">
    <LanguageMenu current={locale} label={t.language} {path} />

    <a class="btn btn-ghost btn-sm btn-square" href={REPO} aria-label={t.source}>
      <Icon icon="lucide:github" class="size-4" />
    </a>
  </div>
</header>
