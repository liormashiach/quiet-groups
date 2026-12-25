import { useState } from "react";
import { ChevronDown, Coins } from "lucide-react";
import { useLanguage } from "../i18n/LanguageContext";
import { isExemptValue } from "../utils/amounts";

// The part of the payment form that sets a different amount for some units.
// value: { unitId: text typed by the manager }; empty means the regular amount.
export default function DifferentAmounts({
  units,
  regularAmount,
  value,
  onChange,
  previous = [], // [{ id, title, amounts }] payments to copy from
  followingCount = 0, // later payments of the same series
  applyToFollowing,
  onApplyToFollowing,
}) {
  const { t } = useLanguage();
  const count = Object.values(value).filter((v) => v !== "").length;
  const [isOpen, setIsOpen] = useState(count > 0);

  const setAmount = (unitId, text) => onChange({ ...value, [unitId]: text });

  function copyFrom(id) {
    const source = previous.find((p) => String(p.id) === id);
    if (!source) return;
    onChange(
      Object.fromEntries(
        Object.entries(source.amounts).map(([k, v]) => [k, String(v)]),
      ),
    );
  }

  return (
    <div className="bg-slate-50 rounded-xl border border-slate-200">
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        aria-expanded={isOpen}
        className="w-full flex items-center justify-between gap-2 p-3 text-xs font-bold text-slate-700"
      >
        <span className="flex items-center gap-1.5">
          <Coins size={14} className="text-indigo-600" />
          {count > 0 ? t("amounts.titleCount", { count }) : t("amounts.title")}
        </span>
        <ChevronDown
          size={15}
          className={`transition ${isOpen ? "rotate-180" : ""}`}
        />
      </button>

      {isOpen && (
        <div className="px-3 pb-3 space-y-2.5">
          <p className="text-[11px] text-slate-500">{t("amounts.hint")}</p>

          {previous.length > 0 && (
            <select
              value=""
              onChange={(e) => copyFrom(e.target.value)}
              aria-label={t("amounts.copyFrom")}
              className="w-full border bg-white p-2 rounded-lg text-xs"
            >
              <option value="">{t("amounts.copyFrom")}</option>
              {previous.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>
          )}

          <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 bg-white rounded-lg border border-slate-200">
            {units.map((unit) => {
              const text = value[unit.id] ?? "";
              const isExempt = isExemptValue(text);
              return (
                <div key={unit.id} className="flex items-center gap-2 p-2">
                  <span
                    dir="auto"
                    className={`flex-1 min-w-0 truncate text-xs ${text === "" ? "text-slate-600" : "font-bold text-slate-900"}`}
                  >
                    {unit.unitName}
                  </span>
                  {!isExempt && (
                    <input
                      type="number"
                      min="0"
                      max="999999"
                      step="any"
                      inputMode="decimal"
                      value={text}
                      placeholder={String(regularAmount || "")}
                      onChange={(e) => setAmount(unit.id, e.target.value)}
                      aria-label={t("amounts.amountFor", {
                        unit: unit.unitName,
                      })}
                      className="w-20 border px-2 py-1.5 rounded-lg text-xs text-center"
                    />
                  )}
                  <button
                    type="button"
                    aria-pressed={isExempt}
                    onClick={() => setAmount(unit.id, isExempt ? "" : "0")}
                    className={`text-[11px] px-2.5 py-1.5 rounded-lg border font-bold transition ${
                      isExempt
                        ? "bg-indigo-600 text-white border-indigo-600"
                        : "bg-white text-slate-500 border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    {t("amounts.exempt")}
                  </button>
                </div>
              );
            })}
          </div>

          {followingCount > 0 && (
            <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={applyToFollowing}
                onChange={(e) => onApplyToFollowing(e.target.checked)}
                className="w-4 h-4 accent-indigo-600 shrink-0"
              />
              {t("amounts.applyToFollowing", { count: followingCount })}
            </label>
          )}
        </div>
      )}
    </div>
  );
}
