import { getMemberLabel, isLabelOf } from "./memberLabel";

// Rows that point at a person hold a user_id plus the label they had at the
// time. The id decides who it is; the label is only a fallback for display
// (someone who left the group, or old data that couldn't be matched).

export function personName(userId, fallbackLabel, members = []) {
  const member = userId && members.find((m) => m.user_id === userId);
  return (member && getMemberLabel(member)) || fallbackLabel || "";
}

// Is this person me? Old rows without an id are matched by their exact label.
export function isSamePerson(userId, label, myUserId, myLabel) {
  if (userId) return userId === myUserId;
  return Boolean(label && myLabel && label === myLabel);
}

export function isTaskMine(task, myUserId, myLabel, myDisplayName) {
  if (task.assigned_user_id) return task.assigned_user_id === myUserId;
  const label = task.assigned_to || "";
  return label === myLabel || isLabelOf(label, myDisplayName);
}

// Adds a row, or replaces the copy we already have
export function upsertRow(rows, row) {
  if (!row?.id) return rows;
  return rows.some((r) => r.id === row.id)
    ? rows.map((r) => (r.id === row.id ? row : r))
    : [...rows, row];
}
