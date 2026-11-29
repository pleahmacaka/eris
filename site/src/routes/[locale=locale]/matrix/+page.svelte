<script lang="ts">
import "virtual:iconify-embed"
import "../../../app.css"
import Icon from "@iconify/svelte"
import { reveal } from "#lib/attachments/reveal.js"
import Backdrop from "#lib/components/brand/Backdrop.svelte"
import Footer from "#lib/components/landing/Footer.svelte"
import Header from "#lib/components/landing/Header.svelte"
import Section from "#lib/components/landing/Section.svelte"
import SkipLink from "#lib/components/landing/SkipLink.svelte"
import Head from "#lib/components/seo/Head.svelte"
import ThemePreviewBar from "#lib/components/theme/ThemePreviewBar.svelte"
import { MATRIX_ORG, MATRIX_PATH } from "#lib/landing/content.js"
import { ABOUT_ICONS, START_ICONS } from "#lib/landing/icons.js"
import type { PageProps } from "./$types"

let { data }: PageProps = $props()

const t = $derived(data.copy)

const SERVERS = [
  { domain: "matrix.org", user: "@alice:matrix.org" },
  { domain: "example.com", user: "@bob:example.com" },
]

const NODE = ["flex w-28 flex-col items-center gap-2 text-center", "sm:w-40"]

const BOX = [
  "flex size-16 items-center justify-center rounded-field border",
  "border-base-content/15 bg-base-100",
]

const CARD =
  "flex flex-col gap-2 rounded-box border border-base-content/10 bg-base-100/50 p-6"
</script>

<Head meta={t.about.meta} seo={data.seo} />

<SkipLink label={t.nav.skip} />

<Header locale={data.locale} t={t.nav} path={MATRIX_PATH} />

<main id="content">
  <section
    aria-labelledby="about-title"
    class="relative isolate overflow-hidden px-6 pt-40 pb-20"
  >
    <Backdrop />

    <div {@attach reveal} class="mx-auto flex max-w-4xl flex-col items-center gap-6 text-center">
      <h1
        id="about-title"
        class="wrap-break-word text-balance font-black text-5xl tracking-tighter sm:text-7xl"
      >
        {t.about.title}
      </h1>

      <p class="max-w-2xl text-balance text-base-content/70 text-lg">{t.about.lead}</p>

      <div
        class={[
          "panel-surface mt-6 flex w-full max-w-2xl items-start justify-between",
          "rounded-box border border-base-content/10 p-6 sm:p-10",
        ]}
      >
        {#each SERVERS as server, index (server.domain)}
          {#if index > 0}
            <div class="mt-4.5 flex min-w-2 flex-1 items-center justify-center">
              <span class="relative flex w-full items-center justify-center">
                <span class="absolute inset-x-0 h-0.25 bg-base-content/20" aria-hidden="true"></span>
                <span
                  class={[
                    "relative whitespace-nowrap rounded-full border border-base-content/15",
                    "bg-base-100 px-3 py-1 text-xs",
                  ]}
                >
                  {t.about.room}
                </span>
              </span>
            </div>
          {/if}

          <div class={NODE}>
            <span class={BOX}>
              <Icon icon="lucide:server" class={["size-7", index === 0 ? "text-primary" : "text-secondary"]} />
            </span>
            <span class="font-bold text-sm">{server.domain}</span>
            <span class="break-all text-base-content/60 text-xs" dir="ltr">{server.user}</span>
          </div>
        {/each}
      </div>
    </div>
  </section>

  <Section id="how" title={t.about.how.title} body={t.about.how.body}>
    <ul class="grid gap-3 sm:grid-cols-3">
      {#each t.about.how.items as item (item.id)}
        <li class={CARD}>
          <Icon icon={ABOUT_ICONS[item.id]} class="size-6 text-primary" />
          <h3 class="wrap-break-word font-bold text-lg">{item.title}</h3>
          <p class="text-base-content/70 text-sm">{item.body}</p>
        </li>
      {/each}
    </ul>
  </Section>

  <Section id="org" title={t.about.org.title} body={t.about.org.body} split>
    <div
      class={[
        "panel-surface flex flex-col items-start gap-4 rounded-box border",
        "border-base-content/10 p-6 sm:p-10",
      ]}
    >
      <span class="flex items-center gap-3">
        <span class={BOX}>
          <Icon icon="lucide:server" class="size-7 text-primary" />
        </span>
        <span class="font-bold text-2xl">matrix.org</span>
      </span>

      <p class="text-base-content/70">{t.about.org.note}</p>

      <a class="btn" href={MATRIX_ORG} rel="noopener">
        {t.about.org.visit}
        <Icon icon="lucide:arrow-up-right" class="size-4 rtl:-scale-x-100" />
      </a>
    </div>
  </Section>

  <Section id="start" title={t.about.start.title}>
    <ol class="grid gap-3 sm:grid-cols-3">
      {#each t.about.start.steps as step, index (step.id)}
        <li class={CARD}>
          <span class="flex items-center justify-between">
            <Icon icon={START_ICONS[step.id]} class="size-6 text-primary" />
            <span class="font-black text-base-content/20 text-3xl tabular-nums" aria-hidden="true">
              {index + 1}
            </span>
          </span>
          <h3 class="wrap-break-word font-bold text-lg">{step.title}</h3>
          <p class="text-base-content/70 text-sm">{step.body}</p>
        </li>
      {/each}
    </ol>

    <a class="btn btn-primary mt-6" href="../download/">
      <Icon icon="lucide:download" class="size-4" />
      {t.about.start.download}
    </a>
  </Section>
</main>

<Footer locale={data.locale} {t} path={MATRIX_PATH} />

<ThemePreviewBar t={t.themes} />
