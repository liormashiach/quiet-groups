import { useCallback, useEffect, useState } from "react";
import { ChevronDown } from "lucide-react";
import { supabase } from "../supabaseClient";
import { useLanguage } from "../i18n/LanguageContext";
import { useOnce } from "../hooks/useOnce";

// What people who left the building still owe. Only managers can read it.
// "version" changes when a tenant is replaced.
export default function FormerDebts({
  groupId,
  version,
  formatDate,
  onClosed,
}) {
  const { t } = useLanguage();
  const { once, isBusy } = useOnce();
  const [debts, setDebts] = useState([]);
  const [isOpen, setIsOpen] = useState(false);

  const reload = useCallback(async () => {
    const { data, error } = await supabase
      .from("former_debts")
      .select("*")
      .eq("group_id", groupId)
      .order("due_date", { ascending: true });
    if (error) console.warn("former_debts:", error.message);
    setDebts((data || []).filter((d) => !d.settled_at));
  }, [groupId]);

  useEffect(() => {
    reload();
  }, [reload, version]);

  async function close(debt, isPaid) {
    const question = isPaid ? "tenants.paidConfirm" : "tenants.dropConfirm";
    if (
      !window.confirm(t(question, { name: debt.debtor, title: debt.title }))
    ) {
      return;
    }
    const { error } = await supabase.rpc("close_former_debt", {
      p_debt: debt.id,
      p_paid: isPaid,
    });
    if (error) {
      alert(t("units.saveFailed"));
      return;
    }
    await reload();
    onClosed();
  }

  if (debts.length === 0) return null;
  const total = debts.reduce((sum, d) => sum + Number(d.amount), 0);

  return (
    <section className="bg-white rounded-2xl border border-slate-200 mb-3">
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        aria-expanded={isOpen}
        className="w-full flex items-center justify-between gap-2 p-3 text-xs font-bold text-slate-700"
      >
        {t("tenants.formerDebts", { count: debts.length })}
        <span className="flex items-center gap-1.5 text-rose-700">
          {total.toLocaleString()} ₪
          <ChevronDown
            size={15}
            className={`text-slate-400 transition ${isOpen ? "rotate-180" : ""}`}
          />
        </span>
      </button>
      {isOpen && (
        <ul className="px-3 pb-3 space-y-2">
          {debts.map((d) => (
            <li
              key={d.id}
              className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-xs space-y-2"
            >
              <div className="flex justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-bold text-slate-800">
                    {d.debtor} · {d.unit_name}
                  </div>
                  <div dir="auto" className="text-slate-500">
                    {d.title}
                    {d.due_date ? ` · ${formatDate(d.due_date)}` : ""}
                  </div>
                </div>
                <span className="font-bold text-rose-700 shrink-0">
                  {Number(d.amount)} ₪
                </span>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={isBusy(d.id)}
                  onClick={() => once(d.id, close, d, true)}
                  className="bg-emerald-600 text-white font-bold px-3 py-1.5 rounded-lg disabled:opacity-50"
                >
                  {t("tenants.paid")}
                </button>
                <button
                  type="button"
                  disabled={isBusy(d.id)}
                  onClick={() => once(d.id, close, d, false)}
                  className="text-slate-500 px-2 py-1.5"
                >
                  {t("tenants.drop")}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
