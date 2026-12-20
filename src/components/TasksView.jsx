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

export default function TasksView({
  activeGroup,
  currentUser,
  displayName,
  groupMembersList = [],
  events = [],
}) {
  const { isRTL, t } = useLanguage();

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
  }, [activeGroup?.id, groupMembersList.length]);

  function isAssignedToMe(assignee) {
    if (!assignee) return false;
    const cleanAssignee = assignee.trim().toLowerCase();
    const cleanCurrentUser = (currentUser || "").trim().toLowerCase();
    const cleanDisplayName = (displayName || "").trim().toLowerCase();
    const currentBase = cleanCurrentUser.split("(")[0].trim();

    const myMembership = (groupMembersList || []).find(
      (m) =>
        m.profiles?.display_name &&
        displayName &&
        m.profiles.display_name.trim().toLowerCase() === cleanDisplayName,
    );
    const myUnit = (myMembership?.unit_key || "").trim().toLowerCase();

    return (
      (cleanCurrentUser && cleanAssignee === cleanCurrentUser) ||
      (cleanDisplayName &&
        cleanDisplayName !== "חבר קבוצה" &&
        (cleanAssignee === cleanDisplayName ||
          cleanAssignee.includes(cleanDisplayName))) ||
      (currentBase &&
        currentBase !== "חבר קבוצה" &&
        cleanAssignee === currentBase) ||
      (myUnit && cleanAssignee === myUnit)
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

    const openUserTasks = tasks.filter((taskItem) => {
      const st = (taskItem.status || "").toLowerCase();
      const isDone = st === "done" || st === "completed";
      if (isDone) return false;
      if (isAllUsers) return true;
      return (
        taskItem.assigned_to === summaryTarget ||
        (taskItem.assigned_to || "").includes(summaryTarget)
      );
    });

    const upcomingEvents = (events || []).filter((ev) => {
      if (!ev.event_date) return false;
      const endIso = ev.end_date || ev.event_date;
      return endIso >= todayIso;
    });

    const headerName = isAllUsers ? t("tasks.allGroup") : summaryTarget;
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
            ? ` — ${taskItem.assigned_to}`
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
        const datePart = ev.date_str || ev.event_date;
        const locPart = ev.location ? ` | ${ev.location}` : "";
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

    const { data: membersData } = await supabase
      .from("group_members")
      .select(
        "user_id, unit_key, member_relation, profiles(display_name, role_badge)",
      )
      .eq("group_id", activeGroup.id);

    const sourceList =
      Array.isArray(groupMembersList) && groupMembersList.length > 0
        ? groupMembersList
        : membersData || [];

    const names = [];
    const seen = new Set();
    sourceList.forEach((m) => {
      const pName = (m.profiles?.display_name || "").trim();
      const rel = (m.member_relation || m.profiles?.role_badge || "").trim();
      const label = pName || rel || "חבר קבוצה";
      if (!seen.has(label)) {
        seen.add(label);
        names.push(label);
      }
    });

    if (names.length > 0) {
      setMembers(names);
      if (!assignedTo) {
        const defaultUser = names.find((n) => isAssignedToMe(n)) || names[0];
        setAssignedTo(defaultUser);
      }
    }

    const { data: tasksData } = await supabase
      .from("tasks")
      .select("*")
      .eq("group_id", activeGroup.id)
      .order("created_at", { ascending: false });

    if (tasksData) {
      setTasks(tasksData);
      setMembers((prev) => {
        const merged = [...prev];
        const seenNames = new Set(merged.map((n) => n.trim().toLowerCase()));
        tasksData.forEach((tItem) => {
          const a = (tItem.assigned_to || "").trim();
          if (a && !seenNames.has(a.toLowerCase())) {
            seenNames.add(a.toLowerCase());
            merged.push(a);
          }
        });
        return merged;
      });
    }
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
    const isMine = isAssignedToMe(task.assigned_to);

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
        onSubmit={handleAddTask}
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
              dir="auto"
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
                value={assignedTo}
                onChange={(e) => setAssignedTo(e.target.value)}
                className="w-full border border-slate-200 rounded-2xl px-3 py-2.5 text-xs font-medium bg-slate-50/50 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                {members.map((memberName) => (
                  <option key={memberName} value={memberName}>
                    {memberName}{" "}
                    {isAssignedToMe(memberName) ? t("tasks.youSuffix") : ""}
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
            className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-2.5 rounded-2xl text-sm transition shadow-sm flex items-center justify-center gap-1.5"
          >
            <Plus size={16} /> {t("tasks.addButton")}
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
                      {task.assigned_to}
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

                        {isAssignedToMe(task.assigned_to) ? (
                          <button
                            type="button"
                            onClick={() => sendAckToGroupAdmins(task)}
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
                            onClick={() => handleSendManualReminder(task)}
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
