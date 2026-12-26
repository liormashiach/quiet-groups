import { useState } from "react";
import { X } from "lucide-react";
import { useLanguage } from "../i18n/LanguageContext";

// Offers one of my turns in return for someone else's
export default function SwapSheet({
  turn,
  choices,
  dateLabel,
  nameOf,
  onSend,
  onClose,
}) {
  const { t, isRTL } = useLanguage();
  const [chosenId, setChosenId] = useState(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    if (busy || !chosenId) return;
    setBusy(true);
    await onSend(
      turn,
      choices.find((c) => c.id === chosenId),
      message.trim(),
    );
    setBusy(false);
  }

  return (
    <div
      className="fixed inset-0 bg-black/50 flex items-end sm:items-center justify-center z-50"
      dir={isRTL ? "rtl" : "ltr"}
    >
      <form
        onSubmit={handleSubmit}
        className="bg-white w-full max-w-md p-5 rounded-t-2xl sm:rounded-2xl shadow-xl max-h-[85vh] flex flex-col gap-3"
      >
        <div className="flex justify-between items-start gap-2">
          <div>
            <h3 className="font-bold text-slate-800 text-base">
              {t("rotations.swapTitle", { title: turn.title })}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {t("rotations.swapHint", { date: dateLabel(turn) })}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("common.close")}
            className="text-slate-400 hover:text-slate-600"
          >
            <X size={18} />
          </button>
        </div>

        <div className="space-y-1.5 overflow-y-auto min-h-0">
          {choices.map((c) => (
            <label
              key={c.id}
              className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl border text-sm cursor-pointer ${
                chosenId === c.id
                  ? "bg-indigo-50 border-indigo-400"
                  : "bg-white border-slate-200"
              }`}
            >
              <input
                type="radio"
                name="swap-turn"
                checked={chosenId === c.id}
                onChange={() => setChosenId(c.id)}
                className="w-4 h-4 accent-indigo-600 shrink-0"
              />
              <span className="font-bold text-slate-800">{nameOf(c)}</span>
              <span className="text-xs text-slate-500">{dateLabel(c)}</span>
            </label>
          ))}
          {choices.length === 0 && (
            <p className="text-xs text-slate-500 py-3">
              {t("rotations.swapNobody")}
            </p>
          )}
        </div>

        {choices.length > 0 && (
          <>
            <input
              type="text"
              maxLength={200}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder={t("rotations.swapMessage")}
              aria-label={t("rotations.swapMessage")}
              className="w-full border border-slate-200 p-2.5 rounded-xl text-sm"
            />
            <button
              type="submit"
              disabled={busy || !chosenId}
              className="bg-indigo-600 text-white py-2.5 rounded-xl text-sm font-bold disabled:opacity-50"
            >
              {busy ? t("common.saving") : t("rotations.swapSend")}
            </button>
          </>
        )}
      </form>
    </div>
  );
}
