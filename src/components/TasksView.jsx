import React, { useState, useEffect } from "react";
import { supabase } from "../supabaseClient";
import {
  X,
  Plus,
  Calendar,
  Check,
  CheckCircle2,
  RotateCcw,
  Bell,
  AlertCircle,
  MessageSquareCheck,
  Share2,
} from "lucide-react";
import confetti from "canvas-confetti";

export default function TasksView({
  activeGroup,
  currentUser,
  displayName,
  groupMembersList = [],
  events = [],
}) {
  const [tasks, setTasks] = useState([]);
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);

  const [title, setTitle] = useState("");
  const [assignedTo, setAssignedTo] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [isImportant, setIsImportant] = useState(false);
  const [remindedTaskIds, setRemindedTaskIds] = useState({});
  const [ackedTaskIds, setAckedTaskIds] = useState({});

  const [summaryTarget, setSummaryTarget] = useState("ALL");
  const [filterMode, setFilterMode] = useState("all");

  useEffect(() => {
    if (activeGroup?.id) {
      fetchGroupData();
    }
  }, [activeGroup?.id]);

  function isAssignedToMe(assignee) {
    if (!assignee) return false;
    return (
      (currentUser && assignee === currentUser) ||
      (displayName && assignee === displayName)
    );
  }

  function resolveRecipientLabel(assigneeName) {
    const match = groupMembersList.find(
      (m) => m.profiles?.display_name === assigneeName,
    );
    if (match?.profiles) {
      return `${match.profiles.display_name}${
        match.profiles.role_badge ? ` (${match.profiles.role_badge})` : ""
      }`;
    }
    return assigneeName;
  }

  async function sendTaskNotification(assigneeName, message) {
    const recipient = resolveRecipientLabel(assigneeName);
    if (!recipient || recipient === currentUser || !activeGroup?.id) return;

    await supabase.from("notifications").insert({
      group_id: activeGroup.id,
      recipient_user: recipient,
      actor_user: currentUser,
      message,
    });
  }

  async function sendAckToGroupAdmins(task) {
    if (!activeGroup?.id || !currentUser) return;

    const admins = groupMembersList
      .filter((m) => m.role === "admin" && m.profiles?.display_name)
      .map((m) =>
        m.profiles.role_badge
          ? `${m.profiles.display_name} (${m.profiles.role_badge})`
          : m.profiles.display_name,
      );

    const targets = admins.length > 0 ? admins : members;
    for (const target of targets) {
      if (target && target !== currentUser && target !== task.assigned_to) {
        await supabase.from("notifications").insert({
          group_id: activeGroup.id,
          recipient_user: target,
          actor_user: currentUser,
          message: `✅ ${currentUser} אישר/ה שקיבל/ה את המשימה: "${task.title}"`,
        });
      }
    }

    setAckedTaskIds((prev) => ({ ...prev, [task.id]: true }));
    setTimeout(() => {
      setAckedTaskIds((prev) => ({ ...prev, [task.id]: false }));
    }, 3000);
  }

  function handleShareUserSummaryToWhatsApp() {
    const isAllUsers = !summaryTarget || summaryTarget === "ALL";
    const todayIso = new Date().toISOString().split("T")[0];

    const openUserTasks = tasks.filter((t) => {
      const st = (t.status || "").toLowerCase();
      const isDone = st === "done" || st === "completed";
      if (isDone) return false;
      if (isAllUsers) return true;
      return (
        t.assigned_to === summaryTarget ||
        (t.assigned_to || "").includes(summaryTarget)
      );
    });

    const upcomingEvents = (events || []).filter((ev) => {
      if (!ev.event_date) return false;
      const endIso = ev.end_date || ev.event_date;
      return endIso >= todayIso;
    });

    const headerName = isAllUsers ? "כל הקבוצה" : summaryTarget;
    const lines = [
      `📋 *סיכום עבור ${headerName}*${activeGroup?.name ? ` (${activeGroup.name})` : ""}`,
      "",
      `✅ *משימות פתוחות (${openUserTasks.length}):*`,
    ];

    if (openUserTasks.length === 0) {
      lines.push("• אין משימות פתוחות כרגע 🎉");
    } else {
      openUserTasks.forEach((t, idx) => {
        const urgentTag = t.description === "URGENT" ? " 🚨" : "";
        const duePart = t.due_date ? ` (יעד: ${t.due_date.split("T")[0]})` : "";
        const ownerPart =
          isAllUsers && t.assigned_to ? ` — ${t.assigned_to}` : "";
        lines.push(`${idx + 1}. ${t.title}${urgentTag}${duePart}${ownerPart}`);
      });
    }

    lines.push("");
    lines.push(`📅 *אירועים קרובים (${upcomingEvents.length}):*`);

    if (upcomingEvents.length === 0) {
      lines.push("• אין אירועים קרובים ביומן");
    } else {
      upcomingEvents.slice(0, 6).forEach((ev, idx) => {
        const datePart = ev.date_str || ev.event_date;
        const locPart = ev.location ? ` | ${ev.location}` : "";
        lines.push(`${idx + 1}. ${ev.title} (${datePart})${locPart}`);
      });
    }

    const text = lines.join("\n");
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank");
  }

  async function fetchGroupData() {
    setLoading(true);

    const { data: membersData } = await supabase
      .from("group_members")
      .select("profiles(display_name)")
      .eq("group_id", activeGroup.id);

    if (membersData) {
      const names = membersData
        .map((m) => m.profiles?.display_name)
        .filter(Boolean);
      setMembers(names);
      if (names.length > 0 && !assignedTo) {
        const defaultUser = names.find((n) => isAssignedToMe(n)) || names[0];
        setAssignedTo(defaultUser);
      }
    }

    const { data: tasksData } = await supabase
      .from("tasks")
      .select("*")
      .eq("group_id", activeGroup.id)
      .order("created_at", { ascending: false });

    if (tasksData) setTasks(tasksData);
    setLoading(false);
  }

  async function handleAddTask(e) {
    e.preventDefault();
    if (!title.trim() || !assignedTo || !activeGroup?.id) return;

    const cleanTitle = title.trim();
    const { error } = await supabase.from("tasks").insert([
      {
        group_id: activeGroup.id,
        title: cleanTitle,
        description: isImportant ? "URGENT" : null,
        assigned_to: assignedTo,
        due_date: dueDate || null,
        status: "pending",
        reward_amount: 0,
      },
    ]);

    if (!error) {
      const prefix = isImportant ? "🚨 משימה חשובה חדשה" : "📋 משימה חדשה";
      const duePart = dueDate ? ` (עד ${dueDate})` : "";
      await sendTaskNotification(
        assignedTo,
        `${prefix} מ-${currentUser}: "${cleanTitle}"${duePart}`,
      );

      setTitle("");
      setDueDate("");
      setIsImportant(false);
      fetchGroupData();
    } else {
      alert("שגיאה בהוספת משימה: " + error.message);
    }
  }

  async function handleSendManualReminder(task) {
    const isTaskUrgent = task.description === "URGENT";
    const prefix = isTaskUrgent
      ? "🚨 תזכורת למשימה חשובה"
      : "🔔 תזכורת שקטה למשימה";
    const duePart = task.due_date ? ` (יעד: ${task.due_date})` : "";

    await sendTaskNotification(
      task.assigned_to,
      `${prefix}: "${task.title}"${duePart}`,
    );

    setRemindedTaskIds((prev) => ({ ...prev, [task.id]: true }));
    setTimeout(() => {
      setRemindedTaskIds((prev) => ({ ...prev, [task.id]: false }));
    }, 3000);
  }

  async function toggleTaskImportance(task) {
    const nextDesc = task.description === "URGENT" ? null : "URGENT";
    setTasks((prev) =>
      prev.map((t) => (t.id === task.id ? { ...t, description: nextDesc } : t)),
    );
    await supabase
      .from("tasks")
      .update({ description: nextDesc })
      .eq("id", task.id);
  }

  async function handleCompleteTask(taskId, currentStatus) {
    const isDone =
      (currentStatus || "").toLowerCase() === "completed" ||
      (currentStatus || "").toLowerCase() === "done";
    const nextStatus = isDone ? "pending" : "completed";

    const updatePayload = isDone
      ? { status: nextStatus, completed_by: null, completed_at: null }
      : {
          status: nextStatus,
          completed_by: currentUser || displayName || "משתמש",
          completed_at: new Date().toISOString(),
        };

    const { error } = await supabase
      .from("tasks")
      .update(updatePayload)
      .eq("id", taskId);

    if (!error) {
      if (!isDone) {
        confetti({
          particleCount: 55,
          spread: 65,
          origin: { y: 0.7 },
        });
      }
      fetchGroupData();
    }
  }

  async function handleDeleteTask(taskId) {
    if (!window.confirm("למחוק את המשימה הזו?")) return;
    await supabase.from("tasks").delete().eq("id", taskId);
    fetchGroupData();
  }

  function getTaskUrgency(dueDateStr, isCompleted) {
    if (!dueDateStr || isCompleted) return null;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const due = new Date(`${dueDateStr.split("T")[0]}T00:00:00`);
    const diffDays = Math.ceil((due - today) / (1000 * 60 * 60 * 24));

    if (diffDays < 0) {
      const overdueDays = Math.abs(diffDays);
      return {
        text:
          overdueDays === 1
            ? "באיחור של יום אחד!"
            : `באיחור של ${overdueDays} ימים!`,
        urgent: true,
      };
    }
    if (diffDays === 0) {
      return { text: "לביצוע היום!", urgent: true };
    }
    if (diffDays <= 2) {
      return {
        text:
          diffDays === 1 ? "תאריך יעד: מחר" : `תאריך יעד: עוד ${diffDays} ימים`,
        warning: true,
      };
    }
    return { text: `תאריך יעד: ${dueDateStr}`, normal: true };
  }

  const filteredTasks = tasks.filter((task) => {
    const status = (task.status || "").toLowerCase();
    const isCompleted = status === "completed" || status === "done";
    const isMine = isAssignedToMe(task.assigned_to);

    if (filterMode === "mine") return isMine && !isCompleted;
    if (filterMode === "pending") return !isCompleted;
    if (filterMode === "completed") return isCompleted;
    return true;
  });

  if (loading) {
    return (
      <div className="p-8 text-center text-slate-400 text-sm">
        טוען משימות...
      </div>
    );
  }

  return (
    <div className="max-w-xl mx-auto p-4 space-y-5" dir="rtl">
      {/* טופס הוספת משימה */}
      <form
        onSubmit={handleAddTask}
        className="bg-white rounded-3xl shadow-sm border border-slate-200/80 p-5 space-y-4"
      >
        <h3 className="font-bold text-slate-800 text-base flex items-center gap-2">
          <Plus size={18} className="text-indigo-600" /> הוספת משימה לבני הבית
        </h3>

        <div className="space-y-3">
          <div>
            <label className="text-xs font-bold text-slate-500 mb-1 block">
              מה צריך לעשות?
            </label>
            <input
              type="text"
              placeholder="למשל: לזרוק זבל, לנקות חול..."
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full border border-slate-200 rounded-2xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-slate-50/50"
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-bold text-slate-500 mb-1 block">
                שיוך לבן משפחה
              </label>
              <select
                value={assignedTo}
                onChange={(e) => setAssignedTo(e.target.value)}
                className="w-full border border-slate-200 rounded-2xl px-4 py-3 text-sm bg-slate-50/50 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                {members.map((kid) => (
                  <option key={kid} value={kid}>
                    {kid} {isAssignedToMe(kid) ? "(את/ה)" : ""}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs font-bold text-slate-500 mb-1 block">
                תאריך יעד
              </label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full border border-slate-200 rounded-2xl px-4 py-3 text-sm bg-slate-50/50 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <label
            className={`flex items-center justify-between p-3 rounded-2xl border cursor-pointer transition ${
              isImportant
                ? "bg-rose-50 border-rose-300 text-rose-800"
                : "bg-slate-50/70 border-slate-200 text-slate-600 hover:bg-slate-100/70"
            }`}
          >
            <div className="flex items-center gap-2 text-xs font-bold">
              <AlertCircle
                size={16}
                className={isImportant ? "text-rose-600" : "text-slate-400"}
              />
              <span>סמן כמשימה חשובה (שולח התראה מודגשת לפעמון)</span>
            </div>
            <input
              type="checkbox"
              checked={isImportant}
              onChange={(e) => setIsImportant(e.target.checked)}
              className="w-4 h-4 accent-rose-600 rounded"
            />
          </label>

          <button
            type="submit"
            className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-3 rounded-2xl text-sm transition shadow-sm mt-2 flex items-center justify-center gap-1.5"
          >
            <Plus size={16} /> הוסף משימה לרשימה
          </button>
        </div>
      </form>

      {/* שליחת סיכום משימות ואירועים לפי משתמש לוואטסאפ */}
      <div className="bg-emerald-50/80 border border-emerald-200 rounded-2xl p-3 flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 flex-1 min-w-44">
          <span className="text-xs font-bold text-emerald-900 shrink-0">
            סיכום לוואטסאפ:
          </span>
          <select
            value={summaryTarget}
            onChange={(e) => setSummaryTarget(e.target.value)}
            className="flex-1 bg-white border border-emerald-200 rounded-xl px-2.5 py-1.5 text-xs font-bold text-slate-800 focus:outline-none"
          >
            <option value="ALL">כל הקבוצה</option>
            {members.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={handleShareUserSummaryToWhatsApp}
          className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs px-3 py-1.5 rounded-xl font-bold flex items-center gap-1.5 shadow-xs transition shrink-0"
        >
          <Share2 size={13} /> שלח סיכום
        </button>
      </div>

      {/* סרגל סינון מהיר */}
      <div className="flex items-center justify-between gap-1 bg-white p-1.5 rounded-2xl border border-slate-200 shadow-sm text-xs font-bold">
        <button
          type="button"
          onClick={() => setFilterMode("all")}
          className={`flex-1 py-2 rounded-xl transition ${
            filterMode === "all"
              ? "bg-indigo-600 text-white shadow-sm"
              : "text-slate-600 hover:bg-slate-50"
          }`}
        >
          הכל ({tasks.length})
        </button>
        <button
          type="button"
          onClick={() => setFilterMode("mine")}
          className={`flex-1 py-2 rounded-xl transition ${
            filterMode === "mine"
              ? "bg-indigo-600 text-white shadow-sm"
              : "text-slate-600 hover:bg-slate-50"
          }`}
        >
          המשימות שלי
        </button>
        <button
          type="button"
          onClick={() => setFilterMode("pending")}
          className={`flex-1 py-2 rounded-xl transition ${
            filterMode === "pending"
              ? "bg-indigo-600 text-white shadow-sm"
              : "text-slate-600 hover:bg-slate-50"
          }`}
        >
          פתוחות
        </button>
        <button
          type="button"
          onClick={() => setFilterMode("completed")}
          className={`flex-1 py-2 rounded-xl transition ${
            filterMode === "completed"
              ? "bg-indigo-600 text-white shadow-sm"
              : "text-slate-600 hover:bg-slate-50"
          }`}
        >
          הושלמו
        </button>
      </div>

      {/* רשימת משימות */}
      <div className="space-y-3">
        <h3 className="font-bold text-slate-800 text-sm px-1">
          {filterMode === "mine" && "המשימות שלי"}
          {filterMode === "pending" && "משימות פתוחות"}
          {filterMode === "completed" && "משימות שהושלמו"}
          {filterMode === "all" && "כל המשימות בקבוצה"}
        </h3>

        {filteredTasks.length === 0 ? (
          <div className="text-center py-12 bg-white rounded-3xl border border-dashed border-slate-200 text-slate-400 text-sm space-y-1">
            <p>אין משימות להצגה תחת סינון זה.</p>
            <span className="text-xs text-indigo-600 font-medium">
              הכל מתקתק! 🧘‍♂️
            </span>
          </div>
        ) : (
          filteredTasks.map((task) => {
            const status = (task.status || "").toLowerCase();
            const isCompleted = status === "completed" || status === "done";
            const isTaskUrgent = task.description === "URGENT";
            const urgency = getTaskUrgency(task.due_date, isCompleted);
            const justReminded = Boolean(remindedTaskIds[task.id]);
            const justAcked = Boolean(ackedTaskIds[task.id]);

            return (
              <div
                key={task.id}
                className={`bg-white rounded-3xl p-4 border shadow-sm flex items-center justify-between gap-3 transition hover:shadow-md ${
                  isCompleted
                    ? "border-emerald-200 bg-emerald-50/20 opacity-85"
                    : isTaskUrgent || urgency?.urgent
                      ? "border-rose-300 bg-rose-50/20"
                      : "border-slate-200/80"
                }`}
              >
                <div className="space-y-1 pr-1 min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    {isTaskUrgent && !isCompleted && (
                      <span className="text-[11px] px-2 py-0.5 rounded-full bg-rose-600 text-white font-bold flex items-center gap-1">
                        <AlertCircle size={11} /> חשוב
                      </span>
                    )}
                    <span
                      className={`font-bold text-base ${
                        isCompleted
                          ? "line-through text-slate-400"
                          : "text-slate-800"
                      }`}
                    >
                      {task.title}
                    </span>
                    <span className="text-xs px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 font-bold">
                      {task.assigned_to}
                    </span>
                    {isCompleted && (
                      <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold flex items-center gap-1">
                        <CheckCircle2 size={12} />{" "}
                        {task.completed_by
                          ? `בוצע ע״י ${task.completed_by}`
                          : "הושלמה"}
                      </span>
                    )}
                  </div>

                  {task.due_date && (
                    <div
                      className={`text-xs flex items-center gap-1 font-medium ${
                        !isCompleted && urgency?.urgent
                          ? "text-rose-600 font-bold"
                          : !isCompleted && urgency?.warning
                            ? "text-amber-600"
                            : "text-slate-400"
                      }`}
                    >
                      <Calendar size={12} />{" "}
                      {urgency ? urgency.text : task.due_date}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
                  {!isCompleted && (
                    <>
                      <button
                        type="button"
                        onClick={() => toggleTaskImportance(task)}
                        className={`p-2 rounded-xl transition ${
                          isTaskUrgent
                            ? "text-rose-600 bg-rose-50 hover:bg-rose-100"
                            : "text-slate-300 hover:text-rose-500 hover:bg-slate-50"
                        }`}
                        title={
                          isTaskUrgent ? "בטל סימון חשוב" : "סמן כמשימה חשובה"
                        }
                      >
                        <AlertCircle size={16} />
                      </button>

                      {isAssignedToMe(task.assigned_to) ? (
                        <button
                          type="button"
                          onClick={() => sendAckToGroupAdmins(task)}
                          className={`p-2 rounded-xl transition text-xs font-bold flex items-center gap-1 ${
                            justAcked
                              ? "bg-emerald-100 text-emerald-800"
                              : "text-indigo-700 bg-indigo-50 hover:bg-indigo-100"
                          }`}
                          title="שלח אישור קבלה למנהלי הקבוצה"
                        >
                          <MessageSquareCheck size={15} />
                          <span className="text-[10px]">
                            {justAcked ? "אושר!" : "קיבלתי"}
                          </span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleSendManualReminder(task)}
                          className={`p-2 rounded-xl transition text-xs font-bold flex items-center gap-1 ${
                            justReminded
                              ? "bg-amber-100 text-amber-800"
                              : "text-amber-600 bg-amber-50 hover:bg-amber-100"
                          }`}
                          title="שלח תזכורת שקטה לפעמון"
                        >
                          <Bell size={15} />
                          {justReminded && (
                            <span className="text-[10px]">נשלח!</span>
                          )}
                        </button>
                      )}
                    </>
                  )}

                  <button
                    type="button"
                    onClick={() => handleCompleteTask(task.id, task.status)}
                    className={`text-xs font-bold px-3 py-2 rounded-2xl transition shadow-sm flex items-center gap-1 ${
                      isCompleted
                        ? "bg-white text-slate-700 border border-slate-300 hover:bg-slate-50"
                        : "bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200"
                    }`}
                  >
                    {isCompleted ? (
                      <>
                        <RotateCcw size={13} /> החזר לפתוחות
                      </>
                    ) : (
                      <>
                        <Check size={14} /> סמן בוצע
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDeleteTask(task.id)}
                    className="text-slate-300 hover:text-rose-500 p-2 transition rounded-xl hover:bg-rose-50"
                    title="מחק משימה"
                  >
                    <X size={16} />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
