import { DEMO_PATH } from "#lib/landing/content.js"
import { loadPage, localeEntries } from "#lib/server/page.js"
import type { EntryGenerator, PageServerLoad } from "./$types"

export const entries: EntryGenerator = localeEntries

export const load: PageServerLoad = event =>
  loadPage(event, DEMO_PATH, copy => {
    const { mock, screens } = copy.showcase

    return [
      copy.demo,
      screens.map(screen => screen.name),
      mock.nav,
      mock.channels,
      mock.threads.general,
      mock.placeholders.general,
      mock.members,
    ]
  })
