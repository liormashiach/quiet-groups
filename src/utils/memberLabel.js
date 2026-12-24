// How a person is shown: "Name (unit • relation)". Labels are for display and
// as a fallback for old rows; people are identified by user id (see people.js).

export const DEFAULT_ROLE_BADGE = "חבר קבוצה";

export function buildMemberLabel({ displayName, unitKey, relation }) {
  const details = [unitKey, relation].filter(Boolean).join(" • ");
  return details ? `${displayName} (${details})` : displayName || "";
}

export function getMemberLabel(member) {
  return buildMemberLabel({
    displayName: member?.profiles?.display_name,
    unitKey: member?.unit_key,
    relation: member?.member_relation || member?.profiles?.role_badge,
  });
}

// True when a stored label (with or without details) belongs to displayName.
export function isLabelOf(label, displayName) {
  const l = (label || "").trim().toLowerCase();
  const name = (displayName || "").trim().toLowerCase();
  if (!l || !name) return false;
  return l === name || l.startsWith(`${name} (`);
}
