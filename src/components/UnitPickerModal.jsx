import { useState } from "react";
import { Check, Search, X } from "lucide-react";
import { supabase } from "../supabaseClient";
import { useLanguage } from "../i18n/LanguageContext";
import { findExactUnit } from "../utils/units";
import RoleChoice from "./RoleChoice";

// Chooses which units a member belongs to. Parents use it for themselves;
// a manager can open it for anyone. Only managers can put names on the list,
// so a parent who can't find theirs sends a request. Their first choice is
// final: after it only a manager can change it, which the database enforces.
export default function UnitPickerModal({
  group,
  member,
  units,
  isSelf,
  isManager,
  pendingName,
  onClose,
  onSaved,
  onRequested,
}) {
  const { t, isRTL } = useLanguage();
  const [selectedIds, setSelectedIds] = useState(() =>
    units
      .filter((u) => u.members.some((m) => m.userId === member.user_id))
      .map((u) => u.id),
  );
  const myNames = units
    .filter((u) => u.members.some((m) => m.userId === member.user_id))
    .map((u) => u.unitName);
  const isLocked = isSelf && !isManager && myNames.length > 0;
  const hasRoles = group.type === "building";
  const [roles, setRoles] = useState(() =>
    Object.fromEntries(
      units.flatMap((u) =>
        u.members
          .filter((m) => m.userId === member.user_id && m.role)
          .map((m) => [u.id, m.role]),
      ),
    ),
  );
  // A manager may not know someone's role, but everyone knows their own
  const isRoleMissing =
    hasRoles && isSelf && selectedIds.some((id) => !roles[id]);
  const [search, setSearch] = useState("");
  const [showRequest, setShowRequest] = useState(false);
  const [requestName, setRequestName] = useState(pendingName || "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const visibleUnits = units.filter((u) =>
    u.unitName.toLowerCase().includes(search.trim().toLowerCase()),
  );

  function toggle(id) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  async function handleSave() {
    setBusy(true);
    setError("");
    const { error: rpcError } = await supabase.rpc("set_member_units", {
      p_group: group.id,
      p_user: member.user_id,
      p_units: selectedIds,
      ...(hasRoles && { p_roles: roles }),
    });
    setBusy(false);
    if (rpcError) {
      setError(t("units.saveFailed"));
      return;
    }
    onSaved(units.filter((u) => selectedIds.includes(u.id)));
  }

  async function handleRequest(e) {
    e.preventDefault();
    const name = requestName.trim();
    if (!name) return;
    const existing = findExactUnit(name, units);
    if (existing && !isLocked) {
      setError(t("units.alreadyListed", { name: existing.unitName }));
      setSearch("");
      setShowRequest(false);
      setSelectedIds((prev) => [...new Set([...prev, existing.id])]);
      return;
    }
    setBusy(true);
    setError("");
    const { error: rpcError } = await supabase.rpc("request_unit", {
      p_group: group.id,
      p_name: name,
    });
    setBusy(false);
    if (rpcError) setError(t("units.saveFailed"));
    else onRequested(name);
  }

  return (
    <div
      className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50"
      dir={isRTL ? "rtl" : "ltr"}
    >
      <div className="bg-white w-full max-w-sm p-5 rounded-2xl space-y-3 shadow-xl max-h-[90vh] flex flex-col">
        <div className="flex justify-between items-start gap-2">
          <div>
            <h3 className="font-bold text-slate-800 text-base">
              {isLocked
                ? t("units.lockedTitle", { units: myNames.join(", ") })
                : isSelf
                  ? t(`units.${group.type}.pickTitle`)
                  : t("units.pickForMember", {
                      name: member.profiles?.display_name || "",
                    })}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {isLocked
                ? t("units.lockedHint")
                : t(`units.${group.type}.pickHint`)}
            </p>
            {isSelf && !isManager && !isLocked && (
              <p className="text-xs font-bold text-slate-700 mt-1">
                {t("units.onceHint")}
              </p>
            )}
            {isLocked && pendingName && (
              <p className="text-xs font-bold text-amber-800 mt-1">
                {t("units.waitingTitle", { name: pendingName })}
              </p>
            )}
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

        {!isLocked && (
          <>
            {units.length > 8 && (
              <label className="flex items-center gap-2 border border-slate-200 rounded-xl px-3 py-2">
                <Search size={14} className="text-slate-400 shrink-0" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t("units.search")}
                  className="w-full text-sm focus:outline-none"
                />
              </label>
            )}

            <div className="space-y-1.5 overflow-y-auto min-h-0">
              {visibleUnits.map((u) => {
                const checked = selectedIds.includes(u.id);
                return (
                  <div
                    key={u.id}
                    className={`rounded-xl border ${
                      checked
                        ? "bg-indigo-50 border-indigo-400"
                        : "bg-white border-slate-200"
                    }`}
                  >
                    <label className="flex items-center gap-2.5 px-3 py-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggle(u.id)}
                        className="sr-only peer"
                      />
                      <span
                        className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 peer-focus-visible:ring-2 ring-indigo-400 ${
                          checked
                            ? "bg-indigo-600 border-indigo-600 text-white"
                            : "border-slate-300"
                        }`}
                      >
                        {checked && <Check size={13} />}
                      </span>
                      <span className="font-bold text-sm text-slate-800">
                        {u.unitName}
                      </span>
                      {u.members.length > 0 && (
                        <span className="text-[11px] text-slate-500 truncate">
                          {u.members.map((m) => m.name).join(", ")}
                        </span>
                      )}
                    </label>
                    {checked && hasRoles && (
                      <div className="px-3 pb-3">
                        <RoleChoice
                          unitName={u.unitName}
                          value={roles[u.id]}
                          onChange={(role) =>
                            setRoles((prev) => ({ ...prev, [u.id]: role }))
                          }
                        />
                      </div>
                    )}
                  </div>
                );
              })}
              {visibleUnits.length === 0 && (
                <p className="text-xs text-slate-500 text-center py-4">
                  {t("units.noMatches")}
                </p>
              )}
            </div>
          </>
        )}

        {error && (
          <p role="alert" className="text-xs text-rose-600">
            {error}
          </p>
        )}

        {!isLocked && (
          <div className="flex flex-wrap gap-2">
            {isRoleMissing && (
              <p className="w-full text-xs font-bold text-amber-800">
                {t("roles.missingMine")}
              </p>
            )}
            <button
              type="button"
              disabled={busy || isRoleMissing}
              onClick={handleSave}
              className="flex-1 bg-indigo-600 text-white py-2 rounded-xl text-sm font-bold disabled:opacity-50"
            >
              {t("common.save")}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-slate-100 text-slate-600 rounded-xl text-sm"
            >
              {t("common.cancel")}
            </button>
          </div>
        )}

        {isSelf &&
          (showRequest || isLocked ? (
            <form
              onSubmit={handleRequest}
              className="border-t border-slate-200 pt-3 space-y-2"
            >
              <label className="text-xs font-bold text-slate-600 block">
                {t(`units.${group.type}.requestLabel`)}
                <input
                  type="text"
                  required
                  autoFocus={!isLocked}
                  maxLength={60}
                  value={requestName}
                  onChange={(e) => setRequestName(e.target.value)}
                  className="w-full border border-slate-200 p-2.5 rounded-xl text-sm mt-1 font-normal"
                />
              </label>
              <button
                type="submit"
                disabled={busy}
                className="w-full bg-slate-800 text-white py-2 rounded-xl text-sm font-bold disabled:opacity-50"
              >
                {t("units.sendRequest")}
              </button>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setShowRequest(true)}
              className="text-xs font-bold text-indigo-600 py-1"
            >
              {t("units.notFound")}
            </button>
          ))}
      </div>
    </div>
  );
}
