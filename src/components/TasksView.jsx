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
import { useLanguage } from "../i18n/LanguageContext";
import { useOnce } from "../hooks/useOnce";
import { formatEventDate, toLocalIso } from "../utils/date";
import { displayStored } from "../utils/storedText";
import { getMemberLabel } from "../utils/memberLabel";
import { sendNotifications } from "../utils/notify";
import { isTaskMine, personName } from "../utils/people";

function withDueDate(text, dueDate, { t, formatDate }) {
  return dueDate ? `${text} ${t("due", { date: formatDate(dueDate) })}` : text;
}

export default function TasksView({
  activeGroup,
  currentUser,
  myUserId,
  displayName,
  groupMembersList = [],
  events = [],
  formatHebrewDate,
}) {
  const { isRTL, t } = useLanguage();

  const { once, isBusy } = useOnce();

  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);

  const [title, setTitle] = useState("");
  const [chosenAssigneeId, setAssigneeId] = useState(null);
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

  const assignees = groupMembersList
    .filter((m) => m.profiles?.display_name)
    .map((m) => ({ id: m.user_id, label: getMemberLabel(m) }));
  const assigneeId = assignees.some((m) => m.id === chosenAssigneeId)
    ? chosenAssigneeId
    : assignees.find((m) => m.id === myUserId)?.id || assignees[0]?.id || "";

  function isMyTask(task) {
    const myUnit = groupMembersList.find(
      (m) => m.user_id === myUserId,
    )?.unit_key;
    return (
      isTaskMine(task, myUserId, currentUser, displayName) ||
      // Old tasks could be assigned to a whole unit
      Boolean(!task.assigned_user_id && myUnit && task.assigned_to === myUnit)
    );
  }

  function assigneeName(task) {
    return personName(
      task.assigned_user_id,
      task.assigned_to,
      groupMembersList,
    );
  }

  function notify(recipientIds, message, options) {
    return sendNotifications({
      groupId: activeGroup?.id,
      actorId: myUserId,
      actorLabel: currentUser,
      members: groupMembersList,
      recipientIds,
      message,
      tab: "tasks",
      ...options,
    });
  }

  async function sendAckToGroupAdmins(task) {
    if (!activeGroup?.id || !currentUser) return;

    await notify(
      groupMembersList.filter((m) => m.role === "admin").map((m) => m.user_id),
      ({ t }) => t("taskAccepted", { name: currentUser, title: task.title }),
      { kind: "info", itemId: task.id },
    );

    setAckedTaskIds((prev) => ({ ...prev, [task.id]: true }));
    setTimeout(() => {
      setAckedTaskIds((prev) => ({ ...prev, [task.id]: false }));
    }, 3000);
  }

  function handleShareUserSummaryToWhatsApp() {
    const isAllUsers = !summaryTarget || summaryTarget === "ALL";
    const todayIso = toLocalIso();

    const openUserTasks = tasks.filter((taskItem) => {
      const st = (taskItem.status || "").toLowerCase();
      const isDone = st === "done" || st === "completed";
      if (isDone) return false;
      if (isAllUsers) return true;
      return taskItem.assigned_user_id === summaryTarget;
    });

    const upcomingEvents = (events || []).filter((ev) => {
      if (!ev.event_date) return false;
      const endIso = ev.end_date || ev.event_date;
      return endIso >= todayIso;
    });

    const headerName = isAllUsers
      ? t("tasks.allGroup")
      : personName(summaryTarget, "", groupMembersList);
    const lines = [
      t("tasks.summaryHeader", {
        target: headerName,
        groupSuffix: activeGroup?.name ? ` (${activeGroup.name})` : "",
      }),
      "",
      t("tasks.summaryOpenTasks", { count: openUserTasks.length }),
    ];

    if (openUserTasks.length === 0) {
      lines.push(t("tasks.summaryNoOpenTasks"));
    } else {
      openUserTasks.forEach((taskItem, idx) => {
        const urgentTag = taskItem.description === "URGENT" ? " 🚨" : "";
        const duePart = taskItem.due_date
          ? ` (${taskItem.due_date.split("T")[0]})`
          : "";
        const ownerPart =
          isAllUsers && taskItem.assigned_to
            ? ` — ${assigneeName(taskItem)}`
            : "";
        lines.push(
          `${idx + 1}. ${taskItem.title}${urgentTag}${duePart}${ownerPart}`,
        );
      });
    }

    lines.push("");
    lines.push(
      t("tasks.summaryUpcomingEvents", { count: upcomingEvents.length }),
    );

    if (upcomingEvents.length === 0) {
      lines.push(t("tasks.summaryNoEvents"));
    } else {
      upcomingEvents.slice(0, 6).forEach((ev, idx) => {
        const datePart = formatEventDate(ev, formatHebrewDate);
        const locPart = ev.location
          ? ` | ${displayStored(ev.location, t)}`
          : "";
        lines.push(`${idx + 1}. ${ev.title} (${datePart})${locPart}`);
      });
    }

    const text = lines.join("\n");
    window.open(
      `https://wa.me/?text=${encodeURIComponent(text)}`,
      "_blank",
      "noopener,noreferrer",
    );
  }

  async function fetchGroupData() {
    setLoading(true);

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
    if (!title.trim() || !assigneeId || !activeGroup?.id) return;

    const cleanTitle = title.trim();
    const { data: added, error } = await supabase
      .from("tasks")
      .insert([
        {
          group_id: activeGroup.id,
          title: cleanTitle,
          description: isImportant ? "URGENT" : null,
          assigned_to: personName(assigneeId, "", groupMembersList),
          assigned_user_id: assigneeId,
          due_date: dueDate || null,
          status: "pending",
          reward_amount: 0,
        },
      ])
      .select("id");

    if (!error) {
      // Not awaited: the task is saved, so the form can be used again
      notify(
        [assigneeId],
        ({ t, formatDate }) =>
          withDueDate(
            t(isImportant ? "newTaskImportant" : "newTask", {
              name: currentUser,
              title: cleanTitle,
            }),
            dueDate,
            { t, formatDate },
          ),
        { itemId: added?.[0]?.id },
      );

      setTitle("");
      setDueDate("");
      setIsImportant(false);
      fetchGroupData();
    } else {
      alert(t("errors.save", { error: error.message }));
    }
  }

  async function handleSendManualReminder(task) {
    const isTaskUrgent = task.description === "URGENT";
    await notify(
      [task.assigned_user_id],
      ({ t, formatDate }) =>
        withDueDate(
          t(isTaskUrgent ? "taskReminderImportant" : "taskReminder", {
            title: task.title,
          }),
          task.due_date,
          { t, formatDate },
        ),
      { itemId: task.id },
    );

    setRemindedTaskIds((prev) => ({ ...prev, [task.id]: true }));
    setTimeout(() => {
      setRemindedTaskIds((prev) => ({ ...prev, [task.id]: false }));
    }, 3000);
  }

  async function toggleTaskImportance(task) {
    const nextDesc = task.description === "URGENT" ? null : "URGENT";
    setTasks((prev) =>
      prev.map((taskItem) =>
        taskItem.id === task.id
          ? { ...taskItem, description: nextDesc }
          : taskItem,
      ),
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
          completed_by: currentUser || displayName || t("common.user"),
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
    if (!window.confirm(t("tasks.deleteConfirm"))) return;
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
            ? t("tasks.overdueOneDay")
            : t("tasks.overdueDays", { days: overdueDays }),
        urgent: true,
      };
    }
    if (diffDays === 0) {
      return { text: t("tasks.dueToday"), urgent: true };
    }
    if (diffDays <= 2) {
      return {
        text:
          diffDays === 1
            ? t("tasks.dueTomorrow")
            : t("tasks.dueInDays", { days: diffDays }),
        warning: true,
      };
    }
    return {
      text: t("tasks.dueDateLabel", { date: dueDateStr }),
      normal: true,
    };
  }

  const filteredTasks = tasks.filter((task) => {
    const status = (task.status || "").toLowerCase();
    const isCompleted = status === "completed" || status === "done";
    const isMine = isMyTask(task);

    if (filterMode === "mine") return isMine && !isCompleted;
    if (filterMode === "pending") return !isCompleted;
    if (filterMode === "completed") return isCompleted;
    return true;
  });

  if (loading) {
    return (
      <div className="p-8 text-center text-slate-400 text-sm">
        {t("tasks.loading")}
      </div>
    );
  }

  return (
    <div dir={isRTL ? "rtl" : "ltr"} className="space-y-4 pt-1">
      {/* טופס הוספת משימה */}
      <form
        onSubmit={(e) => once("add", handleAddTask, e)}
        className="bg-white rounded-3xl shadow-sm border border-slate-200/80 p-4 space-y-3.5"
      >
        <h3 className="font-bold text-slate-800 text-sm flex items-center gap-2">
          <Plus size={17} className="text-indigo-600 shrink-0" />{" "}
          {t("tasks.addTitle")}
        </h3>

        <div className="space-y-3">
          <div>
            <label className="text-xs font-bold text-slate-500 mb-1 block">
              {t("tasks.whatToDo")}
            </label>
            <input
              type="text"
              dir={title ? "auto" : undefined}
              placeholder={t("tasks.placeholderTitle")}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full border border-slate-200 rounded-2xl px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-slate-50/50"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="text-xs font-bold text-slate-500 mb-1 block">
                {t("tasks.assignTo")}
              </label>
              <select
                value={assigneeId}
                onChange={(e) => setAssigneeId(e.target.value)}
                className="w-full border border-slate-200 rounded-2xl px-3 py-2.5 text-xs font-medium bg-slate-50/50 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                {assignees.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label} {m.id === myUserId ? t("tasks.youSuffix") : ""}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs font-bold text-slate-500 mb-1 block">
                {t("tasks.dueDate")}
              </label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full border border-slate-200 rounded-2xl px-3 py-2.5 text-xs bg-slate-50/50 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <label
            className={`flex items-center justify-between gap-2 p-3 rounded-2xl border cursor-pointer transition ${
              isImportant
                ? "bg-rose-50 border-rose-300 text-rose-800"
                : "bg-slate-50/70 border-slate-200 text-slate-600 hover:bg-slate-100/70"
            }`}
          >
            <div className="flex items-center gap-2 text-xs font-bold leading-snug">
              <AlertCircle
                size={16}
                className={`shrink-0 ${isImportant ? "text-rose-600" : "text-slate-400"}`}
              />
              <span>{t("tasks.importantLabel")}</span>
            </div>
            <input
              type="checkbox"
              checked={isImportant}
              onChange={(e) => setIsImportant(e.target.checked)}
              className="w-4 h-4 accent-rose-600 rounded shrink-0"
            />
          </label>

          <button
            type="submit"
            disabled={isBusy("add")}
            className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-bold py-2.5 rounded-2xl text-sm transition shadow-sm flex items-center justify-center gap-1.5"
          >
            <Plus size={16} />{" "}
            {isBusy("add") ? t("common.saving") : t("tasks.addButton")}
          </button>
        </div>
      </form>

      {/* שליחת סיכום משימות ואירועים לפי משתמש לוואטסאפ - מותאם מובייל ללא חפיפה */}
      <div className="bg-emerald-50/90 border border-emerald-200 rounded-2xl p-3 space-y-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-emerald-900 shrink-0">
            {t("tasks.whatsappSummaryLabel")}
          </span>
          <select
            value={summaryTarget}
            onChange={(e) => setSummaryTarget(e.target.value)}
            className="flex-1 min-w-0 bg-white border border-emerald-200 rounded-xl px-2.5 py-1.5 text-xs font-bold text-slate-800 focus:outline-none truncate"
          >
            <option value="ALL">{t("tasks.allGroup")}</option>
            {assignees.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={handleShareUserSummaryToWhatsApp}
          className="w-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs py-2 px-3 rounded-xl font-bold flex items-center justify-center gap-1.5 shadow-xs transition"
        >
          <Share2 size={14} /> {t("tasks.sendSummary")}
        </button>
      </div>

      {/* סרגל סינון מהיר */}
      <div className="grid grid-cols-4 gap-1 bg-white p-1.5 rounded-2xl border border-slate-200 shadow-sm text-[11px] font-bold">
        <button
          type="button"
          onClick={() => setFilterMode("all")}
          className={`py-2 px-1 rounded-xl transition truncate ${
            filterMode === "all"
              ? "bg-indigo-600 text-white shadow-sm"
              : "text-slate-600 hover:bg-slate-50"
          }`}
        >
          {t("tasks.filterAll", { count: tasks.length })}
        </button>
        <button
          type="button"
          onClick={() => setFilterMode("mine")}
          className={`py-2 px-1 rounded-xl transition truncate ${
            filterMode === "mine"
              ? "bg-indigo-600 text-white shadow-sm"
              : "text-slate-600 hover:bg-slate-50"
          }`}
        >
          {t("tasks.filterMine")}
        </button>
        <button
          type="button"
          onClick={() => setFilterMode("pending")}
          className={`py-2 px-1 rounded-xl transition truncate ${
            filterMode === "pending"
              ? "bg-indigo-600 text-white shadow-sm"
              : "text-slate-600 hover:bg-slate-50"
          }`}
        >
          {t("tasks.filterPending")}
        </button>
        <button
          type="button"
          onClick={() => setFilterMode("completed")}
          className={`py-2 px-1 rounded-xl transition truncate ${
            filterMode === "completed"
              ? "bg-indigo-600 text-white shadow-sm"
              : "text-slate-600 hover:bg-slate-50"
          }`}
        >
          {t("tasks.filterCompleted")}
        </button>
      </div>

      {/* רשימת משימות */}
      <div className="space-y-3">
        <h3 className="font-bold text-slate-800 text-sm px-1">
          {filterMode === "mine" && t("tasks.headingMine")}
          {filterMode === "pending" && t("tasks.headingPending")}
          {filterMode === "completed" && t("tasks.headingCompleted")}
          {filterMode === "all" && t("tasks.headingAll")}
        </h3>

        {filteredTasks.length === 0 ? (
          <div className="text-center py-10 bg-white rounded-3xl border border-dashed border-slate-200 text-slate-400 text-sm space-y-1">
            <p>{t("tasks.emptyFiltered")}</p>
            <span className="text-xs text-indigo-600 font-medium">
              {t("tasks.allGood")}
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
                className={`bg-white rounded-3xl p-4 border shadow-sm space-y-3 transition hover:shadow-md ${
                  isCompleted
                    ? "border-emerald-200 bg-emerald-50/20 opacity-85"
                    : isTaskUrgent || urgency?.urgent
                      ? "border-rose-300 bg-rose-50/15"
                      : "border-slate-200/80"
                }`}
              >
                {/* שורה עליונה: תגיות סטטוס + כפתור מחיקה */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {isTaskUrgent && !isCompleted && (
                      <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-rose-600 text-white font-bold flex items-center gap-1">
                        <AlertCircle size={11} /> {t("tasks.urgentBadge")}
                      </span>
                    )}
                    <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 font-bold">
                      {assigneeName(task)}
                    </span>
                    {isCompleted && (
                      <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold flex items-center gap-1">
                        <CheckCircle2 size={12} />{" "}
                        {task.completed_by
                          ? t("tasks.doneBy", { name: task.completed_by })
                          : t("tasks.doneBadge")}
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleDeleteTask(task.id)}
                    className="text-slate-300 hover:text-rose-500 p-1 transition rounded-lg hover:bg-rose-50 shrink-0"
                    title={t("tasks.deleteTitle")}
                  >
                    <X size={16} />
                  </button>
                </div>

                {/* גוף המשימה ברוחב מלא */}
                <div>
                  <p
                    dir="auto"
                    className={`font-bold text-base leading-snug ${
                      isCompleted
                        ? "line-through text-slate-400"
                        : "text-slate-800"
                    }`}
                  >
                    {task.title}
                  </p>
                </div>

                {/* שורה תחתונה: תאריך יעד + כפתורי פעולה מרווחים */}
                <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-slate-100 flex-wrap">
                  <div className="min-w-0">
                    {task.due_date ? (
                      <div
                        className={`text-xs flex items-center gap-1 font-medium ${
                          !isCompleted && urgency?.urgent
                            ? "text-rose-600 font-bold"
                            : !isCompleted && urgency?.warning
                              ? "text-amber-600"
                              : "text-slate-400"
                        }`}
                      >
                        <Calendar size={12} className="shrink-0" />
                        <span>{urgency ? urgency.text : task.due_date}</span>
                      </div>
                    ) : (
                      <span />
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {!isCompleted && (
                      <>
                        <button
                          type="button"
                          onClick={() => toggleTaskImportance(task)}
                          className={`p-2 rounded-xl transition ${
                            isTaskUrgent
                              ? "text-rose-600 bg-rose-50 hover:bg-rose-100"
                              : "text-slate-400 bg-slate-50 hover:text-rose-500"
                          }`}
                          title={
                            isTaskUrgent
                              ? t("tasks.unmarkImportant")
                              : t("tasks.markImportant")
                          }
                        >
                          <AlertCircle size={15} />
                        </button>

                        {isMyTask(task) ? (
                          <button
                            type="button"
                            onClick={() =>
                              once(`ack-${task.id}`, sendAckToGroupAdmins, task)
                            }
                            className={`px-2.5 py-1.5 rounded-xl transition text-xs font-bold flex items-center gap-1 ${
                              justAcked
                                ? "bg-emerald-100 text-emerald-800"
                                : "text-indigo-700 bg-indigo-50 hover:bg-indigo-100"
                            }`}
                            title={t("tasks.ackTitle")}
                          >
                            <MessageSquareCheck size={14} />
                            <span>
                              {justAcked
                                ? t("tasks.ackedButton")
                                : t("tasks.ackButton")}
                            </span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              once(
                                `remind-${task.id}`,
                                handleSendManualReminder,
                                task,
                              )
                            }
                            className={`p-2 rounded-xl transition text-xs font-bold flex items-center gap-1 ${
                              justReminded
                                ? "bg-amber-100 text-amber-800"
                                : "text-amber-600 bg-amber-50 hover:bg-amber-100"
                            }`}
                            title={t("tasks.remindTitle")}
                          >
                            <Bell size={15} />
                            {justReminded && (
                              <span className="text-[10px]">
                                {t("tasks.remindSent")}
                              </span>
                            )}
                          </button>
                        )}
                      </>
                    )}

                    <button
                      type="button"
                      onClick={() => handleCompleteTask(task.id, task.status)}
                      className={`text-xs font-bold px-3 py-1.5 rounded-xl transition shadow-xs flex items-center gap-1 ${
                        isCompleted
                          ? "bg-white text-slate-700 border border-slate-300 hover:bg-slate-50"
                          : "bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200"
                      }`}
                    >
                      {isCompleted ? (
                        <>
                          <RotateCcw size={13} /> {t("tasks.reopen")}
                        </>
                      ) : (
                        <>
                          <Check size={14} /> {t("tasks.markDone")}
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
