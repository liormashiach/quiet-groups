import React, { useState } from "react";
import {
  Wrench,
  Plus,
  Edit2,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Calendar,
} from "lucide-react";
import { toLocalIso } from "../utils/date";

export default function MaintenanceView({
  assets = [],
  canManage,
  openCreateAssetModal,
  openEditAssetModal,
  handleDeleteAsset,
  onMarkServicedToday,
  formatHebrewDate,
}) {
  const [filterMode, setFilterMode] = useState("all"); // "all" | "urgent" | "ok"

  function getAssetSchedule(asset) {
    const intervalDays = Number(asset.interval_days) || 365;
    if (!asset.last_service_date) {
      return {
        nextDateStr: null,
        diffDays: null,
        status: "unknown",
        label: "לא הוגדר תאריך",
      };
    }

    const lastDate = new Date(
      `${asset.last_service_date.split("T")[0]}T00:00:00`,
    );
    const nextDate = new Date(lastDate);
    nextDate.setDate(nextDate.getDate() + intervalDays);

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const diffDays = Math.ceil((nextDate - today) / (1000 * 60 * 60 * 24));
    const nextIso = toLocalIso(nextDate);

    if (diffDays < 0) {
      return {
        nextDateStr: nextIso,
        diffDays,
        status: "overdue",
        label: `באיחור של ${Math.abs(diffDays)} ימים`,
      };
    }
    if (diffDays <= 30) {
      return {
        nextDateStr: nextIso,
        diffDays,
        status: "due_soon",
        label: `בעוד ${diffDays} ימים`,
      };
    }
    return {
      nextDateStr: nextIso,
      diffDays,
      status: "ok",
      label: `בעוד ${diffDays} ימים`,
    };
  }

  const enrichedAssets = assets.map((asset) => ({
    asset,
    schedule: getAssetSchedule(asset),
  }));

  const filteredAssets = enrichedAssets.filter(({ schedule }) => {
    if (filterMode === "urgent") {
      return schedule.status === "overdue" || schedule.status === "due_soon";
    }
    if (filterMode === "ok") {
      return schedule.status === "ok";
    }
    return true;
  });

  return (
    <div className="space-y-3" dir="rtl">
      <div className="flex justify-between items-center gap-2 flex-wrap">
        <div className="flex gap-1.5 text-xs font-bold flex-wrap">
          {[
            { id: "all", label: `הכל (${assets.length})` },
            { id: "urgent", label: "דורש טיפול / קרוב ⚠️" },
            { id: "ok", label: "תקין לעכשיו ✅" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterMode(tab.id)}
              className={`px-3 py-1 rounded-xl border transition ${
                filterMode === tab.id
                  ? "bg-indigo-600 text-white border-indigo-600 shadow-xs"
                  : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {typeof openCreateAssetModal === "function" && (
          <button
            type="button"
            onClick={openCreateAssetModal}
            className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs px-3 py-1.5 rounded-xl flex items-center gap-1 font-bold shadow-xs transition shrink-0"
          >
            <Plus size={14} /> נכס / מכשיר חדש
          </button>
        )}
      </div>

      {filteredAssets.length === 0 ? (
        <div className="text-center py-8 bg-white rounded-2xl border border-dashed border-slate-300 space-y-2">
          <Wrench size={24} className="mx-auto text-slate-400" />
          <p className="text-xs text-slate-500">
            {assets.length === 0
              ? "אין עדיין נכסים או מכשירים מוגדרים למעקב תחזוקה."
              : "אין נכסים העונים על תנאי הסינון."}
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredAssets.map(({ asset, schedule }) => {
            const allowManage =
              typeof canManage === "function"
                ? canManage(asset.owner_name || "")
                : true;
            const isUrgent =
              schedule.status === "overdue" || schedule.status === "due_soon";

            return (
              <div
                key={asset.id}
                className={`bg-white p-4 rounded-2xl border shadow-xs space-y-2.5 ${
                  schedule.status === "overdue"
                    ? "border-rose-300 bg-rose-50/20"
                    : schedule.status === "due_soon"
                      ? "border-amber-300 bg-amber-50/20"
                      : "border-slate-200"
                }`}
              >
                <div className="flex justify-between items-start gap-2">
                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[10px] bg-slate-100 text-slate-700 px-2 py-0.5 rounded-md font-bold">
                        {asset.category || "תחזוקה"}
                      </span>
                      {isUrgent && (
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded-full font-bold inline-flex items-center gap-1 ${
                            schedule.status === "overdue"
                              ? "bg-rose-100 text-rose-800"
                              : "bg-amber-100 text-amber-800"
                          }`}
                        >
                          <AlertTriangle size={11} /> {schedule.label}
                        </span>
                      )}
                    </div>
                    <h3 className="font-bold text-base text-slate-800">
                      {asset.name}
                    </h3>
                  </div>

                  {allowManage && (
                    <div className="flex items-center gap-1 text-slate-400 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditAssetModal?.(asset)}
                        className="p-1 hover:text-indigo-600 transition"
                        title="ערוך נכס"
                      >
                        <Edit2 size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteAsset?.(asset.id)}
                        className="p-1 hover:text-rose-600 transition"
                        title="מחק נכס"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  )}
                </div>

                {asset.notes && (
                  <p className="text-xs text-slate-600 whitespace-pre-line">
                    {asset.notes}
                  </p>
                )}

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 flex-wrap text-xs">
                  <div className="text-slate-500 flex items-center gap-3 flex-wrap">
                    <span className="inline-flex items-center gap-1">
                      <Calendar size={12} /> אחרון:{" "}
                      {asset.last_service_date && formatHebrewDate
                        ? formatHebrewDate(asset.last_service_date)
                        : asset.last_service_date || "לא צוין"}
                    </span>
                    {schedule.nextDateStr && (
                      <span>
                        הבא:{" "}
                        {formatHebrewDate
                          ? formatHebrewDate(schedule.nextDateStr)
                          : schedule.nextDateStr}
                      </span>
                    )}
                  </div>

                  {typeof onMarkServicedToday === "function" && (
                    <button
                      type="button"
                      onClick={() => onMarkServicedToday(asset)}
                      className="bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 px-3 py-1 rounded-xl text-xs font-bold inline-flex items-center gap-1 transition"
                    >
                      <CheckCircle2 size={13} /> בוצע היום
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
