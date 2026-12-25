import React, { createContext, useContext, useState, useEffect } from "react";
import { TRANSLATIONS } from "./translations";

const LanguageContext = createContext(null);

export function LanguageProvider({ children }) {
  const [lang, setLang] = useState(() => {
    try {
      return localStorage.getItem("qg_lang") === "en" ? "en" : "he";
    } catch {
      return "he";
    }
  });

  const isRTL = lang === "he";
  const locale = lang === "en" ? "en-US" : "he-IL";

  useEffect(() => {
    try {
      localStorage.setItem("qg_lang", lang);
    } catch {
      // ignore storage errors
    }
    document.documentElement.lang = lang;
    document.documentElement.dir = isRTL ? "rtl" : "ltr";
  }, [lang, isRTL]);

  function t(path, vars = {}) {
    const parts = path.split(".");
    let cur = TRANSLATIONS[lang] || TRANSLATIONS.he;
    for (const part of parts) {
      cur = cur?.[part];
    }
    if (typeof cur !== "string") {
      let fb = TRANSLATIONS.he;
      for (const part of parts) {
        fb = fb?.[part];
      }
      cur = typeof fb === "string" ? fb : path;
    }
    return Object.entries(vars).reduce(
      (acc, [k, v]) => acc.replaceAll(`{${k}}`, String(v)),
      cur,
    );
  }

  function toggleLang() {
    setLang((prev) => (prev === "he" ? "en" : "he"));
  }

  return (
    <LanguageContext.Provider
      value={{ lang, setLang, toggleLang, isRTL, locale, t }}
    >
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
