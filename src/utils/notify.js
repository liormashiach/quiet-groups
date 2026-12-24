import { supabase } from "../supabaseClient";
import { personName } from "./people";

// kind "action": something the person should do; also pushed to their phone.
// kind "info": only shown under the bell, so phones stay quiet.
// Returns how many people were notified.
export async function sendNotifications({
  groupId,
  actorId,
  actorLabel,
  members,
  recipientIds,
  message,
  kind = "action",
  tab = null,
}) {
  const memberIds = new Set(members.map((m) => m.user_id));
  const targets = [...new Set(recipientIds)].filter(
    (id) => id && id !== actorId && memberIds.has(id),
  );
  if (!groupId || targets.length === 0) return 0;

  const { error } = await supabase.from("notifications").insert(
    targets.map((id) => ({
      group_id: groupId,
      recipient_user_id: id,
      recipient_user: personName(id, "", members),
      actor_user_id: actorId,
      actor_user: actorLabel,
      message,
      kind,
      tab,
    })),
  );
  if (error) {
    console.error("שגיאה בשליחת התראה:", error.message);
    return 0;
  }

  if (kind === "action") {
    // The notification is already saved, so a push failure must not block the UI
    supabase.functions
      .invoke("send-push")
      .then(({ error: pushError }) => {
        if (pushError) console.warn("send-push:", pushError.message);
      })
      .catch((err) => console.warn("send-push:", err));
  }
  return targets.length;
}
