// A unit is a child (kindergarten) or an apartment (building). Attendance and
// payments belong to the unit, so both parents must be on the same one.

export function usesUnitList(groupType) {
  return groupType === "kindergarten" || groupType === "building";
}

// Must match qg_unit_match in the database
export function unitMatchKey(name) {
  return (name || "").replace(/[\s"'`´’‘“”׳״.־–-]+/g, "").toLowerCase();
}

export function parseUnitNames(text) {
  const seen = new Set();
  return text
    .split(/[\n,;|]+/)
    .map((name) => name.replace(/\s+/g, " ").trim().slice(0, 60))
    .filter((name) => {
      const key = unitMatchKey(name);
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

function isOneEditApart(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  const restA = a.slice(i);
  const restB = b.slice(i);
  return (
    restA.slice(1) === restB.slice(1) ||
    restA.slice(1) === restB ||
    restA === restB.slice(1)
  );
}

function looksSimilar(nameA, nameB) {
  const a = unitMatchKey(nameA);
  const b = unitMatchKey(nameB);
  if (a === b) return true;
  const digitsA = a.replace(/\D/g, "");
  const digitsB = b.replace(/\D/g, "");
  // "Apt 1" and "Apt 12" are different; "1" and "Apt 1" probably aren't
  if (digitsA || digitsB) return digitsA === digitsB;
  const shorter = Math.min(a.length, b.length);
  if (shorter >= 2 && (a.startsWith(b) || b.startsWith(a))) return true;
  return shorter >= 4 && isOneEditApart(a, b);
}

export function findSimilarUnits(name, units) {
  return units.filter((u) => looksSimilar(name, u.unitName));
}

export function findExactUnit(name, units) {
  const key = unitMatchKey(name);
  return units.find((u) => unitMatchKey(u.unitName) === key);
}

// paid_users holds "unit|who paid"
export function findPaidEntry(paidUsers, unitName) {
  return (paidUsers || []).find(
    (entry) =>
      entry === unitName ||
      entry.startsWith(`${unitName}|`) ||
      // Old entries without a payer; otherwise the payer's own label matches
      (!entry.includes("|") && entry.includes(`(${unitName})`)),
  );
}

// Roles in an apartment (building groups). Someone without one yet is treated
// as both owner and tenant. The database has the same rule in qg_owes.
export const UNIT_ROLES = ["owner_resident", "tenant", "owner"];

export function owes(payer, role) {
  return role !== (payer === "owner" ? "tenant" : "owner");
}
