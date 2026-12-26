import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "../supabaseClient";
import { toLocalIso } from "../utils/date";

const EMPTY = { rotations: [], members: [], turns: [], done: [], swaps: [] };

// Rotations (turn lists) of a group. Reading only: every change goes through a
// database function, which checks who is asking.
// "signal" changes when something may have happened, such as a new notification.
export function useRotations(groupId, signal) {
  const [data, setData] = useState(null); // { groupId, ...EMPTY }
  const [failed, setFailed] = useState(false);
  const groupIdRef = useRef(groupId);
  groupIdRef.current = groupId;

  const reload = useCallback(async () => {
    const from = (table) =>
      supabase.from(table).select("*").eq("group_id", groupId);
    const results = await Promise.all([
      from("rotations").order("created_at", { ascending: true }),
      from("rotation_members").order("position", { ascending: true }),
      from("rotation_board")
        .gte("ends_on", toLocalIso())
        .order("starts_on", { ascending: true }),
      supabase
        .from("rotation_turns")
        .select("rotation_id, assignee_id")
        .eq("group_id", groupId)
        .eq("status", "done"),
      from("rotation_swaps").in("status", ["pending", "awaiting_admin"]),
    ]);
    if (groupIdRef.current !== groupId) return;
    const error = results.find((r) => r.error)?.error;
    setFailed(Boolean(error));
    if (error) {
      console.error("rotations:", error.message);
      return;
    }
    const [rotations, members, turns, done, swaps] = results.map((r) => r.data);
    setData({ groupId, rotations, members, turns, done, swaps });
  }, [groupId]);

  useEffect(() => {
    reload();
  }, [reload, signal]);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") reload();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [reload]);

  const isLoaded = data !== null && data.groupId === groupId;
  return { ...(isLoaded ? data : EMPTY), isLoaded, failed, reload };
}
