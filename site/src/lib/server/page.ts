import {
  LOCALES,
  type LocaleInfo,
  type LocaleTag,
  localeInfo,
} from "#lib/i18n/locales.js"
import { buildCopy, type Copy } from "#lib/server/copy.js"
import { copyText, fontHead } from "#lib/server/fonts.js"
import { loadCatalog } from "#lib/server/i18n/catalogs.js"
import { buildSeo } from "#lib/server/seo.js"

type PageEvent = {
  locals: App.Locals
  params: { locale: LocaleTag }
  url: URL
}

export const localeEntries = () =>
  LOCALES.map(locale => ({ locale: locale.tag }))

export const loadPage = async (
  { locals, params, url }: PageEvent,
  path: string,
  firstScreen: (copy: Copy, locale: LocaleInfo) => unknown,
) => {
  const locale = localeInfo(params.locale)
  const copy = buildCopy(locale.tag, await loadCatalog(locale.tag))
  const first = copyText(firstScreen(copy, locale))

  locals.fontHead = fontHead(locale.tag, first, first + copyText(copy))

  return { locale, copy, seo: buildSeo(url.origin, locale.tag, path) }
}
