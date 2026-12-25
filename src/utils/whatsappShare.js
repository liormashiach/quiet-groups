export function shareToWhatsApp({
  type, // "poll" | "collection" | "announcement" | "event" | "task"
  title,
  details = "",
  groupCode = "",
  tab = "",
  itemId = "",
  t,
}) {
  // בניית הקישור הישיר (Deep Link) לאפליקציה
  const baseUrl = window.location.origin;
  const params = new URLSearchParams();
  if (groupCode) params.set("group", groupCode);
  if (tab) params.set("tab", tab);
  if (itemId) params.set("item", itemId);

  const deepLink = `${baseUrl}/?${params.toString()}`;

  const known = ["poll", "collection", "announcement", "event", "task"];
  const key = known.includes(type) ? type : "default";

  // הרכבת נוסח ההודעה
  const lines = [
    t(`share.${key}Header`),
    `*${title}*`,
    details ? details : null,
    "",
    t(`share.${key}Cta`),
    deepLink,
  ].filter((line) => line !== null);

  const text = encodeURIComponent(lines.join("\n"));
  const whatsappUrl = `https://wa.me/?text=${text}`;

  window.open(whatsappUrl, "_blank", "noopener,noreferrer");
}
