import { useLanguage } from "../i18n/LanguageContext";
import { UNIT_ROLES } from "../utils/units";

// Three buttons: owner who lives there, tenant, or owner who rents it out
export default function RoleChoice({ value, onChange, disabled, unitName }) {
  const { t } = useLanguage();
  return (
    <div
      role="group"
      aria-label={t("roles.question", { unit: unitName })}
      className="grid grid-cols-3 gap-1.5"
    >
      {UNIT_ROLES.map((role) => (
        <button
          key={role}
          type="button"
          disabled={disabled}
          aria-pressed={value === role}
          onClick={() => onChange(role)}
          className={`px-1.5 py-2 rounded-lg text-[11px] leading-tight font-bold border disabled:opacity-50 ${
            value === role
              ? "bg-indigo-600 text-white border-indigo-600"
              : "bg-white text-slate-700 border-slate-300"
          }`}
        >
          {t(`roles.${role}`)}
        </button>
      ))}
    </div>
  );
}
