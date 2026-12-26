import { useState } from "react";
import { Check, Copy, MessageCircle, X } from "lucide-react";
import { supabase } from "../supabaseClient";
import { useLanguage } from "../i18n/LanguageContext";
import { findPaidEntry, owes } from "../utils/units";
import { toLocalIso } from "../utils/date";

// Frees an apartment for its next tenants: who leaves, which unpaid payments
// stay their debt, and a new group code so that the old link stops working.
export default function ReplaceTenantModal({
  group,
  unit,
  members,
  collections,
  amountOf,
  formatDate,
  onReplaced,
  onReplaceCode,
  getInviteText,
  onClose,
}) {
  const { t, isRTL } = useLanguage();
  // Kept as they were when the modal opened: replacing changes them
  const [tenants] = useState(() =>
    unit.members.map((m) => ({
      ...m,
      isManager: members.find((x) => x.user_id === m.userId)?.role === "admin",
    })),
  );
  const [unpaid] = useState(() => {
    const today = toLocalIso();
    return collections
      .filter(
        (c) =>
          (!c.due_date || c.due_date <= today) &&
          !findPaidEntry(c.paid_users, unit.unitName) &&
          c.payment_proofs?.[unit.unitName]?.status !== "pending_approval",
      )
      .map((c) => ({
        id: c.id,
        title: c.title,
        dueDate: c.due_date,
        payer: c.payer,
        amount: amountOf(c, unit.unitName).amount,
      }))
      .filter((c) => c.amount > 0)
      .sort((a, b) => (a.dueDate || "9").localeCompare(b.dueDate || "9"));
  });

  // Tenants leave and the owner stays, unless there are no known tenants
  const [likelyLeaving] = useState(() => {
    const known = tenants.filter((m) => m.role === "tenant");
    return known.length > 0 ? known : tenants.filter((m) => m.role !== "owner");
  });
  const [leavingIds, setLeavingIds] = useState(() =>
    likelyLeaving.map((m) => m.userId),
  );
  // Only what the people leaving should have paid
  const [debtIds, setDebtIds] = useState(() =>
    unpaid
      .filter(
        (c) =>
          c.dueDate &&
          (likelyLeaving.length === 0
            ? c.payer !== "owner"
            : likelyLeaving.some((m) => owes(c.payer, m.role))),
      )
      .map((c) => c.id),
  );
  const [debtor, setDebtor] = useState(() =>
    likelyLeaving.map((m) => m.name).join(", "),
  );
  const [withNewCode, setWithNewCode] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(null); // { inviteText, codeFailed }
  const [copied, setCopied] = useState(false);

  const toggle = (setIds, id) =>
    setIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );

  async function handleReplace(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const { error: rpcError } = await supabase.rpc("replace_tenants", {
      p_unit: unit.id,
      p_users: leavingIds,
      p_debts: debtIds,
      p_debtor: debtor,
    });
    if (rpcError) {
      setError(t("units.saveFailed"));
      setBusy(false);
      return;
    }
    // The tenants are already replaced, so a problem with the code is only
    // reported; it can be replaced again in the group's settings
    const newCode = withNewCode ? await onReplaceCode() : null;
    await onReplaced();
    setDone({
      inviteText: getInviteText(newCode || group.invite_code),
      codeFailed: withNewCode && !newCode,
    });
    setBusy(false);
  }

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(done.inviteText);
      setCopied(true);
    } catch {
      // The text is on the screen and can be selected
    }
  }

  const checkbox = "w-4 h-4 accent-indigo-600 shrink-0";

  return (
    <div
      className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50"
      dir={isRTL ? "rtl" : "ltr"}
    >
      <div className="bg-white w-full max-w-sm p-5 rounded-2xl shadow-xl max-h-[90vh] overflow-y-auto space-y-4">
        <div className="flex justify-between items-start gap-2">
          <h3 className="font-bold text-slate-800 text-base">
            {t("tenants.title", { unit: unit.unitName })}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("common.close")}
            className="text-slate-400 hover:text-slate-600"
          >
            <X size={18} />
          </button>
        </div>

        {done ? (
          <div className="space-y-3">
            <p role="status" className="text-sm font-bold text-emerald-700">
              {t("tenants.done", { unit: unit.unitName })}
            </p>
            {done.codeFailed && (
              <p role="alert" className="text-xs text-rose-600">
                {t("tenants.codeFailed")}
              </p>
            )}
            <div className="space-y-1.5">
              <h4 className="text-xs font-bold text-slate-600">
                {t("tenants.inviteTitle")}
              </h4>
              <p
                dir="auto"
                className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-xl p-3 whitespace-pre-line break-words"
              >
                {done.inviteText}
              </p>
            </div>
            <div className="flex gap-2">
              <a
                href={`https://wa.me/?text=${encodeURIComponent(done.inviteText)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 bg-emerald-600 text-white py-2 rounded-xl text-sm font-bold flex items-center justify-center gap-1.5"
              >
                <MessageCircle size={15} /> {t("weeklySummary.sendWhatsApp")}
              </a>
              <button
                type="button"
                onClick={handleCopy}
                className="px-3 py-2 bg-slate-100 text-slate-700 rounded-xl text-sm font-bold flex items-center gap-1.5"
              >
                {copied ? <Check size={14} /> : <Copy size={14} />}
                {copied ? t("common.copied") : t("common.copy")}
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleReplace} className="space-y-4">
            <section className="space-y-1.5">
              <h4 className="text-xs font-bold text-slate-600">
                {t("tenants.whoLeaves")}
              </h4>
              {tenants.length === 0 && (
                <p className="text-xs text-slate-500">{t("tenants.nobody")}</p>
              )}
              {tenants.map((m) => (
                <label
                  key={m.userId}
                  className="flex items-center gap-2 text-sm text-slate-800"
                >
                  <input
                    type="checkbox"
                    checked={leavingIds.includes(m.userId)}
                    onChange={() => toggle(setLeavingIds, m.userId)}
                    className={checkbox}
                  />
                  <span>
                    {m.name}
                    {m.role && (
                      <span className="text-[11px] text-slate-500">
                        {" "}
                        · {t(`roles.${m.role}`)}
                      </span>
                    )}
                    {m.isManager && (
                      <span className="block text-[11px] text-slate-500">
                        {t("tenants.managerNote")}
                      </span>
                    )}
                  </span>
                </label>
              ))}
            </section>

            {unpaid.length > 0 && (
              <section className="space-y-2">
                <h4 className="text-xs font-bold text-slate-600">
                  {t("tenants.debtsTitle")}
                </h4>
                <p className="text-[11px] text-slate-500">
                  {t("tenants.debtsHint")}
                </p>
                <div className="max-h-44 overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100">
                  {unpaid.map((c) => (
                    <label
                      key={c.id}
                      className="flex items-center gap-2 p-2 text-xs text-slate-800"
                    >
                      <input
                        type="checkbox"
                        checked={debtIds.includes(c.id)}
                        onChange={() => toggle(setDebtIds, c.id)}
                        className={checkbox}
                      />
                      <span className="flex-1 min-w-0">
                        <span dir="auto" className="block font-bold truncate">
                          {c.title}
                          {c.payer === "owner" && ` · ${t("roles.ownersOnly")}`}
                        </span>
                        {c.dueDate && (
                          <span className="text-[11px] text-slate-500">
                            {formatDate(c.dueDate)}
                          </span>
                        )}
                      </span>
                      <span className="font-bold shrink-0">{c.amount} ₪</span>
                    </label>
                  ))}
                </div>
                {debtIds.length > 0 && (
                  <label className="block text-xs font-bold text-slate-600">
                    {t("tenants.debtor")}
                    <input
                      type="text"
                      required
                      maxLength={80}
                      value={debtor}
                      onChange={(e) => setDebtor(e.target.value)}
                      className="w-full border border-slate-200 p-2.5 rounded-xl text-sm mt-1 font-normal"
                    />
                  </label>
                )}
              </section>
            )}

            <label className="flex items-center gap-2 text-xs text-slate-800 bg-slate-50 border border-slate-200 rounded-xl p-3">
              <input
                type="checkbox"
                checked={withNewCode}
                onChange={(e) => setWithNewCode(e.target.checked)}
                className={checkbox}
              />
              {t("tenants.newCode")}
            </label>

            {error && (
              <p role="alert" className="text-xs text-rose-600">
                {error}
              </p>
            )}

            <div className="flex gap-2">
              <button
                type="submit"
                disabled={busy}
                className="flex-1 bg-indigo-600 text-white py-2 rounded-xl text-sm font-bold disabled:opacity-50"
              >
                {busy ? t("common.saving") : t("tenants.confirm")}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 bg-slate-100 text-slate-600 rounded-xl text-sm"
              >
                {t("common.cancel")}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
