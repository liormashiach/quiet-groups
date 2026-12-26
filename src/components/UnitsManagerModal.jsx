import { useState } from "react";
import { GitMerge, Pencil, Trash2, UserRoundX, X } from "lucide-react";
import { supabase } from "../supabaseClient";
import { useLanguage } from "../i18n/LanguageContext";
import { UNIT_ROLES } from "../utils/units";
import ReplaceTenantModal from "./ReplaceTenantModal";
import {
  findExactUnit,
  findSimilarUnits,
  parseUnitNames,
} from "../utils/units";

export default function UnitsManagerModal({
  group,
  units,
  requests,
  members,
  onChanged,
  onRequestResolved,
  collections,
  amountOf,
  formatDate,
  onTenantsReplaced,
  onReplaceCode,
  getInviteText,
  onRole,
  onClose,
}) {
  const { t, isRTL } = useLanguage();
  const [namesText, setNamesText] = useState("");
  const [range, setRange] = useState({ from: "1", to: "" });
  const [editing, setEditing] = useState(null); // { id, name }
  const [merging, setMerging] = useState(null); // { id, intoId }
  const [replacing, setReplacing] = useState(null); // unit
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null); // { text, isError }

  const typedNames = parseUnitNames(namesText);
  const newNames = typedNames.filter((n) => !findExactUnit(n, units));
  const similarPairs = newNames
    .map((name, i) => ({
      name,
      other: findSimilarUnits(name, [
        ...units,
        ...newNames.slice(0, i).map((unitName) => ({ unitName })),
      ])[0]?.unitName,
    }))
    .filter((pair) => pair.other);

  const from = Number(range.from);
  const to = Number(range.to);
  const isRangeValid =
    Number.isInteger(from) &&
    Number.isInteger(to) &&
    from >= 0 &&
    to >= from &&
    to - from < 300;

  async function run(fn, args) {
    setBusy(true);
    setMessage(null);
    const { data, error } = await supabase.rpc(fn, args);
    if (error) {
      setMessage({
        text: error.message.includes("duplicate_name")
          ? t("units.duplicateName")
          : t("units.saveFailed"),
        isError: true,
      });
    } else {
      await onChanged();
    }
    setBusy(false);
    return { ok: !error, data };
  }

  async function addNames(names) {
    const { ok, data } = await run("add_units", {
      p_group: group.id,
      p_names: names,
    });
    if (ok) setMessage({ text: t("units.added", { count: data }) });
    return ok;
  }

  async function handleAddTyped(e) {
    e.preventDefault();
    if (newNames.length && (await addNames(newNames))) setNamesText("");
  }

  async function handleAddRange(e) {
    e.preventDefault();
    if (!isRangeValid) return;
    const names = Array.from({ length: to - from + 1 }, (_, i) =>
      t("units.apartmentName", { number: from + i }),
    );
    if (await addNames(names)) setRange({ from: "1", to: "" });
  }

  async function handleRename(e) {
    e.preventDefault();
    const { ok } = await run("rename_unit", {
      p_unit: editing.id,
      p_name: editing.name,
    });
    if (ok) setEditing(null);
  }

  async function handleMerge(unit) {
    const into = units.find((u) => u.id === merging.intoId);
    if (
      !into ||
      !window.confirm(
        t("units.mergeConfirm", { from: unit.unitName, into: into.unitName }),
      )
    )
      return;
    const { ok } = await run("merge_units", {
      p_from: unit.id,
      p_into: into.id,
    });
    if (ok) setMerging(null);
  }

  async function handleDelete(unit) {
    if (!window.confirm(t("units.deleteConfirm", { name: unit.unitName })))
      return;
    await run("delete_unit", { p_unit: unit.id });
  }

  async function handleResolve(request, unit, add) {
    const { ok } = await run("resolve_unit_request", {
      p_request: request.id,
      p_unit: unit?.id || null,
      p_add: add,
    });
    if (ok && (unit || add)) {
      onRequestResolved(request, unit?.unitName || request.name);
    }
  }

  const missingRoles =
    group.type === "building"
      ? units.flatMap((u) => u.members).filter((m) => !m.role).length
      : 0;

  if (replacing) {
    return (
      <ReplaceTenantModal
        group={group}
        unit={replacing}
        members={members}
        collections={collections}
        amountOf={amountOf}
        formatDate={formatDate}
        onReplaced={onTenantsReplaced}
        onReplaceCode={onReplaceCode}
        getInviteText={getInviteText}
        onClose={() => setReplacing(null)}
      />
    );
  }

  return (
    <div
      className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50"
      dir={isRTL ? "rtl" : "ltr"}
    >
      <div className="bg-white w-full max-w-sm p-5 rounded-2xl shadow-xl max-h-[90vh] overflow-y-auto space-y-4">
        <div className="flex justify-between items-start gap-2">
          <div>
            <h3 className="font-bold text-slate-800 text-base">
              {t(`units.${group.type}.manageTitle`, { count: units.length })}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {t("units.manageHint")}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("common.close")}
            className="text-slate-400 hover:text-slate-600"
          >
            <X size={18} />
          </button>
        </div>

        {message && (
          <p
            role={message.isError ? "alert" : "status"}
            className={`text-xs font-bold ${message.isError ? "text-rose-600" : "text-emerald-700"}`}
          >
            {message.text}
          </p>
        )}

        {missingRoles > 0 && (
          <p className="text-xs text-amber-900 bg-amber-50 border border-amber-300 rounded-xl p-2.5">
            {t("roles.missingCount", { count: missingRoles })}
          </p>
        )}

        {requests.length > 0 && (
          <section className="space-y-2">
            <h4 className="text-xs font-bold text-amber-800">
              {t("units.requestsTitle", { count: requests.length })}
            </h4>
            {requests.map((r) => {
              const requester = members.find((m) => m.user_id === r.user_id);
              const exact = findExactUnit(r.name, units);
              const similar = findSimilarUnits(r.name, units).slice(0, 3);
              return (
                <div
                  key={r.id}
                  className="bg-amber-50 border border-amber-200 rounded-xl p-3 space-y-2"
                >
                  <p className="text-xs text-slate-800">
                    {t("units.requestLine", {
                      person: requester?.profiles?.display_name || "",
                    })}{" "}
                    <b>{r.name}</b>
                  </p>
                  {similar.length > 0 && (
                    <p className="text-[11px] text-amber-800">
                      {t("units.requestSimilar")}
                    </p>
                  )}
                  <div className="flex flex-wrap gap-1.5">
                    {similar.map((u) => (
                      <button
                        key={u.id}
                        type="button"
                        disabled={busy}
                        onClick={() => handleResolve(r, u, false)}
                        className="bg-indigo-600 text-white text-xs font-bold px-2.5 py-1.5 rounded-lg disabled:opacity-50"
                      >
                        {t("units.connectTo", { name: u.unitName })}
                      </button>
                    ))}
                    {!exact && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleResolve(r, null, true)}
                        className="bg-white border border-slate-300 text-slate-700 text-xs font-bold px-2.5 py-1.5 rounded-lg disabled:opacity-50"
                      >
                        {t("units.addNew")}
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleResolve(r, null, false)}
                      className="text-slate-500 text-xs px-2 py-1.5"
                    >
                      {t("units.dismiss")}
                    </button>
                  </div>
                </div>
              );
            })}
          </section>
        )}

        {group.type === "building" && (
          <form
            onSubmit={handleAddRange}
            className="flex items-end gap-2 text-xs font-bold text-slate-600"
          >
            {["from", "to"].map((field) => (
              <label key={field} className="flex-1">
                {t(`units.${field}`)}
                <input
                  type="number"
                  min="0"
                  inputMode="numeric"
                  value={range[field]}
                  onChange={(e) =>
                    setRange((prev) => ({ ...prev, [field]: e.target.value }))
                  }
                  className="w-full border border-slate-200 p-2 rounded-xl text-sm mt-1 font-normal"
                />
              </label>
            ))}
            <button
              type="submit"
              disabled={busy || !isRangeValid || !range.to}
              className="bg-indigo-600 text-white px-3 py-2.5 rounded-xl disabled:opacity-40"
            >
              {t("units.addRange")}
            </button>
          </form>
        )}

        <form onSubmit={handleAddTyped} className="space-y-2">
          <label className="text-xs font-bold text-slate-600 block">
            {t(`units.${group.type}.addLabel`)}
            <textarea
              rows={units.length ? 2 : 5}
              value={namesText}
              onChange={(e) => setNamesText(e.target.value)}
              placeholder={t(`units.${group.type}.addPlaceholder`)}
              className="w-full border border-slate-200 p-2.5 rounded-xl text-sm mt-1 font-normal"
            />
          </label>
          {typedNames.length > newNames.length && (
            <p className="text-[11px] text-slate-500">
              {t("units.skipping", {
                count: typedNames.length - newNames.length,
              })}
            </p>
          )}
          {similarPairs.map((pair) => (
            <p key={pair.name} className="text-[11px] text-amber-700">
              {t("units.similarWarning", pair)}
            </p>
          ))}
          <button
            type="submit"
            disabled={busy || newNames.length === 0}
            className="w-full bg-indigo-600 text-white py-2 rounded-xl text-sm font-bold disabled:opacity-40"
          >
            {t("units.addCount", { count: newNames.length })}
          </button>
        </form>

        <ul className="space-y-1.5">
          {units.map((u) => (
            <li
              key={u.id}
              className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2"
            >
              {editing?.id === u.id ? (
                <form onSubmit={handleRename} className="flex gap-1.5">
                  <input
                    type="text"
                    autoFocus
                    required
                    maxLength={60}
                    aria-label={t("units.rename")}
                    value={editing.name}
                    onChange={(e) =>
                      setEditing({ id: u.id, name: e.target.value })
                    }
                    className="min-w-0 flex-1 border border-slate-300 rounded-lg px-2 py-1 text-sm"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="bg-indigo-600 text-white text-xs font-bold px-2.5 rounded-lg disabled:opacity-50"
                  >
                    {t("common.save")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditing(null)}
                    className="text-slate-500 text-xs px-1"
                  >
                    {t("common.cancel")}
                  </button>
                </form>
              ) : (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-bold text-sm text-slate-800 truncate">
                        {u.unitName}
                      </div>
                      {(group.type !== "building" ||
                        u.members.length === 0) && (
                        <div className="text-[11px] text-slate-500 truncate">
                          {u.members.map((m) => m.name).join(", ") ||
                            t("units.nobodyYet")}
                        </div>
                      )}
                    </div>
                    <div className="flex shrink-0">
                      {group.type === "building" && (
                        <button
                          type="button"
                          title={t("tenants.replace")}
                          aria-label={t("tenants.replace")}
                          disabled={busy}
                          onClick={() => setReplacing(u)}
                          className="p-2 text-slate-400 hover:text-indigo-600"
                        >
                          <UserRoundX size={14} />
                        </button>
                      )}
                      <button
                        type="button"
                        title={t("units.rename")}
                        aria-label={t("units.rename")}
                        onClick={() => {
                          setMerging(null);
                          setEditing({ id: u.id, name: u.unitName });
                        }}
                        className="p-2 text-slate-400 hover:text-indigo-600"
                      >
                        <Pencil size={14} />
                      </button>
                      {units.length > 1 && (
                        <button
                          type="button"
                          title={t("units.merge")}
                          aria-label={t("units.merge")}
                          onClick={() =>
                            setMerging(
                              merging?.id === u.id
                                ? null
                                : { id: u.id, intoId: "" },
                            )
                          }
                          className="p-2 text-slate-400 hover:text-indigo-600"
                        >
                          <GitMerge size={14} />
                        </button>
                      )}
                      <button
                        type="button"
                        title={t("units.delete")}
                        aria-label={t("units.delete")}
                        disabled={busy}
                        onClick={() => handleDelete(u)}
                        className="p-2 text-slate-400 hover:text-rose-600"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                  {group.type === "building" && u.members.length > 0 && (
                    <ul className="mt-2 space-y-1.5">
                      {u.members.map((m) => (
                        <li
                          key={m.userId}
                          className="flex items-center justify-between gap-2 text-xs text-slate-600"
                        >
                          <span className="truncate">{m.name}</span>
                          <select
                            value={m.role || ""}
                            disabled={busy}
                            onChange={async (e) => {
                              const role = e.target.value;
                              setBusy(true);
                              await onRole(u, m.userId, role);
                              setBusy(false);
                            }}
                            aria-label={t("roles.roleOf", { name: m.name })}
                            className={`border rounded-lg px-1.5 py-1 text-[11px] font-bold shrink-0 ${
                              m.role
                                ? "bg-white border-slate-200 text-slate-700"
                                : "bg-amber-50 border-amber-300 text-amber-900"
                            }`}
                          >
                            {!m.role && (
                              <option value="">{t("roles.unset")}</option>
                            )}
                            {UNIT_ROLES.map((role) => (
                              <option key={role} value={role}>
                                {t(`roles.${role}`)}
                              </option>
                            ))}
                          </select>
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              )}
              {merging?.id === u.id && (
                <div className="flex gap-1.5 mt-2">
                  <select
                    value={merging.intoId}
                    aria-label={t("units.mergeInto")}
                    onChange={(e) =>
                      setMerging({ id: u.id, intoId: e.target.value })
                    }
                    className="min-w-0 flex-1 border border-slate-300 bg-white rounded-lg px-2 py-1 text-xs"
                  >
                    <option value="">{t("units.mergeInto")}</option>
                    {units
                      .filter((other) => other.id !== u.id)
                      .map((other) => (
                        <option key={other.id} value={other.id}>
                          {other.unitName}
                        </option>
                      ))}
                  </select>
                  <button
                    type="button"
                    disabled={busy || !merging.intoId}
                    onClick={() => handleMerge(u)}
                    className="bg-indigo-600 text-white text-xs font-bold px-2.5 rounded-lg disabled:opacity-40"
                  >
                    {t("units.merge")}
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
