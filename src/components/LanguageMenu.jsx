import { Languages } from "lucide-react";
import { useLanguage } from "../i18n/LanguageContext";
import { LANGUAGES } from "../i18n/translate";

// The phone's own picker opens on tap: an invisible select covers the button
export default function LanguageMenu({
  onPick,
  className = "",
  iconSize = 13,
}) {
  const { lang, t } = useLanguage();
  return (
    <div
      className={`relative font-bold rounded-lg transition flex items-center gap-1 focus-within:ring-2 focus-within:ring-indigo-300 ${className}`}
    >
      <Languages size={iconSize} />
      {LANGUAGES[lang].short}
      <select
        value={lang}
        onChange={(e) => onPick(e.target.value)}
        aria-label={t("language")}
        title={t("language")}
        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer text-base text-slate-800"
      >
        {Object.entries(LANGUAGES).map(([code, { name }]) => (
          <option key={code} value={code}>
            {name}
          </option>
        ))}
      </select>
    </div>
  );
}
