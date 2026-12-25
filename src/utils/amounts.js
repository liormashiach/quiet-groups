export const isExemptValue = (text) => text !== "" && Number(text) === 0;

// From what the manager typed, { unitId: text }, to what is saved,
// { unitId: number }. Units that owe the regular amount are left out.
export function toDifferentAmounts(typed, regularAmount) {
  return Object.fromEntries(
    Object.entries(typed)
      .filter(([, text]) => text !== "")
      .map(([unitId, text]) => [unitId, Math.round(Number(text) * 100) / 100])
      .filter(([, n]) => n >= 0 && n !== Number(regularAmount)),
  );
}

export const sameAmounts = (a, b) =>
  Object.keys(a).length === Object.keys(b).length &&
  Object.entries(a).every(([unitId, amount]) => b[unitId] === amount);
