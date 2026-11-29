<script lang="ts">
import "virtual:iconify-embed"
import "../../../app.css"
import { reveal } from "#lib/attachments/reveal.js"
import Backdrop from "#lib/components/brand/Backdrop.svelte"
import DownloadOptions from "#lib/components/landing/DownloadOptions.svelte"
import Footer from "#lib/components/landing/Footer.svelte"
import Header from "#lib/components/landing/Header.svelte"
import SkipLink from "#lib/components/landing/SkipLink.svelte"
import Head from "#lib/components/seo/Head.svelte"
import ThemePreviewBar from "#lib/components/theme/ThemePreviewBar.svelte"
import { DOWNLOAD_PATH } from "#lib/landing/content.js"
import type { PageProps } from "./$types"

let { data }: PageProps = $props()

const t = $derived(data.copy)
</script>

<Head meta={t.download.meta} seo={data.seo} />

<SkipLink label={t.nav.skip} />

<Header locale={data.locale} t={t.nav} path={DOWNLOAD_PATH} />

<main id="content">
  <section
    aria-labelledby="download-title"
    class="relative isolate overflow-hidden px-6 pt-40 pb-20 sm:pb-28"
  >
    <Backdrop />

    <div class="mx-auto flex max-w-6xl flex-col gap-12">
      <div {@attach reveal} class="flex flex-col items-center gap-6 text-center">
        <h1
          id="download-title"
          class="wrap-break-word text-balance font-black text-5xl tracking-tighter sm:text-7xl"
        >
          {t.download.title}
        </h1>

        <p class="max-w-2xl text-balance text-base-content/70 text-lg">{t.download.body}</p>
      </div>

      <div {@attach reveal}>
        <DownloadOptions {t} />
      </div>
    </div>
  </section>
</main>

<Footer locale={data.locale} {t} path={DOWNLOAD_PATH} />

<ThemePreviewBar t={t.themes} />
