// Writes the automatic reminders: one notification per person and group, in
// that person's language. qg_due_reminders in the database decides what is due.
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";

export type DueItem = {
  group_id: string;
  user_id: string;
  name: string;
  language: string | null;
  tab: "events" | "tasks" | "collections" | "rotations";
  title: string;
  day: string;
  at: string | null;
  amount: number | null;
  unit: string | null;
  bring: string | null;
};

const MAX_LINES = 8;
const MAX_TITLE = 80;

const TEXTS = {
  he: {
    locale: "he-IL",
    tomorrow: "🔔 תזכורת למחר:",
    nextDays: "🔔 תזכורת לימים הקרובים:",
    payment: "תשלום",
    task: "משימה",
    turn: "התור שלך",
    bring: "להביא",
    more: "ועוד",
  },
  en: {
    locale: "en-US",
    tomorrow: "🔔 Reminder for tomorrow:",
    nextDays: "🔔 Reminder for the next few days:",
    payment: "Payment",
    task: "Task",
    turn: "Your turn",
    bring: "Bring",
    more: "More",
  },
  ru: {
    locale: "ru-RU",
    tomorrow: "🔔 Напоминание на завтра:",
    nextDays: "🔔 Напоминание на ближайшие дни:",
    payment: "Оплата",
    task: "Задача",
    turn: "Ваша очередь",
    bring: "Принести",
    more: "Ещё",
  },
  ar: {
    locale: "ar-IL",
    tomorrow: "🔔 تذكير للغد:",
    nextDays: "🔔 تذكير للأيام القادمة:",
    payment: "دفع",
    task: "مهمة",
    turn: "دورك",
    bring: "للإحضار",
    more: "المزيد",
  },
};

const short = (text: string) =>
  text.length > MAX_TITLE ? `${text.slice(0, MAX_TITLE - 1)}…` : text;

export function writeReminder(
  items: DueItem[],
  language: string | null,
  severalDays: boolean,
) {
  const text = TEXTS[language as keyof typeof TEXTS] ?? TEXTS.he;
  const weekday = (day: string) =>
    new Date(`${day}T00:00:00Z`).toLocaleDateString(text.locale, {
      weekday: "long",
      timeZone: "UTC",
    });

  const lines = items.map((item) => {
    const day = severalDays ? weekday(item.day) : null;
    const title = short(item.title);
    const join = (...parts: (string | null)[]) =>
      parts.filter(Boolean).join(", ");

    if (item.tab === "events") {
      const when = join(day, item.at?.slice(0, 5) ?? null);
      const bring = item.bring ? ` (${text.bring}: ${short(item.bring)})` : "";
      return `📅 ${when ? `${when} – ` : ""}${title}${bring}`;
    }
    if (item.tab === "collections") {
      const amount = `${text.payment}: ${Number(item.amount)} ₪`;
      return `💳 ${join(day, amount)} – ${title} (${item.unit})`;
    }
    if (item.tab === "rotations") {
      const when = join(day, item.at?.slice(0, 5) ?? null);
      return `🔁 ${text.turn}: ${title}${when ? ` (${when})` : ""}`;
    }
    return `✅ ${join(day, text.task)}: ${title}`;
  });

  const hidden = lines.length - MAX_LINES;
  return [
    severalDays ? text.nextDays : text.tomorrow,
    ...lines.slice(0, MAX_LINES),
    ...(hidden > 0 ? [`${text.more}: ${hidden}`] : []),
  ].join("\n");
}

// Saves today's reminders. Anyone who already has one is left as is.
export async function createReminders(
  db: SupabaseClient,
  { today, from, to }: { today: string; from: string; to: string },
) {
  const { data, error } = await db.rpc("qg_due_reminders", {
    p_from: from,
    p_to: to,
  });
  if (error) throw new Error(error.message);

  const perPerson = new Map<string, DueItem[]>();
  for (const item of data as DueItem[]) {
    const key = `${item.group_id}|${item.user_id}`;
    perPerson.set(key, [...(perPerson.get(key) ?? []), item]);
  }
  if (!perPerson.size) return;

  const rows = [...perPerson.values()].map((items) => {
    const [first] = items;
    const sameTab = items.every((item) => item.tab === first.tab);
    return {
      group_id: first.group_id,
      recipient_user_id: first.user_id,
      recipient_user: first.name,
      actor_user: "QuietGroups",
      message: writeReminder(items, first.language, from !== to),
      kind: "action",
      tab: sameTab ? first.tab : null,
      reminder_on: today,
    };
  });

  const { error: saveError } = await db.from("notifications").upsert(rows, {
    onConflict: "recipient_user_id,group_id,reminder_on",
    ignoreDuplicates: true,
  });
  if (saveError) throw new Error(saveError.message);
}
