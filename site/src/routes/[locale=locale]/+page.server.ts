import { logoArt } from "#lib/brand/ascii.js"
import { loadPage, localeEntries } from "#lib/server/page.js"
import type { EntryGenerator, PageServerLoad } from "./$types"

export const entries: EntryGenerator = localeEntries

export const load: PageServerLoad = event =>
  loadPage(event, "", (copy, locale) => [
    locale.name,
    copy.hero,
    copy.web.name,
    copy.installers.map(platform => platform.name),
    [...new Set(logoArt.layers.flatMap(layer => layer.rows).join(""))],
  ])
