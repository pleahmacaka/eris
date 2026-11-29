<script lang="ts">
import { settings } from "@atrix/core/store/settings.svelte.ts"
import { m } from "@atrix/i18n/messages.js"
import { getLocale } from "@atrix/i18n/runtime.js"
import Segmented from "@atrix/ui/Segmented.svelte"
import SettingRow from "@atrix/ui/SettingRow.svelte"

const compact = new Intl.NumberFormat(getLocale(), { notation: "compact" })

const CAPS = [0, 100_000, 300_000, 1_000_000].map(cap => ({
  id: String(cap),
  label: cap ? compact.format(cap) : m.mail_token_cap_off(),
}))
</script>

<SettingRow title={m.mail_token_cap()} tip={m.mail_token_cap_tip()}>
  <Segmented
    label={m.mail_token_cap()}
    items={CAPS}
    value={String(settings.mailTokenCap)}
    onpick={id => settings.setMailTokenCap(Number(id))}
  />
</SettingRow>