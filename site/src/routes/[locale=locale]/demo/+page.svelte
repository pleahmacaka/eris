<script lang="ts">
import "virtual:iconify-embed"
import "../../../app.css"
import Demo from "#lib/components/demo/Demo.svelte"
import SkipLink from "#lib/components/landing/SkipLink.svelte"
import Head from "#lib/components/seo/Head.svelte"
import type { PageProps } from "./$types"

let { data }: PageProps = $props()

const t = $derived(data.copy)
</script>

<Head meta={t.demo.meta} seo={data.seo} />

<SkipLink label={t.nav.skip} />

<Demo {t} />
