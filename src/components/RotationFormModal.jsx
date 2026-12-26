import { useState } from "react";
import { ChevronDown, ChevronUp, X } from "lucide-react";
import { supabase } from "../supabaseClient";
import { useLanguage } from "../i18n/LanguageContext";
import { TRANSLATIONS } from "../i18n/translations";
import { toLocalIso } from "../utils/date";

const DEFAULT_WEEKDAYS = [7, 1, 2, 3, 4];
const ISO_WEEK = [7, 1, 2, 3, 4, 5, 6]; // Sunday first

const sameList = (a, b) =>
  a.length === b.length && a.every((x, i) => x === b[i]);

// Creates a rotation or edits one. How often it runs can't be changed later:
// the turns are already written, so a different rhythm is a new rotation.
export default function RotationFormModal({
  groupId,
  rotation, // null for a new one
  rotationMembers,
  people, // [{ id, name }]
  onSaved,
  onClose,
}) {
  const { t, lang, isRTL } = useLanguage();
  const weekdayNames = (TRANSLATIONS[lang] || TRANSLATIONS.he).events.weekdays;
  const savedOrder = rotationMembers.map((m) => m.user_id);
  const savedAway = rotationMembers
    .filter((m) => !m.is_active)
    .map((m) => m.user_id);

  const [title, setTitle] = useState(rotation?.title || "");
  const [description, setDescription] = useState(rotation?.description || "");
  const [cadence, setCadence] = useState("weekly");
  const [weekdays, setWeekdays] = useState(DEFAULT_WEEKDAYS);
  const [startDate, setStartDate] = useState(toLocalIso());
  const [time, setTime] = useState(
    (rotation?.handoff_time || "09:00").slice(0, 5),
  );
  const [allowSwaps, setAllowSwaps] = useState(rotation?.allow_swaps ?? true);
  const [needsAdmin, setNeedsAdmin] = useState(
    rotation?.swap_needs_admin ?? false,
  );
  const [isActive, setIsActive] = useState(rotation?.is_active ?? true);
  const [order, setOrder] = useState(savedOrder);
  const [away, setAway] = useState(savedAway);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const nameOf = (id) => people.find((p) => p.id === id)?.name || "";
  const others = people.filter((p) => !order.includes(p.id));
  const toggle = (setList, id) =>
    setList((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );

  function move(index, step) {
    setOrder((prev) => {
      const next = [...prev];
      [next[index], next[index + step]] = [next[index + step], next[index]];
      return next;
    });
  }

  function saveDetails(id) {
    return supabase.rpc("update_rotation", {
      p_rotation: id,
      p_title: title,
      p_description: description.trim() || null,
      p_handoff_time: time || null,
      p_allow_swaps: allowSwaps,
      p_swap_needs_admin: needsAdmin,
      p_is_active: isActive,
    });
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (busy || order.length === 0) return;
    const activeAway = away.filter((id) => order.includes(id));
    const membersChanged =
      !sameList(order, savedOrder) ||
      !sameList([...activeAway].sort(), [...savedAway].sort());
    if (
      rotation &&
      membersChanged &&
      !window.confirm(t("rotations.orderConfirm"))
    ) {
      return;
    }

    setBusy(true);
    setError("");
    let result;
    if (!rotation) {
      result = await supabase.rpc("create_rotation", {
        p_group: groupId,
        p_title: title,
        p_cadence: cadence,
        p_weekdays: weekdays,
        p_start: startDate,
        p_members: order,
        p_description: description.trim() || null,
      });
      if (!result.error) {
        // It exists now, so a failure here must not lead to creating it again
        const { error: detailsError } = await saveDetails(result.data);
        if (detailsError) alert(t("rotations.detailsFailed"));
      }
    } else {
      result = await saveDetails(rotation.id);
      if (!result.error && membersChanged) {
        result = await supabase.rpc("set_rotation_members", {
          p_rotation: rotation.id,
          p_members: order,
          p_away: activeAway,
        });
      }
    }
    setBusy(false);
    if (result.error) setError(t("units.saveFailed"));
    else onSaved();
  }

  const label = "text-xs font-bold text-slate-600 block";
  const input =
    "w-full border border-slate-200 p-2.5 rounded-xl text-sm mt-1 font-normal";
  const checkbox = "w-4 h-4 accent-indigo-600 shrink-0";

  return (
    <div
      className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50"
      dir={isRTL ? "rtl" : "ltr"}
    >
      <form
        onSubmit={handleSubmit}
        className="bg-white w-full max-w-sm p-5 rounded-2xl shadow-xl max-h-[90vh] overflow-y-auto space-y-4"
      >
        <div className="flex justify-between items-start gap-2">
          <h3 className="font-bold text-slate-800 text-base">
            {rotation ? t("rotations.editTitle") : t("rotations.newTitle")}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("common.close")}
            className="text-slate-400 hover:text-slate-600"
          >
            <X size={18} />
          </button>
        </div>

        <label className={label}>
          {t("rotations.name")}
          <input
            type="text"
            required
            maxLength={80}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t("rotations.namePlaceholder")}
            className={input}
          />
        </label>
        <label className={label}>
          {t("rotations.description")}
          <textarea
            rows={2}
            maxLength={500}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={t("rotations.descriptionPlaceholder")}
            className={input}
          />
        </label>

        {!rotation && (
          <>
            <div className="grid grid-cols-2 gap-2">
              {["weekly", "daily"].map((option) => (
                <button
                  key={option}
                  type="button"
                  aria-pressed={cadence === option}
                  onClick={() => setCadence(option)}
                  className={`py-2 rounded-xl text-xs font-bold border ${
                    cadence === option
                      ? "bg-indigo-600 text-white border-indigo-600"
                      : "bg-white text-slate-600 border-slate-200"
                  }`}
                >
                  {t(`rotations.${option}`)}
                </button>
              ))}
            </div>
            {cadence === "daily" && (
              <div>
                <span className={label}>{t("rotations.whichDays")}</span>
                <div className="flex gap-1 mt-1">
                  {ISO_WEEK.map((day) => (
                    <button
                      key={day}
                      type="button"
                      aria-pressed={weekdays.includes(day)}
                      onClick={() => toggle(setWeekdays, day)}
                      className={`flex-1 py-1.5 rounded-lg text-[10px] font-bold border ${
                        weekdays.includes(day)
                          ? "bg-indigo-600 text-white border-indigo-600"
                          : "bg-white text-slate-500 border-slate-200"
                      }`}
                    >
                      {weekdayNames[day % 7]}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </>
        )}

        <div className="grid grid-cols-2 gap-2">
          {!rotation && (
            <label className={label}>
              {t("rotations.startDate")}
              <input
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className={input}
              />
            </label>
          )}
          <label className={label}>
            {t("rotations.time")}
            <input
              type="time"
              required
              value={time}
              onChange={(e) => setTime(e.target.value)}
              className={input}
            />
          </label>
        </div>

        <section className="space-y-1.5">
          <h4 className={label}>{t("rotations.order")}</h4>
          {order.length === 0 && (
            <p className="text-[11px] text-slate-500">
              {t("rotations.orderHint")}
            </p>
          )}
          <ol className="space-y-1">
            {order.map((id, i) => (
              <li
                key={id}
                className="flex items-center gap-1 bg-indigo-50 border border-indigo-200 rounded-xl px-2.5 py-1.5 text-xs"
              >
                <span className="font-bold text-indigo-700 w-5">{i + 1}.</span>
                <span className="flex-1 min-w-0 truncate font-bold text-slate-800">
                  {nameOf(id)}
                </span>
                {rotation && (
                  <button
                    type="button"
                    aria-pressed={away.includes(id)}
                    onClick={() => toggle(setAway, id)}
                    className={`px-2 py-1 rounded-lg text-[10px] font-bold border ${
                      away.includes(id)
                        ? "bg-amber-100 text-amber-900 border-amber-300"
                        : "bg-white text-slate-500 border-slate-200"
                    }`}
                  >
                    {t("rotations.away")}
                  </button>
                )}
                <button
                  type="button"
                  disabled={i === 0}
                  onClick={() => move(i, -1)}
                  aria-label={t("rotations.moveUp", { name: nameOf(id) })}
                  className="p-1 text-slate-500 disabled:opacity-25"
                >
                  <ChevronUp size={14} />
                </button>
                <button
                  type="button"
                  disabled={i === order.length - 1}
                  onClick={() => move(i, 1)}
                  aria-label={t("rotations.moveDown", { name: nameOf(id) })}
                  className="p-1 text-slate-500 disabled:opacity-25"
                >
                  <ChevronDown size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => toggle(setOrder, id)}
                  aria-label={t("rotations.remove", { name: nameOf(id) })}
                  className="p-1 text-slate-400 hover:text-rose-600"
                >
                  <X size={14} />
                </button>
              </li>
            ))}
          </ol>
          {others.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {others.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => toggle(setOrder, p.id)}
                  className="bg-white border border-slate-300 text-slate-700 text-xs px-2.5 py-1 rounded-lg"
                >
                  + {p.name}
                </button>
              ))}
              {others.length > 1 && (
                <button
                  type="button"
                  onClick={() =>
                    setOrder((prev) => [...prev, ...others.map((p) => p.id)])
                  }
                  className="text-indigo-600 text-xs font-bold px-2 py-1"
                >
                  {t("rotations.addAll")}
                </button>
              )}
            </div>
          )}
        </section>

        <section className="space-y-2 text-xs text-slate-700">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={allowSwaps}
              onChange={(e) => setAllowSwaps(e.target.checked)}
              className={checkbox}
            />
            {t("rotations.allowSwaps")}
          </label>
          {allowSwaps && (
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={needsAdmin}
                onChange={(e) => setNeedsAdmin(e.target.checked)}
                className={checkbox}
              />
              {t("rotations.needsAdmin")}
            </label>
          )}
          {rotation && (
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={!isActive}
                onChange={(e) => setIsActive(!e.target.checked)}
                className={checkbox}
              />
              {t("rotations.pause")}
            </label>
          )}
        </section>

        {error && (
          <p role="alert" className="text-xs text-rose-600">
            {error}
          </p>
        )}
        <div className="flex gap-2">
          <button
            type="submit"
            disabled={
              busy ||
              order.length === 0 ||
              (!rotation && cadence === "daily" && weekdays.length === 0)
            }
            className="flex-1 bg-indigo-600 text-white py-2 rounded-xl text-sm font-bold disabled:opacity-50"
          >
            {busy ? t("common.saving") : t("common.save")}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-slate-100 text-slate-600 rounded-xl text-sm"
          >
            {t("common.cancel")}
          </button>
        </div>
      </form>
    </div>
  );
}
