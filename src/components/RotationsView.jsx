import { useEffect, useState } from "react";
import {
  ArrowLeftRight,
  Check,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { supabase } from "../supabaseClient";
import { useLanguage } from "../i18n/LanguageContext";
import { TRANSLATIONS } from "../i18n/translations";
import { useOnce } from "../hooks/useOnce";
import { useRotations } from "../hooks/useRotations";
import { addDaysIso, toLocalIso } from "../utils/date";
import RotationFormModal from "./RotationFormModal";
import SwapSheet from "./SwapSheet";

const SHORT_LIST = 4;

export default function RotationsView({
  group,
  members, // group members, with profiles
  myUserId,
  myName,
  isAdmin,
  signal,
  formatDate,
  notify, // (userIds, ({ t, formatDate }) => text, rotationId) => Promise
}) {
  const { t, lang } = useLanguage();
  const { once, isBusy } = useOnce();
  const { rotations, turns, done, swaps, isLoaded, failed, reload, ...rest } =
    useRotations(group.id, signal);
  const [editing, setEditing] = useState(null); // { rotation } or { rotation: null }
  const [swapping, setSwapping] = useState(null); // my turn
  const [openLists, setOpenLists] = useState({});
  const [absent, setAbsent] = useState([]); // "date|unit"

  const today = toLocalIso();
  const tomorrow = addDaysIso(today, 1);
  const weekdayNames = (TRANSLATIONS[lang] || TRANSLATIONS.he).events.weekdays;

  const people = members.map((m) => ({
    id: m.user_id,
    name: m.profiles?.display_name || t("common.user"),
  }));
  const nameById = new Map(people.map((p) => [p.id, p.name]));
  const nameOf = (turn) =>
    nameById.get(turn.assignee_id) || turn.assignee_name || "-";
  const adminIds = members
    .filter((m) => m.role === "admin")
    .map((m) => m.user_id);

  // Attendance is per unit, so it says something about a person only when they
  // are the only one in theirs. It is a hint; nothing changes by itself.
  const attendanceOn = (group.enabled_tabs || []).includes("attendance");
  useEffect(() => {
    if (!attendanceOn) return undefined;
    let isCurrent = true;
    supabase
      .from("daily_attendance")
      .select("attendance_date, unit_key")
      .eq("group_id", group.id)
      .eq("status", "absent")
      .in("attendance_date", [today, tomorrow])
      .then(({ data }) => {
        if (!isCurrent) return;
        setAbsent(
          (data || []).map((r) => `${r.attendance_date}|${r.unit_key}`),
        );
      });
    return () => {
      isCurrent = false;
    };
  }, [attendanceOn, group.id, today, tomorrow, signal]);

  function isMarkedAbsent(turn) {
    const unit = members.find((m) => m.user_id === turn.assignee_id)?.unit_key;
    if (!unit || members.filter((m) => m.unit_key === unit).length !== 1) {
      return false;
    }
    return absent.includes(`${turn.starts_on}|${unit}`);
  }

  const rangeLabel = (turn, format) =>
    turn.starts_on === turn.ends_on
      ? format(turn.starts_on)
      : `${format(turn.starts_on)} – ${format(turn.ends_on)}`;
  const dateLabel = (turn) => rangeLabel(turn, formatDate);

  // Runs a database function; true if it worked. Reloads either way, because
  // most failures mean that someone else changed the turn first.
  async function run(fn, args) {
    const { data, error } = await supabase.rpc(fn, args);
    if (error) {
      const isKnown = [
        "turn_changed",
        "too_late",
        "no_next_turn",
        "swaps_off",
      ].find((code) => error.message.includes(code));
      alert(
        error.code === "23505"
          ? t("rotations.errors.already_asked")
          : t(isKnown ? `rotations.errors.${isKnown}` : "units.saveFailed"),
      );
    }
    await reload();
    return { ok: !error, data };
  }

  const complete = (turn) => run("complete_rotation_turn", { p_turn: turn.id });

  async function pass(turn) {
    if (!window.confirm(t("rotations.passConfirm", { date: dateLabel(turn) })))
      return;
    const { ok, data: nextId } = await run("pass_rotation_turn", {
      p_turn: turn.id,
    });
    if (ok) {
      await notify(
        [nextId],
        ({ t: tr, formatDate: fd }) =>
          tr("turnPassed", {
            name: myName,
            title: turn.title,
            date: rangeLabel(turn, fd),
          }),
        turn.rotation_id,
      );
    }
  }

  async function askSwap(turn, offered, message) {
    const { ok } = await run("request_rotation_swap", {
      p_turn: turn.id,
      p_offered_turn: offered.id,
      p_message: message || null,
    });
    setSwapping(null);
    if (ok) {
      await notify(
        [offered.assignee_id],
        ({ t: tr, formatDate: fd }) =>
          tr("swapAsked", {
            name: myName,
            title: turn.title,
            theirs: rangeLabel(turn, fd),
            yours: rangeLabel(offered, fd),
          }),
        turn.rotation_id,
      );
    }
  }

  async function answerSwap(swap, isAccepted) {
    const title = rotations.find((r) => r.id === swap.rotation_id)?.title;
    const { ok, data: status } = await run("respond_rotation_swap", {
      p_swap: swap.id,
      p_accept: isAccepted,
    });
    if (!ok) return;
    if (status === "awaiting_admin") {
      await notify(
        adminIds,
        ({ t: tr }) => tr("swapNeedsApproval", { title }),
        swap.rotation_id,
      );
      return;
    }
    await notify(
      [swap.requested_by],
      ({ t: tr }) =>
        tr(isAccepted ? "swapAccepted" : "swapDeclined", {
          name: myName,
          title,
        }),
      swap.rotation_id,
    );
  }

  async function decideSwap(swap, isApproved) {
    const title = rotations.find((r) => r.id === swap.rotation_id)?.title;
    const { ok } = await run("decide_rotation_swap", {
      p_swap: swap.id,
      p_approve: isApproved,
    });
    if (ok) {
      await notify(
        [swap.requested_by, swap.target_id],
        ({ t: tr }) =>
          tr(isApproved ? "swapApproved" : "swapRejected", { title }),
        swap.rotation_id,
      );
    }
  }

  async function remove(rotation) {
    if (
      window.confirm(t("rotations.deleteConfirm", { title: rotation.title }))
    ) {
      await run("delete_rotation", { p_rotation: rotation.id });
    }
  }

  async function setAway(rotation, isAway) {
    if (isAway && !window.confirm(t("rotations.awayConfirm"))) return;
    await run("set_rotation_away", {
      p_rotation: rotation.id,
      p_user: myUserId,
      p_away: isAway,
    });
  }

  const turnById = new Map(turns.map((turn) => [turn.id, turn]));
  const openSwaps = swaps
    .map((s) => ({
      ...s,
      turn: turnById.get(s.turn_id),
      offered: turnById.get(s.offered_turn_id),
    }))
    .filter((s) => s.turn && s.offered)
    .map((s) => ({
      ...s,
      mode:
        s.status === "awaiting_admin" && isAdmin
          ? "decide"
          : s.status === "pending" && s.target_id === myUserId
            ? "answer"
            : s.requested_by === myUserId
              ? "wait"
              : null,
    }))
    .filter((s) => s.mode);

  const small = "text-xs font-bold px-3 py-1.5 rounded-lg disabled:opacity-50";

  function turnActions(turn) {
    const isMine = turn.assignee_id === myUserId;
    if (turn.status !== "scheduled" || (!isMine && !isAdmin)) return null;
    const rotation = rotations.find((r) => r.id === turn.rotation_id);
    const hasOpenSwap = swaps.some(
      (s) => s.turn_id === turn.id || s.offered_turn_id === turn.id,
    );
    const canPass = turn.starts_on >= today;
    const canSwap =
      isMine &&
      turn.starts_on > today &&
      rotation?.allow_swaps &&
      rotation.is_active &&
      !hasOpenSwap;
    return (
      <div className="flex flex-wrap gap-2">
        {turn.starts_on <= today && (
          <button
            type="button"
            disabled={isBusy(turn.id)}
            onClick={() => once(turn.id, complete, turn)}
            className={`${small} bg-emerald-600 text-white flex items-center gap-1`}
          >
            <Check size={13} /> {t("rotations.done")}
          </button>
        )}
        {canSwap && (
          <button
            type="button"
            onClick={() => setSwapping(turn)}
            className={`${small} bg-indigo-50 text-indigo-700 border border-indigo-200 flex items-center gap-1`}
          >
            <ArrowLeftRight size={13} /> {t("rotations.swap")}
          </button>
        )}
        {canPass && (
          <button
            type="button"
            disabled={isBusy(turn.id)}
            onClick={() => once(turn.id, pass, turn)}
            className={`${small} bg-white text-slate-600 border border-slate-200`}
          >
            {isMine ? t("rotations.cantMakeIt") : t("rotations.passToNext")}
          </button>
        )}
      </div>
    );
  }

  if (!isLoaded) {
    return (
      <p className="text-center py-10 text-xs text-slate-500">
        {failed ? t("rotations.loadFailed") : t("common.loadingSystem")}
      </p>
    );
  }

  return (
    <div className="space-y-3">
      {isAdmin && (
        <button
          type="button"
          onClick={() => setEditing({ rotation: null })}
          className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs px-3.5 py-2 rounded-xl flex items-center gap-1.5 font-bold shadow-sm"
        >
          <Plus size={15} /> {t("rotations.new")}
        </button>
      )}

      {openSwaps.map((s) => (
        <section
          key={s.id}
          className="bg-amber-50 border border-amber-300 rounded-2xl p-3.5 space-y-2 text-xs text-slate-800"
        >
          <h3 className="font-bold">
            {s.mode === "wait"
              ? t("rotations.swapWaiting", { title: s.turn.title })
              : t("rotations.swapRequest", {
                  name: nameById.get(s.requested_by) || "-",
                  title: s.turn.title,
                })}
          </h3>
          <ul className="space-y-0.5">
            <li>
              {nameOf(s.turn)}: {dateLabel(s.turn)}
            </li>
            <li>
              {nameOf(s.offered)}: {dateLabel(s.offered)}
            </li>
          </ul>
          {s.message && (
            <p dir="auto" className="text-slate-600">
              "{s.message}"
            </p>
          )}
          <div className="flex gap-2">
            {s.mode === "wait" ? (
              <button
                type="button"
                disabled={isBusy(s.id)}
                onClick={() =>
                  once(s.id, run, "cancel_rotation_swap", { p_swap: s.id })
                }
                className={`${small} bg-white text-slate-600 border border-slate-200`}
              >
                {t("rotations.swapCancel")}
              </button>
            ) : (
              [true, false].map((yes) => (
                <button
                  key={String(yes)}
                  type="button"
                  disabled={isBusy(s.id)}
                  onClick={() =>
                    once(
                      s.id,
                      s.mode === "decide" ? decideSwap : answerSwap,
                      s,
                      yes,
                    )
                  }
                  className={`${small} ${yes ? "bg-emerald-600 text-white" : "bg-white text-slate-600 border border-slate-200"}`}
                >
                  {yes ? t("rotations.accept") : t("rotations.decline")}
                </button>
              ))
            )}
          </div>
        </section>
      ))}

      {rotations.length === 0 && (
        <div className="text-center py-10 px-4 bg-white rounded-2xl border border-dashed border-slate-300 space-y-2">
          <RefreshCw size={28} className="mx-auto text-slate-400" />
          <p className="text-xs text-slate-500">
            {isAdmin ? t("rotations.emptyAdmin") : t("rotations.empty")}
          </p>
        </div>
      )}

      {rotations.map((r) => {
        const list = turns.filter((turn) => turn.rotation_id === r.id);
        const current = list.find((turn) => turn.is_current);
        const upcoming = list.filter((turn) => turn.starts_on > today);
        const isOpen = openLists[r.id];
        const inOrder = rest.members.filter((m) => m.rotation_id === r.id);
        const me = inOrder.find((m) => m.user_id === myUserId);
        const doneCount = (userId) =>
          done.filter((d) => d.rotation_id === r.id && d.assignee_id === userId)
            .length;
        const rhythm =
          r.cadence === "weekly"
            ? t("rotations.weekly")
            : [7, 1, 2, 3, 4, 5, 6]
                .filter((day) => r.weekdays.includes(day))
                .map((day) => weekdayNames[day % 7])
                .join(", ");

        return (
          <article
            key={r.id}
            className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 space-y-3"
          >
            <header className="flex justify-between items-start gap-2">
              <div className="min-w-0">
                <h3 dir="auto" className="font-bold text-slate-900">
                  {r.title}
                </h3>
                <p className="text-[11px] text-slate-500">
                  {rhythm}
                  {r.handoff_time ? ` · ${r.handoff_time.slice(0, 5)}` : ""}
                  {!r.is_active && (
                    <b className="text-amber-700"> · {t("rotations.paused")}</b>
                  )}
                </p>
              </div>
              {isAdmin && (
                <div className="flex shrink-0">
                  <button
                    type="button"
                    onClick={() => setEditing({ rotation: r })}
                    aria-label={t("rotations.editTitle")}
                    title={t("rotations.editTitle")}
                    className="p-1.5 text-slate-400 hover:text-indigo-600"
                  >
                    <Pencil size={15} />
                  </button>
                  <button
                    type="button"
                    disabled={isBusy(r.id)}
                    onClick={() => once(r.id, remove, r)}
                    aria-label={t("rotations.delete")}
                    title={t("rotations.delete")}
                    className="p-1.5 text-slate-400 hover:text-rose-600"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              )}
            </header>
            {r.description && (
              <p
                dir="auto"
                className="text-xs text-slate-600 whitespace-pre-line"
              >
                {r.description}
              </p>
            )}

            <div className="bg-indigo-50 border border-indigo-100 rounded-xl p-3 space-y-2">
              {current ? (
                <>
                  <div className="text-[11px] font-bold text-indigo-700">
                    {t("rotations.now")} · {dateLabel(current)}
                  </div>
                  <div className="font-bold text-slate-900 flex items-center gap-1.5">
                    {current.assignee_id === myUserId
                      ? t("rotations.yourTurn")
                      : nameOf(current)}
                    {current.status === "done" && (
                      <span className="text-[11px] text-emerald-700 flex items-center gap-0.5">
                        <Check size={13} /> {t("rotations.doneBadge")}
                      </span>
                    )}
                  </div>
                  {isMarkedAbsent(current) && (
                    <p className="text-[11px] font-bold text-amber-800">
                      {t("rotations.absentHint")}
                    </p>
                  )}
                  {turnActions(current)}
                </>
              ) : (
                <p className="text-xs text-slate-600">
                  {t("rotations.nobodyNow")}
                </p>
              )}
            </div>

            {upcoming.length > 0 && (
              <section className="space-y-1.5">
                <h4 className="text-[11px] font-bold text-slate-500">
                  {t("rotations.next")}
                </h4>
                <ul className="divide-y divide-slate-100">
                  {upcoming
                    .slice(0, isOpen ? undefined : SHORT_LIST)
                    .map((turn) => (
                      <li key={turn.id} className="py-2 space-y-1.5 text-xs">
                        <div className="flex justify-between gap-2">
                          <span
                            className={
                              turn.assignee_id === myUserId
                                ? "font-bold text-indigo-700"
                                : "font-bold text-slate-800"
                            }
                          >
                            {turn.assignee_id === myUserId
                              ? t("rotations.yourTurn")
                              : nameOf(turn)}
                          </span>
                          <span className="text-slate-500 shrink-0">
                            {dateLabel(turn)}
                          </span>
                        </div>
                        {isMarkedAbsent(turn) && (
                          <p className="text-[11px] font-bold text-amber-800">
                            {t("rotations.absentHint")}
                          </p>
                        )}
                        {(turn.assignee_id === myUserId || isOpen) &&
                          turnActions(turn)}
                      </li>
                    ))}
                </ul>
                {(upcoming.length > SHORT_LIST || isAdmin) && (
                  <button
                    type="button"
                    aria-expanded={Boolean(isOpen)}
                    onClick={() =>
                      setOpenLists((prev) => ({ ...prev, [r.id]: !isOpen }))
                    }
                    className="text-xs font-bold text-indigo-600"
                  >
                    {isOpen ? t("rotations.less") : t("rotations.more")}
                  </button>
                )}
              </section>
            )}

            {isOpen && (
              <section className="text-xs text-slate-600 space-y-1">
                <h4 className="text-[11px] font-bold text-slate-500">
                  {t("rotations.fairness")}
                </h4>
                <ol className="flex flex-wrap gap-1.5">
                  {inOrder.map((m) => (
                    <li
                      key={m.user_id}
                      className="bg-slate-50 border border-slate-200 rounded-lg px-2 py-1"
                    >
                      {nameById.get(m.user_id) || "-"}{" "}
                      <b>{doneCount(m.user_id)}</b>
                      {!m.is_active && ` · ${t("rotations.away")}`}
                    </li>
                  ))}
                </ol>
              </section>
            )}

            {me && r.is_active && (
              <button
                type="button"
                disabled={isBusy(`away-${r.id}`)}
                onClick={() => once(`away-${r.id}`, setAway, r, me.is_active)}
                className="text-[11px] text-slate-500 underline disabled:opacity-50"
              >
                {me.is_active ? t("rotations.goAway") : t("rotations.comeBack")}
              </button>
            )}
          </article>
        );
      })}

      {editing && (
        <RotationFormModal
          groupId={group.id}
          rotation={editing.rotation}
          rotationMembers={rest.members.filter(
            (m) => m.rotation_id === editing.rotation?.id,
          )}
          people={people}
          onSaved={() => {
            setEditing(null);
            reload();
          }}
          onClose={() => setEditing(null)}
        />
      )}
      {swapping && (
        <SwapSheet
          turn={swapping}
          choices={turns.filter(
            (turn) =>
              turn.rotation_id === swapping.rotation_id &&
              turn.status === "scheduled" &&
              turn.starts_on > today &&
              turn.assignee_id &&
              turn.assignee_id !== myUserId,
          )}
          dateLabel={dateLabel}
          nameOf={nameOf}
          onSend={askSwap}
          onClose={() => setSwapping(null)}
        />
      )}
    </div>
  );
}
