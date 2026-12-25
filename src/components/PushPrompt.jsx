import { useEffect, useState } from "react";
import { BellRing, Share, SquarePlus } from "lucide-react";
import { useLanguage } from "../i18n/LanguageContext";
import { enablePush, getPushStatus } from "../utils/push";

const SEEN_KEY = "qg_push_prompt_seen";

function wasSeen() {
  try {
    return localStorage.getItem(SEEN_KEY) === "1";
  } catch {
    return false;
  }
}

function markSeen() {
  try {
    localStorage.setItem(SEEN_KEY, "1");
  } catch {
    // Without storage it will simply be offered again next time
  }
}

// Offers phone notifications once per device. The phone's own permission
// request only appears after "yes": someone who blocks it can't be asked again.
export default function PushPrompt() {
  const { t } = useLanguage();
  // null (hidden) | "off" (ask) | "needs-install" (iPhone steps) | "on" (thanks)
  const [view, setView] = useState(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (wasSeen()) return;
    let active = true;
    getPushStatus()
      .then((status) => {
        if (active && (status === "off" || status === "needs-install")) {
          setView(status);
        }
      })
      .catch((err) => console.warn("push prompt:", err));
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (view !== "on") return;
    const timer = setTimeout(() => setView(null), 4000);
    return () => clearTimeout(timer);
  }, [view]);

  function dismiss() {
    markSeen();
    setView(null);
  }

  async function handleYes() {
    setBusy(true);
    setFailed(false);
    try {
      const status = await enablePush();
      markSeen();
      setView(status === "on" ? "on" : null);
    } catch (err) {
      console.error("push prompt:", err);
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  if (!view) return null;

  if (view === "on") {
    return (
      <p
        role="status"
        className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-2xl p-3 text-xs font-bold"
      >
        {t("pushPrompt.done")}
      </p>
    );
  }

  const needsInstall = view === "needs-install";

  return (
    <section className="bg-white border border-indigo-200 rounded-2xl p-4 shadow-sm space-y-3">
      <div className="flex items-start gap-3">
        <span className="bg-indigo-100 text-indigo-600 rounded-xl p-2 shrink-0">
          <BellRing size={18} />
        </span>
        <div className="space-y-1">
          <h3 className="font-bold text-sm text-slate-800">
            {t("pushPrompt.title")}
          </h3>
          <p className="text-xs text-slate-600">
            {t(needsInstall ? "pushPrompt.installIntro" : "pushPrompt.body")}
          </p>
        </div>
      </div>

      {needsInstall && (
        <ol className="text-xs text-slate-700 space-y-2 list-decimal ps-5">
          <li>
            {t("pushPrompt.step1")}{" "}
            <Share size={14} className="inline text-indigo-600" />
          </li>
          <li>
            {t("pushPrompt.step2")}{" "}
            <SquarePlus size={14} className="inline text-indigo-600" />
          </li>
          <li>{t("pushPrompt.step3")}</li>
        </ol>
      )}

      {failed && (
        <p role="alert" className="text-xs text-rose-600">
          {t("notifications.pushFailed")}
        </p>
      )}

      <div className="flex gap-2">
        {!needsInstall && (
          <button
            type="button"
            disabled={busy}
            onClick={handleYes}
            className="flex-1 bg-indigo-600 text-white py-2 rounded-xl text-sm font-bold disabled:opacity-50"
          >
            {t("pushPrompt.yes")}
          </button>
        )}
        <button
          type="button"
          onClick={dismiss}
          className={`px-4 py-2 bg-slate-100 text-slate-600 rounded-xl text-sm ${needsInstall ? "flex-1 font-bold" : ""}`}
        >
          {t(needsInstall ? "pushPrompt.gotIt" : "pushPrompt.notNow")}
        </button>
      </div>
    </section>
  );
}
