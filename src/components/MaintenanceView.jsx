import React, { useState } from "react";
import {
  Wrench,
  Plus,
  Edit2,
  Trash2,
  CheckCircle,
  AlertTriangle,
  Clock,
  Filter,
} from "lucide-react";

export default function MaintenanceView({
  assets = [],
  canManage,
  openCreateAssetModal,
  openEditAssetModal,
  handleDeleteAsset,
  onMarkServicedToday,
  formatHebrewDate,
}) {
  const [statusFilter, setStatusFilter] = useState("all"); // all | urgent | ok

  function getServiceStatus(lastDateStr, intervalDays = 365) {
    if (!lastDateStr)
      return { status: "unknown", label: "לא הוגדר תאריך", daysLeft: null };

    const lastDate = new Date(lastDateStr + "T00:00:00");
    const nextDate = new Date(lastDate);
    nextDate.setDate(nextDate.getDate() + (parseInt(intervalDays, 10) || 365));

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const diffTime = nextDate - today;
    const daysLeft = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    const nextDateIso = nextDate.toISOString().split("T")[0];

    if (daysLeft < 0) {
      return {
        status: "overdue",
        label: `באיחור של ${Math.abs(daysLeft)} ימים`,
        daysLeft,
        nextDateIso,
      };
    }
    if (daysLeft <= 30) {
      return {
        status: "soon",
        label: `בעוד ${daysLeft} ימים`,
        daysLeft,
        nextDateIso,
      };
    }
    return {
      status: "ok",
      label: `בעוד ${daysLeft} ימים`,
      daysLeft,
      nextDateIso,
    };
  }

  // סינון הנכסים לפי הבחירה
  const filteredAssets = assets.filter((asset) => {
    const serviceInfo = getServiceStatus(
      asset.last_service_date,
      asset.interval_days,
    );
    if (statusFilter === "urgent") {
      return serviceInfo.status === "overdue" || serviceInfo.status === "soon";
    }
    if (statusFilter === "ok") {
      return serviceInfo.status === "ok";
    }
    return true; // "all"
  });

  return (
    <div className="space-y-3" dir="rtl">
      <div className="flex justify-between items-center">
        <h3 className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
          <Wrench size={15} className="text-indigo-600" /> מעקב נכסים ותחזוקה
          מונעת
        </h3>
        <button
          type="button"
          onClick={() => openCreateAssetModal()}
          className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs px-3 py-1.5 rounded-xl flex items-center gap-1 font-bold shadow-sm transition shrink-0"
        >
          <Plus size={15} /> נכס / מכשיר חדש
        </button>
      </div>

      {/* סרגל סינון מהיר */}
      <div className="flex gap-1.5 text-xs font-bold">
        {[
          { id: "all", label: `הכל (${assets.length})` },
          { id: "urgent", label: "דורש טיפול / קרוב ⚠️" },
          { id: "ok", label: "תקין לעכשיו ✅" },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setStatusFilter(tab.id)}
            className={`px-3 py-1 rounded-xl border transition ${
              statusFilter === tab.id
                ? "bg-indigo-600 text-white border-indigo-600 shadow-sm"
                : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {filteredAssets.length === 0 ? (
        <div className="text-center py-8 bg-white rounded-2xl border border-dashed border-slate-300 space-y-2">
          <Wrench size={26} className="mx-auto text-slate-400" />
          <p className="text-xs text-slate-500">
            {statusFilter !== "all"
              ? "אין נכסים העונים על תנאי הסינון."
              : "אין עדיין נכסים או מכשירים מוגדרים למעקב תחזוקה."}
          </p>
        </div>
      ) : (
        filteredAssets.map((asset) => {
          const serviceInfo = getServiceStatus(
            asset.last_service_date,
            asset.interval_days,
          );

          return (
            <div
              key={asset.id}
              className={`bg-white p-4 rounded-2xl shadow-sm border space-y-2.5 transition ${
                serviceInfo.status === "overdue"
                  ? "border-rose-300 bg-rose-50/20"
                  : serviceInfo.status === "soon"
                    ? "border-amber-300 bg-amber-50/20"
                    : "border-slate-200"
              }`}
            >
              <div className="flex justify-between items-start gap-2">
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[10px] bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded-md font-bold">
                      {asset.category || "תחזוקה"}
                    </span>
                    {serviceInfo.daysLeft !== null && (
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded-full font-bold flex items-center gap-1 ${
                          serviceInfo.status === "overdue"
                            ? "bg-rose-100 text-rose-700"
                            : serviceInfo.status === "soon"
                              ? "bg-amber-100 text-amber-800"
                              : "bg-emerald-100 text-emerald-700"
                        }`}
                      >
                        {serviceInfo.status === "overdue" ? (
                          <AlertTriangle size={10} />
                        ) : (
                          <Clock size={10} />
                        )}
                        טיפול הבא: {serviceInfo.label}
                      </span>
                    )}
                  </div>
                  <h3 className="font-bold text-slate-800 text-base">
                    {asset.name}
                  </h3>
                </div>

                {canManage && (
                  <div className="flex items-center gap-1 text-slate-400 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditAssetModal(asset)}
                      className="p-1 hover:text-indigo-600"
                      title="ערוך נכס"
                    >
                      <Edit2 size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteAsset(asset.id)}
                      className="p-1 hover:text-rose-600"
                      title="מחק נכס"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                )}
              </div>

              {asset.notes && (
                <p className="text-sm text-slate-600 whitespace-pre-line">
                  {asset.notes}
                </p>
              )}

              <div className="text-[11px] text-slate-400 pt-2 border-t border-slate-100 flex justify-between items-center flex-wrap gap-2">
                <div>
                  <span>
                    אחרון:{" "}
                    {asset.last_service_date
                      ? formatHebrewDate(asset.last_service_date)
                      : "לא צוין"}
                  </span>
                  {serviceInfo.nextDateIso && (
                    <span className="mr-2 font-medium text-slate-600">
                      • הבא: {formatHebrewDate(serviceInfo.nextDateIso)}
                    </span>
                  )}
                </div>

                {onMarkServicedToday && (
                  <button
                    type="button"
                    onClick={() => onMarkServicedToday(asset)}
                    className="bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 px-2.5 py-1 rounded-xl text-[11px] font-bold flex items-center gap-1 transition shadow-xs"
                  >
                    <CheckCircle size={12} /> בוצע היום
                  </button>
                )}
              </div>
            </div>
          );
        })
      )}
    </div>
  );
}
