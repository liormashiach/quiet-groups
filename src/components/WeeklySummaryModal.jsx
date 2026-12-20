import React, { useMemo, useState } from "react";
import { X, Copy, Check, Share2, CalendarDays, Sparkles } from "lucide-react";

function getLocalIso(dateObj) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, "0");
  const d = String(dateObj.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export default function WeeklySummaryModal({
  isOpen,
  onClose,
  activeGroup,
  events = [],
  tasks = [],
  announcements = [],
  formatHebrewDate,
}) {
  const [copied, setCopied] = useState(false);
  const [includeTasks, setIncludeTasks] = useState(true);
  const [includeAnnouncements, setIncludeAnnouncements] = useState(true);
  const [includeMissingChecklist, setIncludeMissingChecklist] = useState(true);

  const summaryText = useMemo(() => {
    if (!activeGroup) return "";

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const nextWeek = new Date(today);
    nextWeek.setDate(today.getDate() + 7);

    const todayIso = getLocalIso(today);
    const nextWeekIso = getLocalIso(nextWeek);

    // 1. אירועים לשבוע הקרוב
    const upcomingEvents = events.filter((ev) => {
      const start = ev.event_date;
      const end = ev.end_date || start;
      if (!start) return false;
      return end >= todayIso && start <= nextWeekIso;
    });

    // 2. הודעות פעילות (נעוצות או שלא פג תוקפן)
    const activeAnnouncements = announcements
      .filter((a) => {
        if (!a.expires_at) return true;
        return new Date(a.expires_at) >= today;
      })
      .slice(0, 4);

    // 3. משימות פתוחות
    const openTasks = tasks
      .filter((t) => {
        const status = (t.status || "").toLowerCase();
        return status !== "done" && status !== "completed";
      })
      .slice(0, 5);

    const lines = [];
    lines.push(`*📅 סיכום שבועי — ${activeGroup.name}*`);
    lines.push(
      `(${formatHebrewDate ? formatHebrewDate(todayIso) : todayIso} – ${
        formatHebrewDate ? formatHebrewDate(nextWeekIso) : nextWeekIso
      })`,
    );
    lines.push("");

    if (includeAnnouncements && activeAnnouncements.length > 0) {
      lines.push("*📢 עדכונים חשובים:*");
      activeAnnouncements.forEach((a) => {
        lines.push(`• ${a.title}`);
      });
      lines.push("");
    }

    lines.push("*🗓️ מה קורה השבוע:*");
    if (upcomingEvents.length === 0) {
      lines.push("• אין אירועים מיוחדים השבוע — שגרה שקטה ונעימה! 🌿");
    } else {
      upcomingEvents.forEach((ev) => {
        const dateLabel =
          ev.date_str ||
          (formatHebrewDate
            ? formatHebrewDate(ev.event_date, ev.event_time)
            : ev.event_date);
        const locPart =
          ev.location && ev.location !== "ייקבע בהמשך"
            ? ` | 📍 ${ev.location}`
            : "";
        lines.push(`• *${ev.title}* — ${dateLabel}${locPart}`);

        if (includeMissingChecklist && Array.isArray(ev.checklist)) {
          const unassigned = ev.checklist.filter((c) => !c.assignedTo);
          if (unassigned.length > 0) {
            lines.push(
              `  _(עדיין צריך: ${unassigned.map((u) => u.item).join(", ")})_`,
            );
          }
        }
      });
    }
    lines.push("");

    if (includeTasks && openTasks.length > 0) {
      lines.push("*✅ משימות פתוחות:*");
      openTasks.forEach((t) => {
        const assignee = t.assigned_to || t.assignee;
        lines.push(
          `• ${t.title}${assignee ? ` (${assignee.split("(")[0].trim()})` : ""}`,
        );
      });
      lines.push("");
    }

    if (activeGroup.invite_code) {
      const appUrl = `${window.location.origin}/?join=${activeGroup.invite_code}`;
      lines.push(`לפרטים נוספים ועדכונים בלי חפירות:`);
      lines.push(appUrl);
    }

    return lines.join("\n");
  }, [
    activeGroup,
    events,
    tasks,
    announcements,
    formatHebrewDate,
    includeTasks,
    includeAnnouncements,
    includeMissingChecklist,
  ]);

  if (!isOpen) return null;

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(summaryText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      alert("לא ניתן להעתיק אוטומטית — סמן את הטקסט והעתק ידנית.");
    }
  }

  function handleShareWhatsApp() {
    window.open(
      `https://wa.me/?text=${encodeURIComponent(summaryText)}`,
      "_blank",
      "noopener,noreferrer",
    );
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div
        className="bg-white w-full max-w-md rounded-2xl p-5 space-y-3.5 shadow-xl border border-slate-100 max-h-[90vh] flex flex-col"
        dir="rtl"
      >
        <div className="flex items-center justify-between border-b pb-2.5 shrink-0">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-indigo-100 text-indigo-600 flex items-center justify-center">
              <CalendarDays size={18} />
            </div>
            <div>
              <h3 className="font-bold text-sm text-slate-800">
                מחולל סיכום שבוע
              </h3>
              <p className="text-[11px] text-slate-500">
                מוכן לשליחה ישירה לוואטסאפ
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1"
          >
            <X size={18} />
          </button>
        </div>

        {/* מתגים לבחירת תוכן */}
        <div className="flex flex-wrap gap-1.5 shrink-0">
          {[
            {
              label: "עדכונים חשובים",
              active: includeAnnouncements,
              toggle: () => setIncludeAnnouncements((v) => !v),
            },
            {
              label: "משימות פתוחות",
              active: includeTasks,
              toggle: () => setIncludeTasks((v) => !v),
            },
            {
              label: "ציוד חסר לאירוע",
              active: includeMissingChecklist,
              toggle: () => setIncludeMissingChecklist((v) => !v),
            },
          ].map((opt) => (
            <button
              key={opt.label}
              type="button"
              onClick={opt.toggle}
              className={`text-[11px] px-2.5 py-1 rounded-lg border font-bold transition flex items-center gap-1 ${
                opt.active
                  ? "bg-indigo-600 text-white border-indigo-600"
                  : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
              }`}
            >
              <Sparkles size={11} /> {opt.label}
            </button>
          ))}
        </div>

        {/* תצוגה מקדימה */}
        <textarea
          readOnly
          value={summaryText}
          rows={11}
          className="w-full flex-1 bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs leading-relaxed text-slate-800 focus:outline-none resize-none"
        />

        {/* כפתורי פעולה */}
        <div className="flex gap-2 pt-1 shrink-0">
          <button
            type="button"
            onClick={handleShareWhatsApp}
            className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm transition"
          >
            <Share2 size={15} /> שלח לוואטסאפ
          </button>
          <button
            type="button"
            onClick={handleCopy}
            className="px-4 py-2.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-xl text-xs font-bold flex items-center gap-1.5 transition"
          >
            {copied ? <Check size={15} /> : <Copy size={15} />}
            {copied ? "הועתק!" : "העתק"}
          </button>
        </div>
      </div>
    </div>
  );
}
