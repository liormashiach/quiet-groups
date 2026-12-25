import { TRANSLATIONS } from "./translations";

export const DEFAULT_LANG = "he";

// To add a language: its texts in translations.js, a line here, and its code in
// the check on profiles.language in the database.
export const LANGUAGES = {
  he: { name: "עברית", short: "עב", locale: "he-IL", rtl: true },
  ar: {
    name: "العربية",
    short: "ع",
    locale: "ar-IL-u-nu-latn", // 123 rather than ١٢٣, as is usual in Israel
    rtl: true,
  },
  ru: { name: "Русский", short: "RU", locale: "ru-RU" },
  en: { name: "English", short: "EN", locale: "en-US" },
};

export const isSupportedLang = (lang) => Object.hasOwn(LANGUAGES, lang);

export const isRtlLang = (lang) => Boolean(LANGUAGES[lang]?.rtl);

export const localeOf = (lang) =>
  (LANGUAGES[lang] || LANGUAGES[DEFAULT_LANG]).locale;

// A text that depends on a number is an object with a form per plural category,
// for example { one: "{count} день", few: "{count} дня", other: "{count} дней" }
function pickForm(value, lang, vars) {
  if (typeof value?.other !== "string") return value;
  const category = new Intl.PluralRules(lang).select(
    Number(vars.count ?? vars.days),
  );
  return value[category] ?? value.other;
}

function lookup(lang, path, vars) {
  const value = path
    .split(".")
    .reduce((cur, part) => cur?.[part], TRANSLATIONS[lang]);
  return pickForm(value, lang, vars);
}

// Text in a given language, falling back to Hebrew and then to the key itself.
// Components use t() from useLanguage; this is for text meant for someone else.
export function translate(lang, path, vars = {}) {
  const text = [
    lookup(lang, path, vars),
    lookup(DEFAULT_LANG, path, vars),
    path,
  ].find((value) => typeof value === "string");
  return Object.entries(vars).reduce(
    (acc, [k, v]) => acc.replaceAll(`{${k}}`, String(v)),
    text,
  );
}
