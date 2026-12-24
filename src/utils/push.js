import { supabase } from "../supabaseClient";

const VAPID_PUBLIC_KEY = import.meta.env.VITE_VAPID_PUBLIC_KEY;

const isIos = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

const isInstalled = () =>
  window.matchMedia("(display-mode: standalone)").matches ||
  navigator.standalone === true;

function urlBase64ToBytes(base64) {
  const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob(padded.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (ch) => ch.charCodeAt(0));
}

async function getSubscription() {
  const registration = await navigator.serviceWorker?.getRegistration();
  return registration?.pushManager?.getSubscription() ?? null;
}

async function saveSubscription(subscription) {
  const { endpoint, keys } = subscription.toJSON();
  const { error } = await supabase.rpc("save_push_subscription", {
    p_endpoint: endpoint,
    p_p256dh: keys.p256dh,
    p_auth: keys.auth,
  });
  if (error) throw new Error(error.message);
}

// "unsupported" | "needs-install" | "blocked" | "off" | "on"
export async function getPushStatus() {
  if (!VAPID_PUBLIC_KEY) return "unsupported";
  // iPhones only allow push for apps added to the Home Screen
  if (isIos() && !isInstalled()) return "needs-install";
  if (
    !("serviceWorker" in navigator) ||
    !("PushManager" in window) ||
    !("Notification" in window)
  ) {
    return "unsupported";
  }
  if (Notification.permission === "denied") return "blocked";

  const subscription = await getSubscription();
  if (!subscription || Notification.permission !== "granted") return "off";
  // Keeps the server's copy current, and moves the device to whoever is signed in
  await saveSubscription(subscription);
  return "on";
}

export async function enablePush() {
  // Must come first: browsers only ask in direct response to a tap
  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    return permission === "denied" ? "blocked" : "off";
  }
  const registration = await navigator.serviceWorker.ready;
  // A subscription made with an older key can't be reused
  await (await registration.pushManager.getSubscription())?.unsubscribe();
  const subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToBytes(VAPID_PUBLIC_KEY),
  });
  try {
    await saveSubscription(subscription);
  } catch (err) {
    await subscription.unsubscribe();
    throw err;
  }
  return "on";
}

export async function disablePush() {
  const subscription = await getSubscription();
  if (!subscription) return "off";
  await supabase
    .from("push_subscriptions")
    .delete()
    .eq("endpoint", subscription.endpoint);
  await subscription.unsubscribe();
  return "off";
}
