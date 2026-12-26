// Finds my group by its invite code. A replaced code still opens the group for
// people who are already in it, so links that were shared before keep working.
export function findGroupByCode(groups, code) {
  if (!code) return undefined;
  return groups.find(
    (g) => g.invite_code === code || g.oldCodes?.includes(code),
  );
}
