// Nexus Realm
// File: i18n/languages.ts
// Purpose: All languages of Discord plus Kurdish.

import type { Translation } from "./en";
import bg from "./locales/bg";
import cs from "./locales/cs";
import da from "./locales/da";
import de from "./locales/de";
import el from "./locales/el";
import enGB from "./locales/en-GB";
import es419 from "./locales/es-419";
import esES from "./locales/es-ES";
import fi from "./locales/fi";
import fr from "./locales/fr";
import hi from "./locales/hi";
import hr from "./locales/hr";
import hu from "./locales/hu";
import id from "./locales/id";
import it from "./locales/it";
import ja from "./locales/ja";
import ko from "./locales/ko";
import ku from "./locales/ku";
import lt from "./locales/lt";
import nl from "./locales/nl";
import no from "./locales/no";
import pl from "./locales/pl";
import ptBR from "./locales/pt-BR";
import ro from "./locales/ro";
import ru from "./locales/ru";
import svSE from "./locales/sv-SE";
import th from "./locales/th";
import tr from "./locales/tr";
import uk from "./locales/uk";
import vi from "./locales/vi";
import zhCN from "./locales/zh-CN";
import zhTW from "./locales/zh-TW";

export const LANGUAGE_NAMES: Record<string, string> = {
    id: "Bahasa Indonesia",
    da: "Dansk",
    de: "Deutsch",
    "en-GB": "English, UK",
    "en-US": "English, US",
    "es-ES": "Español",
    "es-419": "Español, LATAM",
    fr: "Français",
    hr: "Hrvatski",
    it: "Italiano",
    ku: "Kurdî (Kurmancî)",
    lt: "Lietuviškai",
    hu: "Magyar",
    nl: "Nederlands",
    no: "Norsk",
    pl: "Polski",
    "pt-BR": "Português do Brasil",
    ro: "Română",
    fi: "Suomi",
    "sv-SE": "Svenska",
    vi: "Tiếng Việt",
    tr: "Türkçe",
    cs: "Čeština",
    el: "Ελληνικά",
    bg: "Български",
    ru: "Русский",
    uk: "Українська",
    hi: "हिन्दी",
    th: "ไทย",
    "zh-CN": "简体中文",
    "zh-TW": "繁體中文",
    ja: "日本語",
    ko: "한국어"
};

export const TRANSLATIONS: Record<string, Translation> = {
    bg,
    cs,
    da,
    de,
    el,
    "en-GB": enGB,
    "es-419": es419,
    "es-ES": esES,
    fi,
    fr,
    hi,
    hr,
    hu,
    id,
    it,
    ja,
    ko,
    ku,
    lt,
    nl,
    no,
    pl,
    "pt-BR": ptBR,
    ro,
    ru,
    "sv-SE": svSE,
    th,
    tr,
    uk,
    vi,
    "zh-CN": zhCN,
    "zh-TW": zhTW
};
