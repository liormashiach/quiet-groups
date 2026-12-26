import { supabase } from "../supabaseClient";
import { personName } from "./people";
import { formatShortDate } from "./date";
import { DEFAULT_LANG, localeOf, translate } from "../i18n/translate";

// The language each person chose. Someone who hasn't opened the app since this
// was added has none yet and gets Hebrew.
async function loadLanguages(userIds) {
  const { data, error } = await supabase
    .from("profiles")
    .select("id, language")
    .in("id", userIds);
  if (error) console.warn("languages:", error.message);
  return new Map((data || []).map((p) => [p.id, p.language]));
}

function writeFor(message, lang) {
  return message({
    t: (path, vars) => translate(lang, `notify.${path}`, vars),
    formatDate: (date, time) => formatShortDate(date, time, localeOf(lang)),
  });
}

// kind "action": something the person should do; also pushed to their phone.
// kind "info": only shown under the bell, so phones stay quiet.
// message is a function ({ t, formatDate }) => text, called once per recipient so
// that everyone reads it in their own language.
// itemId: the task, event, payment or rotation this is about. When it is
// deleted, the database removes its notifications too.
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
  itemId = null,
}) {
  const memberIds = new Set(members.map((m) => m.user_id));
  const targets = [...new Set(recipientIds)].filter(
    (id) => id && id !== actorId && memberIds.has(id),
  );
  if (!groupId || targets.length === 0) return 0;

  const languages = await loadLanguages(targets);

  const { error } = await supabase.from("notifications").insert(
    targets.map((id) => ({
      group_id: groupId,
      recipient_user_id: id,
      recipient_user: personName(id, "", members),
      actor_user_id: actorId,
      actor_user: actorLabel,
      message: writeFor(message, languages.get(id) || DEFAULT_LANG),
      kind,
      tab,
      item_id: itemId,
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
