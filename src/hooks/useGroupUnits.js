import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "../supabaseClient";
import { getMemberLabel } from "../utils/memberLabel";
import { usesUnitList } from "../utils/units";

// Loads the group's list of units, who belongs to each, and open requests.
// "enabled" is false for family groups, and until the list has loaded.
export function useGroupUnits(group, members, myUserId) {
  const [data, setData] = useState(null);
  const groupId = usesUnitList(group?.type) ? group.id : null;
  const groupIdRef = useRef(groupId);
  groupIdRef.current = groupId;

  const reload = useCallback(async () => {
    if (!groupId) return;
    const [units, links, requests] = await Promise.all(
      ["units", "unit_members", "unit_requests"].map((table) =>
        supabase.from(table).select("*").eq("group_id", groupId),
      ),
    );
    if (groupIdRef.current !== groupId) return;
    const error = units.error || links.error || requests.error;
    if (error) {
      console.error("שגיאה בטעינת רשימת היחידות:", error.message);
      return;
    }
    setData({
      groupId,
      units: units.data,
      links: links.data,
      requests: requests.data,
    });
  }, [groupId]);

  useEffect(() => {
    reload();
  }, [reload, members.length]);

  // Someone waiting for a manager's approval sees it when they come back
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") reload();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [reload]);

  return useMemo(() => {
    const enabled = Boolean(groupId && data?.groupId === groupId);
    if (!enabled) {
      return { enabled, units: [], myUnits: [], requests: [], reload };
    }
    const memberById = new Map(members.map((m) => [m.user_id, m]));
    const units = data.units
      .map((u) => ({
        id: u.id,
        unitName: u.name,
        members: data.links
          .filter((l) => l.unit_id === u.id && memberById.has(l.user_id))
          .map((l) => {
            const member = memberById.get(l.user_id);
            return {
              userId: l.user_id,
              role: l.role || null,
              name: member.profiles?.display_name || "",
              label: getMemberLabel(member),
            };
          }),
      }))
      .sort((a, b) =>
        a.unitName.localeCompare(b.unitName, "he", { numeric: true }),
      );
    return {
      enabled,
      units,
      myUnits: units.filter((u) =>
        u.members.some((m) => m.userId === myUserId),
      ),
      requests: data.requests,
      reload,
    };
  }, [data, groupId, members, myUserId, reload]);
}
