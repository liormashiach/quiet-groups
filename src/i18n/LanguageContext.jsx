import React, { createContext, useContext, useState, useEffect } from "react";
import {
  DEFAULT_LANG,
  isRtlLang,
  isSupportedLang,
  localeOf,
  translate,
} from "./translate";

const LanguageContext = createContext(null);

export function LanguageProvider({ children }) {
  const [lang, setLang] = useState(() => {
    try {
      const saved = localStorage.getItem("qg_lang");
      return isSupportedLang(saved) ? saved : DEFAULT_LANG;
    } catch {
      return DEFAULT_LANG;
    }
  });

  const isRTL = isRtlLang(lang);
  const locale = localeOf(lang);

  useEffect(() => {
    try {
      localStorage.setItem("qg_lang", lang);
    } catch {
      // ignore storage errors
    }
    document.documentElement.lang = lang;
    document.documentElement.dir = isRTL ? "rtl" : "ltr";
  }, [lang, isRTL]);

  const t = (path, vars) => translate(lang, path, vars);

  return (
    <LanguageContext.Provider value={{ lang, setLang, isRTL, locale, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error("useLanguage must be used within a LanguageProvider");
  }
  return ctx;
}
