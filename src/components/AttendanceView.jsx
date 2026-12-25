import React, { useEffect, useState, useMemo, useCallback } from "react";
import { supabase } from "../supabaseClient";
import {
  CheckCircle2,
  Clock,
  XCircle,
  AlertTriangle,
  Users,
  MessageCircle,
  Calendar,
  UserCheck,
  Loader2,
  RefreshCw,
  RotateCcw,
} from "lucide-react";
import { useLanguage } from "../i18n/LanguageContext";

const PICKUP_PRESETS_BY_LANG = {
  he: ["אמא", "אבא", "סבתא", "סבא", "דודה/דוד"],
  en: ["Mom", "Dad", "Grandma", "Grandpa", "Aunt/Uncle"],
};

function getLocalTodayIso() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function isStaffMember(member) {
  const role = (member?.role || "").toLowerCase();
  const rel = (member?.member_relation || "").toLowerCase();
  const badge = (member?.profiles?.role_badge || "").toLowerCase();
  return (
    role === "admin" ||
    /גננת|סייעת|צוות|מנהל|staff|teacher|admin/i.test(`${rel} ${badge}`)
  );
}

export default function AttendanceView({
  activeGroup,
  currentUser,
  userUnitKey = "",
  units = null,
  myUserId,
  groupMembersList = [],
  isStaffOrAdmin = false,
}) {
  const { t, isRTL, lang } = useLanguage();
  const pickupPresets =
    PICKUP_PRESETS_BY_LANG[lang] || PICKUP_PRESETS_BY_LANG.he;

  const [selectedDate, setSelectedDate] = useState(getLocalTodayIso);
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [savingUnit, setSavingUnit] = useState(null);
  const [saveError, setSaveError] = useState("");
  const [customPickup, setCustomPickup] = useState("");
  const [parentNote, setParentNote] = useState("");
  const [statusFilter, setStatusFilter] = useState("all"); // all | present | late | absent | pending

  const todayIso = getLocalTodayIso();
  const isToday = selectedDate === todayIso;
  const now = new Date();
  const isPastSafetyHour =
    isToday &&
    (now.getHours() > 9 || (now.getHours() === 9 && now.getMinutes() >= 30));

  const [chosenMyUnit, setChosenMyUnit] = useState("");

  const allUnits = useMemo(() => {
    if (units) return units;

    const unitsMap = new Map();
    groupMembersList.forEach((m) => {
      if (isStaffMember(m)) return;
      const displayName =
        m.profiles?.display_name || t("attendance.fallbackParent");
      const unitKey = (m.unit_key || "").trim();
      if (!unitKey || unitKey === "גן ילדים" || unitKey === "Kindergarten")
        return;
      if (!unitsMap.has(unitKey)) {
        unitsMap.set(unitKey, {
          unitName: unitKey,
          parents: [],
        });
      }
      unitsMap.get(unitKey).parents.push(displayName);
    });

    if (!isStaffOrAdmin && unitsMap.size === 0 && userUnitKey?.trim()) {
      const cleanKey = userUnitKey.trim();
      if (cleanKey !== "גן ילדים" && cleanKey !== "Kindergarten") {
        unitsMap.set(cleanKey, {
          unitName: cleanKey,
          parents: [currentUser],
        });
      }
    }

    return Array.from(unitsMap.values()).sort((a, b) =>
      a.unitName.localeCompare(b.unitName, lang === "en" ? "en" : "he"),
    );
  }, [
    units,
    groupMembersList,
    userUnitKey,
    currentUser,
    isStaffOrAdmin,
    lang,
    t,
  ]);

  const myUnitNames = units
    ? units
        .filter((u) => u.members.some((m) => m.userId === myUserId))
        .map((u) => u.unitName)
    : [];

  const myUnitName = isStaffOrAdmin
    ? ""
    : units
      ? myUnitNames.includes(chosenMyUnit)
        ? chosenMyUnit
        : myUnitNames[0] || ""
      : userUnitKey?.trim() || allUnits[0]?.unitName || "";

  const fetchAttendance = useCallback(
    async ({ silent = false } = {}) => {
      if (!activeGroup?.id) return;
      if (!silent) setLoading(true);
      setSaveError("");

      const { data, error } = await supabase
        .from("daily_attendance")
        .select("*")
        .eq("group_id", activeGroup.id)
        .eq("attendance_date", selectedDate);

      if (error) {
        setSaveError(t("attendance.loadError", { error: error.message }));
      } else if (data) {
        setRecords(data);
        if (!silent && myUnitName) {
          const myRec = data.find(
            (r) => (r.unit_key || "").trim() === myUnitName.trim(),
          );
          setParentNote(myRec?.note || "");
          const allKnownPresets = [
            ...PICKUP_PRESETS_BY_LANG.he,
            ...PICKUP_PRESETS_BY_LANG.en,
          ];
          if (myRec?.pickup_by && !allKnownPresets.includes(myRec.pickup_by)) {
            setCustomPickup(myRec.pickup_by);
          } else {
            setCustomPickup("");
          }
        }
      }
      if (!silent) setLoading(false);
    },
    [activeGroup?.id, selectedDate, myUnitName, t],
  );

  useEffect(() => {
    fetchAttendance();
  }, [fetchAttendance]);

  useEffect(() => {
    if (!activeGroup?.id) return;

    const channel = supabase
      .channel(`realtime-attendance-${activeGroup.id}-${selectedDate}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "daily_attendance",
        },
        (payload) => {
          if (payload.eventType === "DELETE") {
            const oldRow = payload.old;
            if (oldRow?.group_id && oldRow.group_id !== activeGroup.id) return;
            setRecords((prev) => prev.filter((r) => r.id !== oldRow?.id));
            return;
          }
          const newRow = payload.new;
          if (
            !newRow ||
            newRow.group_id !== activeGroup.id ||
            newRow.attendance_date !== selectedDate
          ) {
            return;
          }

          setRecords((prev) => {
            const idx = prev.findIndex(
              (r) =>
                (r.unit_key || "").trim() === (newRow.unit_key || "").trim(),
            );
            if (idx >= 0) {
              const copy = [...prev];
              copy[idx] = newRow;
              return copy;
            }
            return [...prev, newRow];
          });
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [activeGroup?.id, selectedDate]);

  useEffect(() => {
    if (!activeGroup?.id || savingUnit) return;
    const pollTimer = setInterval(() => {
      fetchAttendance({ silent: true });
    }, 15000);
    return () => clearInterval(pollTimer);
  }, [activeGroup?.id, selectedDate, savingUnit, fetchAttendance]);

  async function upsertAttendance(unitKey, updates) {
    const cleanUnit = (unitKey || "").trim();
    if (!activeGroup?.id || !cleanUnit) return;
    setSavingUnit(cleanUnit);
    setSaveError("");

    const existing =
      records.find((r) => (r.unit_key || "").trim() === cleanUnit) || {};
    const isExplicitClear = updates.clear === true;
    const requestedStatus = updates.status ?? existing.status ?? "pending";
    const isStatusResetToPending =
      updates.status === "pending" &&
      updates.pickup_by === undefined &&
      updates.note === undefined;
    const isClearing = isExplicitClear || isStatusResetToPending;

    const payload = {
      group_id: activeGroup.id,
      attendance_date: selectedDate,
      unit_key: cleanUnit,
      status: isClearing ? "pending" : requestedStatus,
      pickup_by: isExplicitClear
        ? null
        : updates.pickup_by !== undefined
          ? updates.pickup_by
          : existing.pickup_by || null,
      note: isExplicitClear
        ? null
        : updates.note !== undefined
          ? updates.note
          : existing.note || null,
      updated_by: currentUser,
      updated_at: new Date().toISOString(),
    };

    if (isExplicitClear && cleanUnit === myUnitName) {
      setCustomPickup("");
      setParentNote("");
    }

    setRecords((prev) => {
      const idx = prev.findIndex(
        (r) => (r.unit_key || "").trim() === cleanUnit,
      );
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = { ...copy[idx], ...payload };
        return copy;
      }
      return [...prev, payload];
    });

    const { data, error } = await supabase
      .from("daily_attendance")
      .upsert(payload, { onConflict: "group_id,attendance_date,unit_key" })
      .select()
      .single();

    if (error) {
      setSaveError(t("attendance.saveError", { error: error.message }));
      fetchAttendance({ silent: true });
    } else if (data) {
      setRecords((prev) => {
        const idx = prev.findIndex(
          (r) => (r.unit_key || "").trim() === cleanUnit,
        );
        if (idx >= 0) {
          const copy = [...prev];
          copy[idx] = data;
          return copy;
        }
        return [...prev, data];
      });
    }
    setSavingUnit(null);
  }

  function handleToggleStatus(unitName, targetStatus) {
    const current = getRecordForUnit(unitName).status;
    if (current === targetStatus) {
      // Only undo the status; the pickup person and note must survive
      upsertAttendance(unitName, { status: "pending" });
    } else {
      upsertAttendance(unitName, { status: targetStatus });
    }
  }

  function getRecordForUnit(unitName) {
    const cleanName = (unitName || "").trim();
    return (
      records.find((r) => (r.unit_key || "").trim() === cleanName) || {
        unit_key: cleanName,
        status: "pending",
        pickup_by: null,
        note: "",
      }
    );
  }

  function sendSafetyCheckWhatsApp(unitName) {
    const msg = t("attendance.safetyWhatsappMsg", {
      group: activeGroup?.name || t("attendance.fallbackGroup"),
      unit: unitName,
    });
    window.open(
      `https://wa.me/?text=${encodeURIComponent(msg)}`,
      "_blank",
      "noopener,noreferrer",
    );
  }

  const enrichedUnits = allUnits.map((u) => ({
    ...u,
    record: getRecordForUnit(u.unitName),
  }));

  const stats = {
    present: enrichedUnits.filter((u) => u.record.status === "present").length,
    late: enrichedUnits.filter((u) => u.record.status === "late").length,
    absent: enrichedUnits.filter((u) => u.record.status === "absent").length,
    pending: enrichedUnits.filter((u) => u.record.status === "pending").length,
  };

  const missingAfterCutoff = isPastSafetyHour
    ? enrichedUnits.filter((u) => u.record.status === "pending")
    : [];

  const filteredUnits = enrichedUnits.filter((u) =>
    statusFilter === "all" ? true : u.record.status === statusFilter,
  );

  const myRecord = getRecordForUnit(myUnitName);
  const hasMyReport =
    myRecord.status !== "pending" ||
    Boolean(myRecord.pickup_by) ||
    Boolean(myRecord.note);

  if (loading) {
    return (
      <div className="py-10 flex items-center justify-center gap-2 text-xs text-slate-400">
        <Loader2 size={16} className="animate-spin" /> {t("attendance.loading")}
      </div>
    );
  }

  return (
    <div className="space-y-3.5" dir={isRTL ? "rtl" : "ltr"}>
      {saveError && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 text-xs p-3 rounded-2xl">
          {saveError}
        </div>
      )}

      {/* בחירת תאריך ורענון */}
      <div className="flex items-center justify-between bg-white px-3 py-2 rounded-2xl border border-slate-200 shadow-xs">
        <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
          <Calendar size={14} className="text-indigo-600" />
          {isToday ? t("attendance.today") : t("attendance.selectedDate")}
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => fetchAttendance()}
            className="p-1.5 rounded-xl text-slate-500 hover:bg-slate-100 hover:text-indigo-600 transition"
            title={t("attendance.refreshTitle")}
          >
            <RefreshCw size={14} />
          </button>
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="text-xs font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-xl px-2.5 py-1 focus:outline-none"
          />
        </div>
      </div>

      {/* כרטיס דיווח מהיר להורה בלבד */}
      {!isStaffOrAdmin && myUnitNames.length > 1 && (
        <div className="flex gap-2 flex-wrap">
          {myUnitNames.map((name) => (
            <button
              key={name}
              type="button"
              aria-pressed={name === myUnitName}
              onClick={() => setChosenMyUnit(name)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border ${
                name === myUnitName
                  ? "bg-indigo-600 text-white border-indigo-600"
                  : "bg-white text-slate-700 border-slate-200"
              }`}
            >
              {name}
            </button>
          ))}
        </div>
      )}

      {!isStaffOrAdmin && myUnitName && (
        <div className="bg-white p-4 rounded-2xl border border-indigo-100 shadow-xs space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
              <UserCheck size={16} className="text-indigo-600" />
              {t("attendance.parentCardTitle", { unit: myUnitName })}
            </h3>
            <div className="flex items-center gap-2">
              {savingUnit === myUnitName && (
                <span className="text-[10px] text-indigo-600 font-bold">
                  {t("attendance.saving")}
                </span>
              )}
              {hasMyReport && (
                <button
                  type="button"
                  onClick={() => upsertAttendance(myUnitName, { clear: true })}
                  className="text-[11px] text-slate-600 hover:text-rose-700 bg-slate-100 hover:bg-rose-50 border border-slate-200 px-2 py-1 rounded-lg font-bold inline-flex items-center gap-1 transition"
                >
                  <RotateCcw size={12} /> {t("attendance.clearReport")}
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs font-bold">
            <button
              type="button"
              onClick={() => handleToggleStatus(myUnitName, "late")}
              className={`py-2.5 px-2 rounded-xl border flex flex-col items-center gap-1 transition ${
                myRecord.status === "late"
                  ? "bg-amber-500 text-white border-amber-500 shadow-xs"
                  : "bg-amber-50/50 text-amber-800 border-amber-200 hover:bg-amber-50"
              }`}
            >
              <Clock size={15} /> {t("attendance.late")}
            </button>
            <button
              type="button"
              onClick={() => handleToggleStatus(myUnitName, "absent")}
              className={`py-2.5 px-2 rounded-xl border flex flex-col items-center gap-1 transition ${
                myRecord.status === "absent"
                  ? "bg-rose-600 text-white border-rose-600 shadow-xs"
                  : "bg-rose-50/50 text-rose-800 border-rose-200 hover:bg-rose-50"
              }`}
            >
              <XCircle size={15} /> {t("attendance.absent")}
            </button>
          </div>

          <div className="space-y-1.5 pt-1 border-t border-slate-100">
            <span className="text-[11px] font-bold text-slate-600 block">
              {t("attendance.pickupLabel")}
            </span>
            <div className="flex flex-wrap gap-1.5">
              {pickupPresets.map((person) => (
                <button
                  key={person}
                  type="button"
                  onClick={() => {
                    setCustomPickup("");
                    upsertAttendance(myUnitName, {
                      pickup_by: myRecord.pickup_by === person ? null : person,
                    });
                  }}
                  className={`text-[11px] px-2.5 py-1 rounded-lg border font-bold transition ${
                    myRecord.pickup_by === person
                      ? "bg-indigo-600 text-white border-indigo-600"
                      : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                  }`}
                >
                  {person}
                </button>
              ))}
            </div>
            <div className="flex gap-1.5 pt-1">
              <input
                type="text"
                placeholder={t("attendance.otherPickupPlaceholder")}
                value={customPickup}
                onChange={(e) => setCustomPickup(e.target.value)}
                className="flex-1 text-xs border border-slate-200 rounded-xl px-2.5 py-1.5 focus:outline-none focus:border-indigo-400"
              />
              <button
                type="button"
                onClick={() => {
                  if (!customPickup.trim()) return;
                  upsertAttendance(myUnitName, {
                    pickup_by: customPickup.trim(),
                  });
                }}
                className="text-xs bg-indigo-50 text-indigo-700 border border-indigo-200 px-3 rounded-xl font-bold hover:bg-indigo-100"
              >
                {t("attendance.savePickup")}
              </button>
            </div>
          </div>

          <div className="flex gap-1.5">
            <input
              type="text"
              placeholder={t("attendance.notePlaceholder")}
              value={parentNote}
              onChange={(e) => setParentNote(e.target.value)}
              className="flex-1 text-xs border border-slate-200 rounded-xl px-2.5 py-1.5 focus:outline-none focus:border-indigo-400"
            />
            <button
              type="button"
              onClick={() =>
                upsertAttendance(myUnitName, {
                  note: parentNote.trim() || null,
                })
              }
              className="text-xs bg-slate-100 text-slate-700 px-3 rounded-xl font-bold hover:bg-slate-200"
            >
              {t("attendance.updateNote")}
            </button>
          </div>
        </div>
      )}

      {/* תצוגת צוות / מנהלת */}
      {isStaffOrAdmin && (
        <div className="space-y-3 pt-1">
          {missingAfterCutoff.length > 0 && (
            <div className="bg-amber-50 border border-amber-300 rounded-2xl p-3 space-y-2">
              <div className="flex items-center gap-1.5 text-amber-900 font-bold text-xs">
                <AlertTriangle size={15} className="text-amber-600 shrink-0" />
                <span>
                  {t("attendance.safetyBanner", {
                    count: missingAfterCutoff.length,
                  })}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {missingAfterCutoff.map((u) => (
                  <button
                    key={u.unitName}
                    type="button"
                    onClick={() => sendSafetyCheckWhatsApp(u.unitName)}
                    className="bg-white border border-amber-300 text-amber-900 px-2.5 py-1 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 hover:bg-amber-100 transition"
                  >
                    <MessageCircle size={12} className="text-emerald-600" />
                    {t("attendance.askAbout", { unit: u.unitName })}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-4 gap-1.5 text-center text-[11px] font-bold">
            {[
              {
                id: "present",
                label: t("attendance.statPresent"),
                count: stats.present,
                cls: "text-emerald-700 bg-emerald-50 border-emerald-200",
              },
              {
                id: "late",
                label: t("attendance.statLate"),
                count: stats.late,
                cls: "text-amber-700 bg-amber-50 border-amber-200",
              },
              {
                id: "absent",
                label: t("attendance.statAbsent"),
                count: stats.absent,
                cls: "text-rose-700 bg-rose-50 border-rose-200",
              },
              {
                id: "pending",
                label: t("attendance.statPending"),
                count: stats.pending,
                cls: "text-slate-600 bg-slate-100 border-slate-200",
              },
            ].map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() =>
                  setStatusFilter((prev) => (prev === s.id ? "all" : s.id))
                }
                className={`p-2 rounded-2xl border transition ${s.cls} ${
                  statusFilter === s.id ? "ring-2 ring-indigo-500" : ""
                }`}
              >
                <div className="text-base font-extrabold">{s.count}</div>
                <div className="text-[10px]">{s.label}</div>
              </button>
            ))}
          </div>

          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
              <Users size={14} className="text-indigo-600" />
              {t("attendance.morningList", { count: filteredUnits.length })}
            </span>
            {statusFilter !== "all" && (
              <button
                type="button"
                onClick={() => setStatusFilter("all")}
                className="text-[11px] text-indigo-600 font-bold hover:underline"
              >
                {t("attendance.showAll")}
              </button>
            )}
          </div>

          <div className="space-y-2">
            {filteredUnits.map(({ unitName, record }) => (
              <div
                key={unitName}
                className="bg-white p-3 rounded-2xl border border-slate-200 shadow-xs space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold text-sm text-slate-800 truncate">
                      {unitName}
                    </div>
                    <div className="flex items-center gap-2 flex-wrap text-[11px] text-slate-500">
                      {record.pickup_by && (
                        <span className="bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded-md font-bold">
                          {t("attendance.pickupBadge", {
                            name: record.pickup_by,
                          })}
                        </span>
                      )}
                      {record.note && <span>{record.note}</span>}
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleToggleStatus(unitName, "present")}
                      className={`p-1.5 rounded-xl border transition ${
                        record.status === "present"
                          ? "bg-emerald-600 text-white border-emerald-600"
                          : "bg-slate-50 text-slate-400 border-slate-200 hover:text-emerald-600"
                      }`}
                      title={t("attendance.togglePresentTitle")}
                    >
                      <CheckCircle2 size={15} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleStatus(unitName, "late")}
                      className={`p-1.5 rounded-xl border transition ${
                        record.status === "late"
                          ? "bg-amber-500 text-white border-amber-500"
                          : "bg-slate-50 text-slate-400 border-slate-200 hover:text-amber-600"
                      }`}
                      title={t("attendance.toggleLateTitle")}
                    >
                      <Clock size={15} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleStatus(unitName, "absent")}
                      className={`p-1.5 rounded-xl border transition ${
                        record.status === "absent"
                          ? "bg-rose-600 text-white border-rose-600"
                          : "bg-slate-50 text-slate-400 border-slate-200 hover:text-rose-600"
                      }`}
                      title={t("attendance.toggleAbsentTitle")}
                    >
                      <XCircle size={15} />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
