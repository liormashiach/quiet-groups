export function shareToWhatsApp({
  type, // "poll" | "collection" | "announcement" | "event" | "task"
  title,
  details = "",
  groupCode = "",
  tab = "",
  itemId = "",
}) {
  // בניית הקישור הישיר (Deep Link) לאפליקציה
  const baseUrl = window.location.origin;
  const params = new URLSearchParams();
  if (groupCode) params.set("group", groupCode);
  if (tab) params.set("tab", tab);
  if (itemId) params.set("item", itemId);

  const deepLink = `${baseUrl}/?${params.toString()}`;

  // התאמת כותרת וקריאה לפעולה לפי סוג הפריט
  const templates = {
    poll: {
      header: "📊 *סקר חדש מחכה להצבעה!*",
      cta: "להצבעה מהירה לחצו כאן:",
    },
    collection: {
      header: "💳 *נפתחה גבייה חדשה בקבוצה*",
      cta: "לצפייה בפרטים ועדכון תשלום:",
    },
    announcement: {
      header: "📢 *עדכון חשוב בקבוצה*",
      cta: "לצפייה בהודעה המלאה:",
    },
    event: {
      header: "📅 *אירוע חדש ביומן*",
      cta: "לאישור הגעה ופרטים נוספים:",
    },
    task: {
      header: "✅ *משימה חדשה לטיפול*",
      cta: "לצפייה במשימה:",
    },
  };

  const selected = templates[type] || {
    header: "🔔 *עדכון חדש בקבוצה*",
    cta: "לכניסה לאפליקציה:",
  };

  // הרכבת נוסח ההודעה
  const lines = [
    selected.header,
    `*${title}*`,
    details ? details : null,
    "",
    selected.cta,
    deepLink,
  ].filter((line) => line !== null);

  const text = encodeURIComponent(lines.join("\n"));
  const whatsappUrl = `https://wa.me/?text=${text}`;

  window.open(whatsappUrl, "_blank", "noopener,noreferrer");
}
