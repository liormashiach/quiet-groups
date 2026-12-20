import React, { useState } from "react";
import {
  MapPin,
  Plus,
  Edit2,
  Trash2,
  CalendarPlus,
  Download,
  Check,
  X,
  Bell,
  ChevronRight,
  ChevronLeft,
  Archive,
  Share2,
} from "lucide-react";

import { shareToWhatsApp } from "../utils/whatsappShare";
import { useLanguage } from "../i18n/LanguageContext";
import { TRANSLATIONS } from "../i18n/translations";

const QUICK_EMOJIS = ["🔥", "❤️", "😂", "🙌", "👍"];

function getLocalTodayIso() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

export default function EventsView({
  events = [],
  activeGroup,
  currentUser,
  groupCode = "",
  groupMembersList = [],
  canManage,
  showExpired,
  setShowExpired,
  formatHebrewDate,
  getGoogleCalendarUrl,
  downloadIcsFile,
  openCreateItemModal,
  openEditItemModal,
  handleDeleteItem,
  handleRsvp,
  toggleChecklistItem,
  addInlineChecklistItem,
  removeInlineChecklistItem,
  inlineItemInputs,
  setInlineItemInputs,
  sendEventReminder,
  onToggleReaction,
}) {
  const { lang, isRTL, t } = useLanguage();

  const [calendarMonth, setCalendarMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [selectedDateFilter, setSelectedDateFilter] = useState(null);

  const locale = lang === "en" ? "en-US" : "he-IL";
  const weekdays =
    TRANSLATIONS[lang]?.events?.weekdays || TRANSLATIONS.he.events.weekdays;

  function buildMonthDays(monthDate) {
    const year = monthDate.getFullYear();
    const month = monthDate.getMonth();
    const firstDayWeekday = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const cells = [];
    for (let i = 0; i < firstDayWeekday; i++) {
      cells.push(null);
    }
    for (let day = 1; day <= daysInMonth; day++) {
      const iso = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      cells.push({ day, iso });
    }
    return cells;
  }

  function getEventDateRange(ev) {
    if (!ev.event_date) return [];
    const startStr = ev.event_date;
    const endStr =
      ev.end_date && ev.end_date >= startStr ? ev.end_date : startStr;

    const dates = [];
    const current = new Date(`${startStr}T00:00:00`);
    const end = new Date(`${endStr}T00:00:00`);

    let safetyCounter = 0;
    while (current <= end && safetyCounter < 365) {
      const yyyy = current.getFullYear();
      const mm = String(current.getMonth() + 1).padStart(2, "0");
      const dd = String(current.getDate()).padStart(2, "0");
      dates.push(`${yyyy}-${mm}-${dd}`);
      current.setDate(current.getDate() + 1);
      safetyCounter++;
    }
    return dates;
  }

  function isItemExpired(item) {
    const effectiveExpiry = item.end_date
      ? `${item.end_date}T23:59:59`
      : item.expires_at;
    if (!effectiveExpiry) return false;
    return new Date(effectiveExpiry) < new Date();
  }

  function getBaseName(fullName) {
    if (!fullName) return "";
    return fullName.split("(")[0].trim().split(" ")[0].trim().toLowerCase();
  }

  const visibleEvents = showExpired
    ? events
    : events.filter((ev) => !isItemExpired(ev));

  const eventsCountByDate = visibleEvents.reduce((acc, ev) => {
    const range = getEventDateRange(ev);
    range.forEach((isoDate) => {
      acc[isoDate] = (acc[isoDate] || 0) + 1;
    });
    return acc;
  }, {});

  const todayIso = getLocalTodayIso();
  const monthDays = buildMonthDays(calendarMonth);

  const displayedEvents = selectedDateFilter
    ? visibleEvents.filter((ev) => {
        if (!ev.event_date) return false;
        const endDate =
          ev.end_date && ev.end_date >= ev.event_date
            ? ev.end_date
            : ev.event_date;
        return (
          ev.event_date <= selectedDateFilter && endDate >= selectedDateFilter
        );
      })
    : visibleEvents;

  const currentUserBase = getBaseName(currentUser);

  return (
    <div dir={isRTL ? "rtl" : "ltr"} className="space-y-4">
      <div className="flex justify-between items-center gap-2">
        <button
          type="button"
          onClick={() => setShowExpired(!showExpired)}
          className={`text-[11px] px-2.5 py-1 rounded-full flex items-center gap-1 border transition ${
            showExpired
              ? "bg-amber-100 text-amber-800 border-amber-300 font-bold"
              : "bg-slate-100 text-slate-500 border-slate-200"
          }`}
        >
          <Archive size={11} />{" "}
          {showExpired ? t("events.showingArchive") : t("events.archive")}
        </button>

        <button
          type="button"
          onClick={() => openCreateItemModal(selectedDateFilter)}
          className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs px-3 py-1.5 rounded-xl flex items-center gap-1 font-bold shadow-sm transition shrink-0"
        >
          <Plus size={15} /> {t("events.newEvent")}
        </button>
      </div>

      <div className="bg-white p-3.5 rounded-2xl shadow-sm border border-slate-200 space-y-2.5">
        <div className="flex justify-between items-center">
          <button
            type="button"
            onClick={() =>
              setCalendarMonth(
                new Date(
                  calendarMonth.getFullYear(),
                  calendarMonth.getMonth() - 1,
                  1,
                ),
              )
            }
            className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-600"
          >
            {isRTL ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
          </button>
          <div className="flex items-center gap-2">
            <span className="font-bold text-sm text-slate-800">
              {calendarMonth.toLocaleDateString(locale, {
                month: "long",
                year: "numeric",
              })}
            </span>
            {selectedDateFilter && (
              <button
                type="button"
                onClick={() => setSelectedDateFilter(null)}
                className="text-[10px] bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded-full font-bold"
              >
                {t("events.showAll", { count: visibleEvents.length })}
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() =>
              setCalendarMonth(
                new Date(
                  calendarMonth.getFullYear(),
                  calendarMonth.getMonth() + 1,
                  1,
                ),
              )
            }
            className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-600"
          >
            {isRTL ? <ChevronLeft size={16} /> : <ChevronRight size={16} />}
          </button>
        </div>

        <div className="grid grid-cols-7 text-center text-[11px] font-bold text-slate-400">
          {weekdays.map((d) => (
            <div key={d} className="py-1">
              {d}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1 text-center">
          {monthDays.map((cell, idx) => {
            if (!cell) return <div key={`empty-${idx}`} />;
            const count = eventsCountByDate[cell.iso] || 0;
            const isSelected = selectedDateFilter === cell.iso;
            const isToday = todayIso === cell.iso;

            return (
              <button
                key={cell.iso}
                type="button"
                onClick={() =>
                  setSelectedDateFilter(isSelected ? null : cell.iso)
                }
                className={`h-10 rounded-xl flex flex-col items-center justify-center text-xs transition relative ${
                  isSelected
                    ? "bg-indigo-600 text-white font-bold shadow-sm"
                    : count > 0
                      ? "bg-indigo-50 text-indigo-900 font-bold hover:bg-indigo-100"
                      : isToday
                        ? "border border-indigo-400 text-indigo-700 font-semibold"
                        : "text-slate-700 hover:bg-slate-100"
                }`}
              >
                <span>{cell.day}</span>
                {count === 1 && (
                  <span
                    className={`w-1.5 h-1.5 rounded-full mt-0.5 ${
                      isSelected ? "bg-amber-300" : "bg-indigo-600"
                    }`}
                  />
                )}
                {count > 1 && (
                  <span
                    className={`text-[9px] leading-none px-1.5 py-0.5 rounded-full font-bold mt-0.5 ${
                      isSelected
                        ? "bg-amber-300 text-slate-900"
                        : "bg-indigo-600 text-white"
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {selectedDateFilter && (
        <div className="flex justify-between items-center bg-indigo-50/80 border border-indigo-200 px-3 py-2 rounded-xl text-xs gap-2">
          <span className="font-bold text-indigo-900">
            {t("events.showingForDate", {
              count: displayedEvents.length,
              date: formatHebrewDate(selectedDateFilter),
            })}
          </span>
          <button
            type="button"
            onClick={() => openCreateItemModal(selectedDateFilter)}
            className="bg-indigo-600 text-white px-2.5 py-1 rounded-lg font-bold text-[11px] flex items-center gap-1 shrink-0"
          >
            <Plus size={12} /> {t("events.addOnDate")}
          </button>
        </div>
      )}

      {displayedEvents.length === 0 ? (
        <div className="text-center py-8 bg-white rounded-2xl border border-dashed border-slate-300 space-y-2">
          <p className="text-xs text-slate-500">{t("events.emptyForDate")}</p>
          <button
            type="button"
            onClick={() => openCreateItemModal(selectedDateFilter)}
            className="text-xs text-indigo-600 font-bold hover:underline"
          >
            {t("events.addFirstEvent")}
          </button>
        </div>
      ) : (
        displayedEvents.map((ev) => {
          const goingList = ev.rsvps?.going || [];
          const maybeList = ev.rsvps?.maybe || [];
          const declinedList = ev.rsvps?.declined || [];

          const isGoing = goingList.some(
            (name) => getBaseName(name) === currentUserBase,
          );

          const isMultiDay =
            ev.end_date && ev.event_date && ev.end_date > ev.event_date;
          const totalDaysCount = isMultiDay ? getEventDateRange(ev).length : 1;

          const allMemberNames = groupMembersList
            .map((m) =>
              m.profiles
                ? `${m.profiles.display_name}${m.profiles.role_badge ? ` (${m.profiles.role_badge})` : ""}`
                : "",
            )
            .filter(Boolean);

          const respondedBaseNames = new Set(
            [...goingList, ...maybeList, ...declinedList].map(getBaseName),
          );

          const notYetResponded = allMemberNames.filter((memberName) => {
            const baseName = getBaseName(memberName);
            return !respondedBaseNames.has(baseName);
          });

          return (
            <div
              key={ev.id}
              className="bg-white p-4 rounded-2xl shadow-sm border border-slate-200 space-y-3.5"
            >
              <div className="flex justify-between items-start gap-2">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs text-indigo-600 font-bold">
                      {isMultiDay
                        ? `${formatHebrewDate(ev.event_date)} – ${formatHebrewDate(ev.end_date)}`
                        : ev.event_date
                          ? formatHebrewDate(ev.event_date, ev.event_time)
                          : ev.date_str}
                    </span>
                    {isMultiDay && (
                      <span className="text-[10px] bg-indigo-50 text-indigo-700 border border-indigo-200 px-2 py-0.5 rounded-full font-bold">
                        {t("events.daysCount", { count: totalDaysCount })}
                      </span>
                    )}
                  </div>
                  <h3 className="font-bold text-lg text-slate-800 mt-0.5">
                    {ev.title}
                  </h3>
                  <p className="text-xs text-slate-500 flex items-center gap-1 mt-0.5 flex-wrap">
                    <MapPin size={13} className="shrink-0" />
                    <span>{ev.location}</span>
                    <span>•</span>
                    <span>
                      {t("events.organizerPrefix")} {ev.organizer}
                    </span>
                  </p>
                </div>

                <div className="flex items-center gap-1 text-slate-400 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      shareToWhatsApp({
                        type: "event",
                        title: ev.title,
                        details: `${ev.date_str || ev.event_date}${ev.location ? ` | ${t("events.shareLocationPrefix")} ${ev.location}` : ""}`,
                        groupCode,
                        tab: "events",
                        itemId: ev.id,
                      })
                    }
                    className="p-1 text-emerald-600 hover:bg-emerald-50 rounded-lg transition"
                    title={t("events.shareTitle")}
                  >
                    <Share2 size={14} />
                  </button>

                  {canManage(ev.organizer) && (
                    <>
                      <button
                        type="button"
                        onClick={() => openEditItemModal(ev)}
                        className="p-1 hover:text-indigo-600"
                        title={t("events.editTitle")}
                      >
                        <Edit2 size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteItem("events", ev.id)}
                        className="p-1 hover:text-rose-600"
                        title={t("events.deleteTitle")}
                      >
                        <Trash2 size={14} />
                      </button>
                    </>
                  )}
                </div>
              </div>

              {ev.description && (
                <p className="text-sm text-slate-600">{ev.description}</p>
              )}

              <div className="flex items-center gap-1.5 flex-wrap">
                {QUICK_EMOJIS.map((emoji) => {
                  const users = Array.isArray(ev.reactions?.[emoji])
                    ? ev.reactions[emoji]
                    : [];
                  const activeByMe = currentUser && users.includes(currentUser);

                  return (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => onToggleReaction?.(ev, emoji)}
                      className={`px-2 py-0.5 rounded-full text-xs border transition flex items-center gap-1 ${
                        activeByMe
                          ? "bg-indigo-50 border-indigo-300 text-indigo-800 font-bold"
                          : "bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100"
                      }`}
                      title={
                        users.length > 0
                          ? users.join(", ")
                          : t("events.reactTitle", { emoji })
                      }
                    >
                      <span>{emoji}</span>
                      {users.length > 0 && (
                        <span className="text-[11px] font-bold">
                          {users.length}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="flex gap-2">
                <a
                  href={getGoogleCalendarUrl(ev)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 bg-slate-50 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 border border-slate-200 py-1.5 px-2.5 rounded-xl text-[11px] font-semibold flex items-center justify-center gap-1.5 transition"
                >
                  <CalendarPlus
                    size={13}
                    className="text-indigo-600 shrink-0"
                  />{" "}
                  {t("events.googleCalendar")}
                </a>
                <button
                  type="button"
                  onClick={() => downloadIcsFile(ev)}
                  className="flex-1 bg-slate-50 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 border border-slate-200 py-1.5 px-2.5 rounded-xl text-[11px] font-semibold flex items-center justify-center gap-1.5 transition"
                >
                  <Download size={13} className="text-indigo-600 shrink-0" />{" "}
                  {t("events.appleCalendar")}
                </button>
              </div>

              <div className="flex items-center justify-between bg-slate-50 p-2.5 rounded-xl border flex-wrap gap-2">
                <span className="text-xs font-medium text-slate-700">
                  {t("events.goingCount", { count: goingList.length })}
                </span>

                <div className="flex items-center gap-1.5 flex-wrap">
                  {canManage(ev.organizer) && goingList.length > 0 && (
                    <button
                      type="button"
                      onClick={() => sendEventReminder(ev)}
                      className="bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1 transition"
                      title={t("events.remindTitle")}
                    >
                      <Bell size={12} /> {t("events.sendReminder")}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() =>
                      handleRsvp(ev, isGoing ? "declined" : "going")
                    }
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 transition ${
                      isGoing
                        ? "bg-emerald-600 text-white"
                        : "bg-white border border-slate-300 text-slate-700"
                    }`}
                  >
                    <Check size={14} />{" "}
                    {isGoing
                      ? t("events.goingActive")
                      : t("events.goingInactive")}
                  </button>
                </div>
              </div>

              {canManage(ev.organizer) && (
                <div className="bg-slate-50/80 p-2.5 rounded-xl border border-slate-200 space-y-1.5 text-[11px]">
                  <span className="font-bold text-slate-700 block">
                    {t("events.rsvpSummaryTitle")}
                  </span>
                  {goingList.length > 0 && (
                    <div className="text-emerald-700">
                      <strong>{t("events.goingLabel")}</strong>{" "}
                      {goingList.join(", ")}
                    </div>
                  )}
                  {notYetResponded.length > 0 && (
                    <div className="text-slate-500">
                      <strong>{t("events.notRespondedLabel")}</strong>{" "}
                      {notYetResponded.join(", ")}
                    </div>
                  )}
                </div>
              )}

              <div className="space-y-1.5 pt-2 border-t">
                <div className="text-xs font-bold text-slate-700">
                  {t("events.checklistTitle")}
                </div>
                {(ev.checklist || []).map((c) => (
                  <div
                    key={c.id}
                    className="flex justify-between items-center text-xs bg-slate-50 p-2 rounded-lg gap-2"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {canManage(ev.organizer) && (
                        <button
                          type="button"
                          onClick={() => removeInlineChecklistItem(ev, c.id)}
                          className="text-slate-400 hover:text-rose-600 shrink-0"
                          title={t("events.removeItemTitle")}
                        >
                          <X size={13} />
                        </button>
                      )}
                      <span
                        className={`truncate ${
                          c.assignedTo
                            ? "line-through text-slate-400"
                            : "text-slate-800 font-medium"
                        }`}
                      >
                        {c.item}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleChecklistItem(ev, c.id)}
                      className={`px-2 py-1 rounded text-[11px] font-semibold shrink-0 ${
                        c.assignedTo
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-indigo-50 text-indigo-700"
                      }`}
                    >
                      {c.assignedTo
                        ? t("events.claimedBy", { name: c.assignedTo })
                        : t("events.claimItem")}
                    </button>
                  </div>
                ))}

                {canManage(ev.organizer) && (
                  <div className="flex gap-1.5 pt-1">
                    <input
                      type="text"
                      placeholder={t("events.addChecklistPlaceholder")}
                      value={inlineItemInputs[ev.id] || ""}
                      onChange={(e) =>
                        setInlineItemInputs((prev) => ({
                          ...prev,
                          [ev.id]: e.target.value,
                        }))
                      }
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          addInlineChecklistItem(ev);
                        }
                      }}
                      className="flex-1 min-w-0 border border-slate-200 bg-white px-2.5 py-1.5 rounded-lg text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => addInlineChecklistItem(ev)}
                      className="bg-indigo-600 text-white px-2.5 py-1.5 rounded-lg text-xs font-bold shrink-0"
                    >
                      {t("events.addChecklistBtn")}
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })
      )}
    </div>
  );
}
