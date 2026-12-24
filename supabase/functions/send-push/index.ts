// Sends the caller's newly created notifications to the recipients' phones.
//
// The app inserts rows into "notifications" and then calls this function with
// no arguments. It only handles rows created by the signed-in caller, and
// marks them as pushed first, so nothing can be sent twice.
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const RECENT_MINUTES = 10;

// Endpoints come from browsers, so only contact the real push services
const PUSH_HOSTS = [
  /^fcm\.googleapis\.com$/,
  /\.push\.apple\.com$/,
  /\.push\.services\.mozilla\.com$/,
  /\.notify\.windows\.com$/,
];

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const reply = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: CORS });

function isPushService(endpoint: string) {
  try {
    const url = new URL(endpoint);
    return (
      url.protocol === "https:" && PUSH_HOSTS.some((h) => h.test(url.hostname))
    );
  } catch {
    return false;
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });

  const vapidDetails = {
    subject: Deno.env.get("VAPID_SUBJECT") ?? "",
    publicKey: Deno.env.get("VAPID_PUBLIC_KEY") ?? "",
    privateKey: Deno.env.get("VAPID_PRIVATE_KEY") ?? "",
  };
  if (Object.values(vapidDetails).some((v) => !v)) {
    return reply({ error: "VAPID secrets are missing" }, 500);
  }

  const db = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } },
  );

  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer /, "");
  const { data: auth } = await db.auth.getUser(token);
  if (!auth?.user) return reply({ error: "Not signed in" }, 401);

  const { data: rows, error } = await db
    .from("notifications")
    .update({ pushed_at: new Date().toISOString() })
    .eq("actor_user_id", auth.user.id)
    .eq("kind", "action")
    .is("pushed_at", null)
    .not("recipient_user_id", "is", null)
    .gte(
      "created_at",
      new Date(Date.now() - RECENT_MINUTES * 60_000).toISOString(),
    )
    .select("group_id, recipient_user_id, message, tab");
  if (error) return reply({ error: error.message }, 500);
  if (!rows.length) return reply({ sent: 0 });

  const unique = (values: string[]) => [...new Set(values)];
  const [groups, devices] = await Promise.all([
    db
      .from("groups")
      .select("id, name, invite_code")
      .in("id", unique(rows.map((r) => r.group_id))),
    db
      .from("push_subscriptions")
      .select("id, user_id, endpoint, p256dh, auth")
      .in("user_id", unique(rows.map((r) => r.recipient_user_id))),
  ]);
  if (groups.error || devices.error) {
    return reply({ error: (groups.error ?? devices.error)!.message }, 500);
  }

  let sent = 0;
  const expired = new Set<number>();

  const jobs = rows.flatMap((row) => {
    const group = groups.data.find((g) => g.id === row.group_id);
    const link = new URLSearchParams({ join: group?.invite_code ?? "" });
    if (row.tab) link.set("tab", row.tab);
    const payload = JSON.stringify({
      title: group?.name,
      body: row.message,
      url: `/?${link}`,
    });

    return devices.data
      .filter((d) => d.user_id === row.recipient_user_id)
      .filter((d) => isPushService(d.endpoint))
      .map(async (device) => {
        const request = webpush.generateRequestDetails(
          {
            endpoint: device.endpoint,
            keys: { p256dh: device.p256dh, auth: device.auth },
          },
          payload,
          { vapidDetails, TTL: 24 * 60 * 60 },
        );
        const headers = { ...request.headers } as Record<string, string>;
        delete headers["Content-Length"]; // fetch sets it
        const res = await fetch(request.endpoint, {
          method: "POST",
          headers,
          body: request.body,
        });
        await res.body?.cancel();
        if (res.ok) sent++;
        // The browser dropped this subscription
        else if (res.status === 404 || res.status === 410) expired.add(device.id);
        else console.error("push failed", res.status);
      });
  });
  const results = await Promise.allSettled(jobs);
  results.forEach((r) => {
    if (r.status === "rejected") console.error("push failed", r.reason);
  });

  if (expired.size) {
    await db.from("push_subscriptions").delete().in("id", [...expired]);
  }
  return reply({ sent });
});
