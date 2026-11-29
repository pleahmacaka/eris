import { MATRIX_PATH } from "#lib/landing/content.js"
import { loadPage, localeEntries } from "#lib/server/page.js"
import type { EntryGenerator, PageServerLoad } from "./$types"

export const entries: EntryGenerator = localeEntries

export const load: PageServerLoad = event =>
  loadPage(event, MATRIX_PATH, (copy, locale) => [
    locale.name,
    copy.nav,
    copy.about,
  ])
