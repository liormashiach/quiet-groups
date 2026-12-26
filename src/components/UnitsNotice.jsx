import { useState } from "react";
import { Users } from "lucide-react";
import { useLanguage } from "../i18n/LanguageContext";
import RoleChoice from "./RoleChoice";

const skipKey = (groupId) => `qg_no_unit_${groupId}`;

function wasSkipped(groupId) {
  try {
    return localStorage.getItem(skipKey(groupId)) === "1";
  } catch {
    return false;
  }
}

// Shows the one thing that's missing: a list (manager), requests to answer
// (manager), or choosing a unit (member). Otherwise nothing.
export default function UnitsNotice({
  group,
  unitData,
  isAdmin,
  myUserId,
  onManage,
  onPick,
  onRole, // (unit, role) => Promise
}) {
  const { t } = useLanguage();
  const [skipped, setSkipped] = useState(() => wasSkipped(group.id));
  const { units, myUnits, requests } = unitData;
  const myRequest = requests.find((r) => r.user_id === myUserId);

  const [busy, setBusy] = useState(false);
  const unitWithoutRole =
    group.type === "building" &&
    myUnits.find((u) =>
      u.members.some((m) => m.userId === myUserId && !m.role),
    );

  let title;
  let body;
  let action;
  let onAction;
  if (isAdmin && requests.length > 0) {
    title = t("units.requestsTitle", { count: requests.length });
    action = t("units.reviewRequests");
    onAction = onManage;
  } else if (isAdmin && units.length === 0) {
    title = t(`units.${group.type}.createTitle`);
    body = t(`units.${group.type}.createBody`);
    action = t("units.createAction");
    onAction = onManage;
  } else if (!isAdmin && myUnits.length === 0 && myRequest) {
    title = t("units.waitingTitle", { name: myRequest.name });
    body = t("units.waitingBody");
  } else if (!isAdmin && myUnits.length === 0 && units.length > 0 && !skipped) {
    title = t(`units.${group.type}.pickTitle`);
    body = t(`units.${group.type}.pickBody`);
    action = t("units.pickAction");
    onAction = onPick;
  } else if (unitWithoutRole) {
    title = t("roles.question", { unit: unitWithoutRole.unitName });
    body = isAdmin ? t("roles.why") : t("roles.whyOnce");
  } else {
    return null;
  }

  function handleSkip() {
    try {
      localStorage.setItem(skipKey(group.id), "1");
    } catch {
      // Without storage it is simply shown again next time
    }
    setSkipped(true);
  }

  return (
    <section className="bg-amber-50 border border-amber-300 rounded-2xl p-4 space-y-3">
      <div className="flex items-start gap-3">
        <span className="bg-amber-200 text-amber-900 rounded-xl p-2 shrink-0">
          <Users size={18} />
        </span>
        <div className="space-y-1">
          <h3 className="font-bold text-sm text-slate-900">{title}</h3>
          {body && <p className="text-xs text-slate-700">{body}</p>}
        </div>
      </div>
      {unitWithoutRole && !action && (
        <RoleChoice
          unitName={unitWithoutRole.unitName}
          disabled={busy}
          onChange={async (role) => {
            setBusy(true);
            await onRole(unitWithoutRole, role);
            setBusy(false);
          }}
        />
      )}
      {action && (
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onAction}
            className="flex-1 bg-indigo-600 text-white py-2 rounded-xl text-sm font-bold"
          >
            {action}
          </button>
          {!isAdmin && (
            <button
              type="button"
              onClick={handleSkip}
              className="px-3 py-2 text-slate-600 text-xs"
            >
              {t("units.notRelevant")}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
