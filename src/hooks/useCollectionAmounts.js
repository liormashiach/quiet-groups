import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "../supabaseClient";

// Units (children / apartments) whose amount differs from the payment's regular
// one. Managers and the payment's creator get all of them; anyone else only
// their own, which the database enforces.
export function useCollectionAmounts(groupId, units, collections, myUnits) {
  const [data, setData] = useState(null);
  const groupIdRef = useRef(groupId);
  groupIdRef.current = groupId;

  const enabled = Boolean(groupId && units && collections.length > 0);

  const reload = useCallback(async () => {
    if (!groupId) return;
    const { data: rows, error } = await supabase
      .from("collection_amounts")
      .select("*")
      .eq("group_id", groupId);
    if (groupIdRef.current !== groupId) return;
    if (error) console.warn("collection_amounts:", error.message);
    setData({ groupId, rows: rows || [] });
  }, [groupId]);

  // The amounts are private, so they don't arrive in realtime. The payments
  // do, and they change whenever an amount or a paid mark does.
  const version = collections
    .map((c) => `${c.id}:${c.amounts_changed_at || ""}:${c.paid_users?.length}`)
    .join();
  const myUnitIds = myUnits.map((u) => u.id).join();

  useEffect(() => {
    if (enabled) reload();
  }, [enabled, reload, version, myUnitIds]);

  return useMemo(() => {
    const rows = data && data.groupId === groupId ? data.rows : [];
    const byKey = new Map(
      rows.map((r) => [`${r.collection_id}|${r.unit_id}`, r]),
    );
    const idByName = new Map((units || []).map((u) => [u.unitName, u.id]));

    return {
      reload,
      // What a unit owes. "paid" is what it was when marked as paid.
      amountOf(col, unitName) {
        const row = byKey.get(`${col.id}|${idByName.get(unitName)}`);
        const regular = Number(col.amount) || 0;
        const own = row?.amount == null ? null : Number(row.amount);
        const amount = own ?? regular;
        return {
          amount,
          paid: row?.paid_amount == null ? amount : Number(row.paid_amount),
          isDifferent: own !== null && own !== regular,
          isExempt: own === 0,
        };
      },
      // { unitId: amount } of one payment, for the form
      differentAmounts(collectionId) {
        return Object.fromEntries(
          rows
            .filter(
              (r) => r.collection_id === collectionId && r.amount !== null,
            )
            .map((r) => [r.unit_id, Number(r.amount)]),
        );
      },
    };
  }, [data, groupId, units, reload]);
}
