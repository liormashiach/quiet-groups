import { useEffect, useState } from "react";
import { BellRing } from "lucide-react";
import { useLanguage } from "../i18n/LanguageContext";
import { disablePush, enablePush, getPushStatus } from "../utils/push";

export default function PushToggle() {
  const { t } = useLanguage();
  const [status, setStatus] = useState(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    getPushStatus()
      .catch((err) => {
        console.warn("push status:", err);
        return "off";
      })
      .then((next) => active && setStatus(next));
    return () => {
      active = false;
    };
  }, []);

  async function handleToggle() {
    setBusy(true);
    setFailed(false);
    try {
      setStatus(await (status === "on" ? disablePush() : enablePush()));
    } catch (err) {
      console.error("push toggle:", err);
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  if (!status || status === "unsupported") return null;

  const hint = failed
    ? t("notifications.pushFailed")
    : status === "needs-install"
      ? t("notifications.pushNeedsInstall")
      : status === "blocked"
        ? t("notifications.pushBlocked")
        : t("notifications.pushHint");
  const canToggle = status === "on" || status === "off";

  return (
    <div className="mb-2 p-2 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
          <BellRing size={13} className="text-indigo-600 shrink-0" />
          {t("notifications.pushTitle")}
        </span>
        {canToggle && (
          <button
            type="button"
            role="switch"
            aria-checked={status === "on"}
            aria-label={t("notifications.pushTitle")}
            disabled={busy}
            onClick={handleToggle}
            className={`text-[11px] font-bold px-2.5 py-1 rounded-lg transition disabled:opacity-50 ${
              status === "on"
                ? "bg-emerald-100 text-emerald-800"
                : "bg-indigo-600 text-white"
            }`}
          >
            {status === "on"
              ? t("notifications.pushOn")
              : t("notifications.pushEnable")}
          </button>
        )}
      </div>
      <p className={`text-[10px] ${failed ? "text-rose-600" : "text-slate-500"}`}>
        {hint}
      </p>
    </div>
  );
}
