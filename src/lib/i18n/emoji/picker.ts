import type { I18n } from "emoji-picker-element/shared"
import de from "emoji-picker-element-data/de/cldr/data.json?url"
import en from "emoji-picker-element-data/en/cldr/data.json?url"
import es from "emoji-picker-element-data/es/cldr/data.json?url"
import fi from "emoji-picker-element-data/fi/cldr/data.json?url"
import fr from "emoji-picker-element-data/fr/cldr/data.json?url"
import it from "emoji-picker-element-data/it/cldr/data.json?url"
import ja from "emoji-picker-element-data/ja/cldr/data.json?url"
import ko from "emoji-picker-element-data/ko/cldr/data.json?url"
import nl from "emoji-picker-element-data/nl/cldr/data.json?url"
import pt from "emoji-picker-element-data/pt/cldr/data.json?url"
import ru from "emoji-picker-element-data/ru/cldr/data.json?url"
import uk from "emoji-picker-element-data/uk/cldr/data.json?url"
import vi from "emoji-picker-element-data/vi/cldr/data.json?url"
import zh from "emoji-picker-element-data/zh/cldr/data.json?url"
import type { LocaleTag } from "../locales"

type Strings = () => Promise<{ default: I18n }>

const DATA: Partial<Record<LocaleTag, string>> = {
  de,
  en,
  es,
  fi,
  fr,
  it,
  ja,
  ko,
  nl,
  "pt-BR": pt,
  ru,
  uk,
  vi,
  "zh-Hans": zh,
}

const STRINGS: Partial<Record<LocaleTag, Strings>> = {
  de: () => import("emoji-picker-element/i18n/de.js"),
  en: () => import("emoji-picker-element/i18n/en.js"),
  es: () => import("emoji-picker-element/i18n/es.js"),
  fa: () => import("emoji-picker-element/i18n/fa.js"),
  fr: () => import("emoji-picker-element/i18n/fr.js"),
  it: () => import("emoji-picker-element/i18n/it.js"),
  ja: () => import("emoji-picker-element/i18n/ja.js"),
  ko: () => import("./ko"),
  nl: () => import("emoji-picker-element/i18n/nl.js"),
  "pt-BR": () => import("emoji-picker-element/i18n/pt_BR.js"),
  ru: () => import("emoji-picker-element/i18n/ru_RU.js"),
  vi: () => import("emoji-picker-element/i18n/vi.js"),
  "zh-Hans": () => import("emoji-picker-element/i18n/zh_CN.js"),
}

export const emojiPickerOptions = async (locale: LocaleTag) => {
  const dataLocale = DATA[locale] ? locale : "en"
  const strings =
    STRINGS[locale] ?? (() => import("emoji-picker-element/i18n/en.js"))

  return {
    locale: dataLocale,
    dataSource: DATA[dataLocale] ?? en,
    i18n: (await strings()).default,
  }
}
