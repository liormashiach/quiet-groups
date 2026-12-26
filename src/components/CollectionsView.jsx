import React, { useState } from "react";
import { supabase } from "../supabaseClient";
import {
  Wallet,
  Edit2,
  Trash2,
  ExternalLink,
  Check,
  Bell,
  Users,
  CheckCircle2,
  AlertCircle,
  Plus,
  Share2,
  MessageCircle,
  Upload,
  X,
  ShieldCheck,
  Clock,
  FileImage,
} from "lucide-react";
import { shareToWhatsApp } from "../utils/whatsappShare";
import { useLanguage } from "../i18n/LanguageContext";
import { findPaidEntry, owes } from "../utils/units";
import { toLocalIso } from "../utils/date";
import { DEFAULT_ROLE_BADGE, getMemberLabel } from "../utils/memberLabel";

// The realtime copy and the local copy of a proof can each be the newer one
function pickNewerProof(a, b) {
  if (!a || !b) return a || b || null;
  return (b.updated_at || "") > (a.updated_at || "") ? b : a;
}

export default function CollectionsView({
  collections = [],
  activeGroup,
  currentUser,
  myUserId,
  userUnitKey = "",
  units = null,
  userRoleBadge = "",
  groupMembersList = [],
  canManage,
  isAdmin = false,
  groupCode = "",
  formatHebrewDate,
  onCreateCollection,
  onEditCollection,
  onDeleteCollection,
  onToggleUnitPaid,
  onProofSent,
  onSendUnitReminder,
  amountOf,
}) {
  const { t, isRTL } = useLanguage();

  const paymentMethods = [
    { id: "bit", label: t("collections.methodBit") },
    { id: "paybox", label: t("collections.methodPaybox") },
    { id: "bank_transfer", label: t("collections.methodBankTransfer") },
    { id: "check", label: t("collections.methodCheck") },
    { id: "cash", label: t("collections.methodCash") },
  ];

  const [selectedUnitByCol, setSelectedUnitByCol] = useState({});
  const [remindedColIds, setRemindedColIds] = useState({});
  const [localProofsByCol, setLocalProofsByCol] = useState({});
  const [periodFilter, setPeriodFilter] = useState("current"); // "current" | "future" | "all"

  // מודל הוכחת תשלום מהירה להורה
  const [proofModalData, setProofModalData] = useState(null); // { col, unitName }
  const [paymentMethod, setPaymentMethod] = useState("bit");
  const [paymentNote, setPaymentNote] = useState("");
  const [proofFile, setProofFile] = useState(null);
  const [uploadingProof, setUploadingProof] = useState(false);

  const canCreate =
    isAdmin ||
    (typeof canManage === "function" && canManage(currentUser, myUserId));

  const unitLabelNoun =
    activeGroup?.type === "building"
      ? t("collections.unitApartment")
      : activeGroup?.type === "kindergarten"
        ? t("collections.unitChild")
        : t("collections.unitDefault");

  function getGroupUnits() {
    // The managed list also counts children whose parents haven't joined yet
    if (units) return units;

    const unitsMap = new Map();

    const billableMembers = groupMembersList.filter((m) => m.role !== "admin");

    billableMembers.forEach((m) => {
      const displayName =
        m.profiles?.display_name || t("collections.fallbackMember");
      // The default badge is shared by everyone, so it can't identify a unit
      const badge = (m.profiles?.role_badge || "").trim();
      const unitKey = (
        m.unit_key ||
        (badge !== DEFAULT_ROLE_BADGE && badge) ||
        displayName
      ).trim();
      if (!unitsMap.has(unitKey)) {
        unitsMap.set(unitKey, {
          unitName: unitKey,
          members: [],
        });
      }
      unitsMap.get(unitKey).members.push({
        userId: m.user_id,
        label: getMemberLabel(m) || displayName,
      });
    });

    if (unitsMap.size === 0 && !isAdmin && currentUser) {
      const fallbackUnit = userRoleBadge.trim() || currentUser;
      unitsMap.set(fallbackUnit, {
        unitName: fallbackUnit,
        members: [{ userId: myUserId, label: currentUser }],
      });
    }

    return Array.from(unitsMap.values());
  }

  const allUnits = getGroupUnits();
  const isBuilding = Boolean(units) && activeGroup?.type === "building";

  const myDefaultUnit =
    (!units && userUnitKey.trim()) ||
    allUnits.find((u) => u.members.some((m) => m.userId === myUserId))
      ?.unitName ||
    allUnits[0]?.unitName ||
    currentUser;

  function extractPayerName(entry) {
    if (!entry) return "";
    if (entry.includes("|")) {
      return entry.split("|")[1];
    }
    return entry;
  }

  function getUnitProof(col, unitName) {
    return pickNewerProof(
      col.payment_proofs?.[unitName],
      localProofsByCol[col.id]?.[unitName],
    );
  }

  function sendPersonalWhatsAppReminder(col, unitName) {
    const duePart = col.due_date
      ? t("collections.whatsappDuePart", {
          date: formatHebrewDate
            ? formatHebrewDate(col.due_date)
            : col.due_date,
        })
      : "";
    const linkPart = col.payment_link
      ? t("collections.whatsappLinkPart", { link: col.payment_link })
      : "";
    const groupPart = activeGroup?.name ? ` (${activeGroup.name})` : "";

    const msg = t("collections.whatsappReminderMsg", {
      title: col.title,
      group: groupPart,
      unit: unitName,
      amount: amountOf(col, unitName).amount,
      due: duePart,
      link: linkPart,
    });
    window.open(
      `https://wa.me/?text=${encodeURIComponent(msg)}`,
      "_blank",
      "noopener,noreferrer",
    );
  }

  function openPaymentProofModal(col, unitName) {
    const existingProof = getUnitProof(col, unitName);
    setProofModalData({ col, unitName });
    setPaymentMethod(existingProof?.method || "bit");
    setPaymentNote(existingProof?.note || "");
    setProofFile(null);
  }

  async function persistCollectionProofs(col, unitName, proofPayload) {
    const savedProof = {
      ...proofPayload,
      updated_at: new Date().toISOString(),
    };
    const localProofs = {
      ...(localProofsByCol[col.id] || {}),
      [unitName]: savedProof,
    };

    // Start from the server copy; only overlay local entries that are newer
    const baseProofs = { ...(col.payment_proofs || {}) };
    Object.entries(localProofs).forEach(([unit, proof]) => {
      baseProofs[unit] = pickNewerProof(baseProofs[unit], proof);
    });

    setLocalProofsByCol((prev) => ({
      ...prev,
      [col.id]: { ...(prev[col.id] || {}), [unitName]: savedProof },
    }));

    const { error } = await supabase
      .from("collections")
      .update({ payment_proofs: baseProofs })
      .eq("id", col.id);

    if (error) {
      console.warn(
        "לא ניתן לעדכן payment_proofs ב-DB (וודא שהעמודה קיימת):",
        error.message,
      );
    }
    return baseProofs;
  }

  async function handleSubmitPaymentProof(e) {
    e.preventDefault();
    if (!proofModalData) return;

    const { col, unitName } = proofModalData;
    setUploadingProof(true);

    try {
      let proofPath = getUnitProof(col, unitName)?.proof_path || null;

      if (proofFile && activeGroup?.id) {
        // Storage keys must be plain ASCII, so the (Hebrew) unit name stays out
        // of the path; the proof record already says which unit it belongs to.
        const safeExt =
          proofFile.name.match(/\.([a-z0-9]+)$/i)?.[1].toLowerCase() || "jpg";
        const uniqueId = Math.random().toString(36).slice(2, 10);
        const filePath = `${activeGroup.id}/${col.id}/${Date.now()}_${uniqueId}.${safeExt}`;

        const { error: uploadErr } = await supabase.storage
          .from("payment-proofs")
          .upload(filePath, proofFile);

        if (!uploadErr) {
          proofPath = filePath;
        } else {
          console.warn("העלאת אסמכתא ל-Storage לא הושלמה:", uploadErr.message);
          alert(t("collections.proofUploadFailed"));
        }
      }

      const proofEntry = {
        method: paymentMethod,
        note: paymentNote.trim(),
        proof_path: proofPath,
        status: "pending_approval",
        submitted_by: currentUser,
      };

      await persistCollectionProofs(col, unitName, proofEntry);
      setProofModalData(null);
      onProofSent?.(col, unitName);
    } finally {
      setUploadingProof(false);
    }
  }

  // The screenshots are private, so each view gets its own short-lived link
  async function handleViewProof(proofPath) {
    // Opened before the request: phones block windows opened after a wait
    const proofWindow = window.open("", "_blank");
    const { data, error } = await supabase.storage
      .from("payment-proofs")
      .createSignedUrl(proofPath, 60);
    if (error || !data?.signedUrl) {
      proofWindow?.close();
      alert(t("collections.proofViewFailed"));
    } else if (proofWindow) {
      proofWindow.opener = null;
      proofWindow.location.href = data.signedUrl;
    } else {
      window.location.assign(data.signedUrl);
    }
  }

  // Whoever pays only reports it; approving is for managers and the creator
  const canApprove = (col) => canManage(col.creator, col.owner_id);

  async function handleApproveProof(col, unitName) {
    if (!canApprove(col)) return;
    const existingProof = getUnitProof(col, unitName) || {};
    await persistCollectionProofs(col, unitName, {
      ...existingProof,
      status: "approved",
      approved_by: currentUser,
      approved_at: new Date().toISOString(),
    });

    if (typeof onToggleUnitPaid === "function") {
      const paidList = col.paid_users || [];
      const alreadyPaid = Boolean(findPaidEntry(paidList, unitName));
      if (!alreadyPaid) {
        await onToggleUnitPaid(col, unitName);
      }
    }
  }

  async function handleTogglePaidWithApprovalSync(col, unitName) {
    if (!canApprove(col)) {
      openPaymentProofModal(col, unitName);
      return;
    }

    const paidList = col.paid_users || [];
    const alreadyPaid = Boolean(findPaidEntry(paidList, unitName));
    const proof = getUnitProof(col, unitName);

    if (alreadyPaid) {
      if (proof) {
        await persistCollectionProofs(col, unitName, {
          ...proof,
          status: "pending_approval",
        });
      }
      await onToggleUnitPaid?.(col, unitName);
      return;
    }

    if (proof?.status === "pending_approval") {
      await handleApproveProof(col, unitName);
      return;
    }

    openPaymentProofModal(col, unitName);
  }

  const currentMonthPrefix = toLocalIso().slice(0, 7); // YYYY-MM

  const visibleCollections = collections.filter((col) => {
    if (periodFilter === "all") return true;
    if (!col.due_date) return periodFilter === "current";

    const colMonth = col.due_date.slice(0, 7);
    const paidList = col.paid_users || [];
    const paidCount = allUnits.filter((u) =>
      findPaidEntry(paidList, u.unitName),
    ).length;
    const hasUnpaid = paidCount < allUnits.length - (col.exempt_count || 0);

    if (periodFilter === "current") {
      return (
        colMonth === currentMonthPrefix ||
        (colMonth < currentMonthPrefix && hasUnpaid)
      );
    }
    if (periodFilter === "future") {
      return colMonth > currentMonthPrefix;
    }
    return true;
  });

  if (collections.length === 0) {
    return (
      <div
        className="text-center py-8 px-4 bg-white rounded-2xl border border-dashed border-slate-300 space-y-3"
        dir={isRTL ? "rtl" : "ltr"}
      >
        <Wallet size={28} className="mx-auto text-slate-400" />
        <p className="text-xs text-slate-500">{t("collections.emptyActive")}</p>
        {canCreate && onCreateCollection && (
          <button
            type="button"
            onClick={onCreateCollection}
            className="inline-flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold px-4 py-2.5 rounded-xl shadow-sm transition"
          >
            <Plus size={15} />
            {t("collections.openNew")}
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4" dir={isRTL ? "rtl" : "ltr"}>
      {canCreate && onCreateCollection && (
        <div className={`flex ${isRTL ? "justify-end" : "justify-start"}`}>
          <button
            type="button"
            onClick={onCreateCollection}
            className="inline-flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold px-3.5 py-2 rounded-xl shadow-sm transition"
          >
            <Plus size={15} />
            {t("collections.newShort")}
          </button>
        </div>
      )}

      {/* סרגל סינון תקופה */}
      <div className="flex gap-1.5 bg-white p-1.5 rounded-2xl border border-slate-200 shadow-xs text-[11px] font-bold">
        {[
          { id: "current", label: t("collections.periodCurrent") },
          { id: "future", label: t("collections.periodFuture") },
          {
            id: "all",
            label: t("collections.periodAll", { count: collections.length }),
          },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setPeriodFilter(tab.id)}
            className={`flex-1 py-1.5 rounded-xl transition ${
              periodFilter === tab.id
                ? "bg-indigo-600 text-white shadow-xs"
                : "text-slate-600 hover:bg-slate-50"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {visibleCollections.length === 0 ? (
        <div className="text-center py-8 px-4 bg-white rounded-2xl border border-dashed border-slate-300 space-y-2">
          <p className="text-xs text-slate-500">
            {t("collections.emptyPeriod")}
          </p>
          <button
            type="button"
            onClick={() => setPeriodFilter("all")}
            className="text-xs text-indigo-600 font-bold hover:underline"
          >
            {t("collections.showAllPeriod", { count: collections.length })}
          </button>
        </div>
      ) : (
        visibleCollections.map((col) => {
          const paidList = col.paid_users || [];
          const amountPerUnit = Number(col.amount) || 0;
          // The database gives others only their own unit's amount
          const seesAllAmounts =
            !units || isAdmin || (myUserId && col.owner_id === myUserId);

          const unitsWithStatus = allUnits.map((u) => {
            const paidEntry = findPaidEntry(paidList, u.unitName);
            const proof = getUnitProof(col, u.unitName);
            const { amount, paid, isDifferent, isExempt } = amountOf(
              col,
              u.unitName,
            );
            return {
              ...u,
              // Nobody in the group to remind, so the manager has to call
              hasNoPayer:
                isBuilding && !u.members.some((m) => owes(col.payer, m.role)),
              amount: paidEntry ? paid : amount,
              isDifferent,
              isExempt: isExempt && !paidEntry,
              isPaid: Boolean(paidEntry),
              paidBy: extractPayerName(paidEntry),
              proof,
              isPendingApproval:
                !Boolean(paidEntry) &&
                !isExempt &&
                proof?.status === "pending_approval",
            };
          });

          const paidUnits = unitsWithStatus.filter((u) => u.isPaid);
          const pendingApprovalUnits = unitsWithStatus.filter(
            (u) => u.isPendingApproval,
          );
          const unpaidUnits = unitsWithStatus.filter(
            (u) => !u.isPaid && !u.isExempt,
          );
          const exemptUnits = unitsWithStatus.filter((u) => u.isExempt);
          const differentCount = unitsWithStatus.filter(
            (u) => u.isDifferent,
          ).length;

          const ownAmount = (u) =>
            u.amount === amountPerUnit ? "" : ` · ${u.amount} ₪`;

          const totalUnitsCount = Math.max(
            allUnits.length - (col.exempt_count || 0),
            1,
          );
          const progressPct = Math.min(
            100,
            Math.round((paidUnits.length / totalUnitsCount) * 100),
          );
          const sumOf = (list) => list.reduce((sum, u) => sum + u.amount, 0);
          const totalCollected = sumOf(paidUnits);
          const totalExpected = totalCollected + sumOf(unpaidUnits);
          // With different amounts, others can't know the right total
          const showTotals = seesAllAmounts || !col.amounts_changed_at;

          const myOwnUnits = allUnits.filter((u) =>
            u.members.some(
              (m) =>
                m.userId === myUserId &&
                (col.payer !== "owner" || owes("owner", m.role)),
            ),
          );
          const unitChoices =
            !seesAllAmounts && myOwnUnits.length > 0 ? myOwnUnits : allUnits;
          const chosenUnit =
            selectedUnitByCol[col.id] ||
            (unitChoices.some((u) => u.unitName === myDefaultUnit)
              ? myDefaultUnit
              : unitChoices[0]?.unitName) ||
            myDefaultUnit;
          const chosen = unitsWithStatus.find((u) => u.unitName === chosenUnit);
          const isChosenExempt = Boolean(chosen?.isExempt);
          const chosenUnitRecord = findPaidEntry(paidList, chosenUnit);
          const isChosenUnitPaid = Boolean(chosenUnitRecord);
          const chosenUnitPayer = extractPayerName(chosenUnitRecord);
          const chosenUnitProof = getUnitProof(col, chosenUnit);
          const isChosenPending =
            !isChosenUnitPaid &&
            !isChosenExempt &&
            chosenUnitProof?.status === "pending_approval";
          const justReminded = Boolean(remindedColIds[col.id]);

          const hasInstallmentInfo =
            col.installment_number && col.total_installments;

          const dueSuffix = col.due_date
            ? t("collections.shareDueSuffix", {
                date: formatHebrewDate(col.due_date),
              })
            : "";

          return (
            <div
              key={col.id}
              className="bg-white p-4 rounded-2xl shadow-sm border border-slate-200 space-y-3.5"
            >
              <div className="flex justify-between items-start gap-2">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs bg-emerald-50 text-emerald-700 font-bold px-2.5 py-0.5 rounded-lg">
                      {!seesAllAmounts && chosen?.isDifferent
                        ? isChosenExempt
                          ? t("amounts.exempt")
                          : t("amounts.yours", { amount: chosen.amount })
                        : t("collections.amountPerUnit", {
                            amount: amountPerUnit,
                            unit: unitLabelNoun,
                          })}
                    </span>
                    {col.payer === "owner" && (
                      <span className="text-[11px] bg-amber-100 text-amber-900 font-bold px-2 py-0.5 rounded-lg">
                        {t("roles.ownersOnly")}
                      </span>
                    )}
                    {seesAllAmounts && differentCount > 0 && (
                      <span className="text-[11px] bg-slate-100 text-slate-600 font-bold px-2 py-0.5 rounded-lg">
                        {t("amounts.differentBadge", {
                          count: differentCount,
                        })}
                      </span>
                    )}
                    {hasInstallmentInfo && (
                      <span className="text-[11px] bg-indigo-50 text-indigo-700 border border-indigo-200 font-bold px-2 py-0.5 rounded-lg">
                        {t("collections.installmentBadge", {
                          current: col.installment_number,
                          total: col.total_installments,
                        })}
                      </span>
                    )}
                    {col.due_date && (
                      <span className="text-[11px] text-slate-500">
                        {t("collections.duePrefix", {
                          date: formatHebrewDate(col.due_date),
                        })}
                      </span>
                    )}
                  </div>
                  <h3 className="font-bold text-slate-800 text-base mt-1">
                    {col.title}
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    {t("collections.createdBy", { creator: col.creator })}
                  </p>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      shareToWhatsApp({
                        t,
                        type: "collection",
                        title: col.title,
                        details: `${
                          col.payer === "owner"
                            ? `${t("roles.ownersOnly")} | `
                            : ""
                        }${
                          seesAllAmounts && differentCount > 0
                            ? t("amounts.shareOwn")
                            : t("collections.shareDetails", {
                                amount: col.amount,
                              })
                        }${dueSuffix}`,
                        groupCode,
                        tab: "collections",
                        itemId: col.id,
                      })
                    }
                    className="p-1 text-emerald-600 hover:bg-emerald-50 rounded-lg transition"
                    title={t("collections.shareTitle")}
                  >
                    <Share2 size={14} />
                  </button>

                  {canApprove(col) && (
                    <>
                      <button
                        type="button"
                        onClick={() => onEditCollection(col)}
                        className="p-1 text-slate-400 hover:text-indigo-600"
                        title={t("collections.editTitle")}
                      >
                        <Edit2 size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onDeleteCollection("collections", col.id)
                        }
                        className="p-1 text-slate-400 hover:text-rose-600"
                        title={t("collections.deleteTitle")}
                      >
                        <Trash2 size={14} />
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* מד התקדמות כספי */}
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-100 space-y-1.5">
                <div className="flex justify-between text-xs font-bold text-slate-700">
                  <span>
                    {t("collections.progressLabel", {
                      paid: paidUnits.length,
                      total: totalUnitsCount,
                      units:
                        activeGroup?.type === "building"
                          ? t("collections.unitsApartmentPlural")
                          : t("collections.unitsDefaultPlural"),
                      pct: progressPct,
                    })}
                  </span>
                  {showTotals && (
                    <span className="text-emerald-700">
                      {totalCollected.toLocaleString()} /{" "}
                      {totalExpected.toLocaleString()} ₪
                    </span>
                  )}
                </div>
                <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-emerald-500 transition-all duration-300"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>

              {/* בחירת יחידה + כפתור תשלום והוכחת תשלום */}
              <div className="space-y-2">
                {unitChoices.length > 1 && (
                  <div className="flex items-center justify-between gap-2 text-xs bg-indigo-50/50 px-3 py-2 rounded-xl border border-indigo-100">
                    <span className="font-bold text-slate-600">
                      {t("collections.payForUnit", { unit: unitLabelNoun })}
                    </span>
                    <select
                      value={chosenUnit}
                      onChange={(e) =>
                        setSelectedUnitByCol((prev) => ({
                          ...prev,
                          [col.id]: e.target.value,
                        }))
                      }
                      className="bg-white border border-slate-200 rounded-lg px-2 py-1 font-bold text-indigo-800 text-xs focus:outline-none"
                    >
                      {unitChoices.map((u) => (
                        <option key={u.unitName} value={u.unitName}>
                          {u.unitName}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {isChosenExempt && (
                  <div className="text-[11px] bg-slate-50 text-slate-700 border border-slate-200 px-3 py-2 rounded-xl font-medium">
                    {t("amounts.exemptBanner", { unit: chosenUnit })}
                  </div>
                )}

                {seesAllAmounts && chosen?.isDifferent && !isChosenExempt && (
                  <div className="text-[11px] bg-slate-50 text-slate-700 border border-slate-200 px-3 py-1.5 rounded-xl font-medium">
                    {t("amounts.unitAmount", {
                      unit: chosenUnit,
                      amount: chosen.amount,
                    })}
                  </div>
                )}

                {isChosenUnitPaid && (
                  <div className="text-[11px] bg-emerald-50 text-emerald-800 border border-emerald-200 px-3 py-1.5 rounded-xl font-medium flex items-center gap-1.5">
                    <CheckCircle2
                      size={14}
                      className="text-emerald-600 shrink-0"
                    />
                    <span>
                      {t("collections.paidConfirmed", { unit: chosenUnit })}
                      {chosenUnitPayer && chosenUnitPayer !== chosenUnit
                        ? t("collections.paidBySuffix", {
                            payer: chosenUnitPayer,
                          })
                        : ""}
                      {chosenUnitProof?.method
                        ? ` • ${
                            paymentMethods.find(
                              (m) => m.id === chosenUnitProof.method,
                            )?.label || chosenUnitProof.method
                          }`
                        : ""}
                      .
                    </span>
                  </div>
                )}

                {isChosenPending && (
                  <div className="text-[11px] bg-amber-50 text-amber-900 border border-amber-200 px-3 py-1.5 rounded-xl font-medium flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5">
                      <Clock size={14} className="text-amber-600 shrink-0" />
                      <span>
                        {t("collections.pendingBanner", { unit: chosenUnit })}
                      </span>
                    </span>
                    {canApprove(col) && (
                      <button
                        type="button"
                        onClick={() => handleApproveProof(col, chosenUnit)}
                        className="bg-emerald-600 hover:bg-emerald-700 text-white px-2 py-0.5 rounded-lg text-[10px] font-bold shrink-0"
                      >
                        {t("collections.approveNow")}
                      </button>
                    )}
                  </div>
                )}

                {!isChosenExempt && (
                  <div className="flex gap-2 pt-0.5 flex-wrap">
                    {col.payment_link && (
                      <a
                        href={col.payment_link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex-1 min-w-32 bg-indigo-600 hover:bg-indigo-700 text-white py-2.5 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm transition"
                      >
                        <ExternalLink size={14} /> {t("collections.payLink")}
                      </a>
                    )}

                    {(canApprove(col) || !isChosenUnitPaid) && (
                      <button
                        type="button"
                        onClick={() =>
                          handleTogglePaidWithApprovalSync(col, chosenUnit)
                        }
                        className={`flex-1 min-w-36 py-2.5 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 border transition ${
                          isChosenUnitPaid
                            ? "bg-emerald-600 text-white border-emerald-600"
                            : isChosenPending
                              ? "bg-amber-100 text-amber-900 border-amber-300"
                              : "bg-slate-50 hover:bg-emerald-50 text-slate-700 border-slate-300"
                        }`}
                      >
                        <Check size={14} />
                        {isChosenUnitPaid
                          ? t("collections.paidToggleUndo", {
                              unit: chosenUnit,
                            })
                          : isChosenPending
                            ? t(
                                canApprove(col)
                                  ? "collections.approveUnit"
                                  : "collections.editReport",
                                { unit: chosenUnit },
                              )
                            : t("collections.payAndProof", {
                                unit: chosenUnit,
                              })}
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* פאנל ניהול ומעקב למנהל */}
              {canApprove(col) && (
                <div className="pt-3 border-t border-slate-100 space-y-2.5">
                  <div className="flex justify-between items-center gap-2 flex-wrap">
                    <span className="text-xs font-bold text-slate-700 flex items-center gap-1">
                      <Users size={13} className="text-indigo-600" />{" "}
                      {t("collections.trackingTitle", { unit: unitLabelNoun })}
                    </span>

                    {unpaidUnits.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          onSendUnitReminder(col, unpaidUnits);
                          setRemindedColIds((prev) => ({
                            ...prev,
                            [col.id]: true,
                          }));
                          setTimeout(() => {
                            setRemindedColIds((prev) => ({
                              ...prev,
                              [col.id]: false,
                            }));
                          }, 3000);
                        }}
                        className="text-[11px] bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 px-2.5 py-1 rounded-lg font-bold flex items-center gap-1 transition"
                      >
                        <Bell size={11} />
                        {justReminded
                          ? t("collections.reminderSent")
                          : t("collections.reminderCount", {
                              count: unpaidUnits.length,
                            })}
                      </button>
                    )}
                  </div>

                  {/* דיווחים הממתינים לאישור מנהלת */}
                  {pendingApprovalUnits.length > 0 && (
                    <div className="bg-amber-50/70 p-2.5 rounded-xl border border-amber-200 space-y-2 text-[11px]">
                      <span className="font-bold text-amber-900 flex items-center gap-1">
                        <ShieldCheck size={13} />{" "}
                        {t("collections.pendingApprovalTitle", {
                          count: pendingApprovalUnits.length,
                        })}
                      </span>
                      <div className="space-y-1.5">
                        {pendingApprovalUnits.map((u) => (
                          <div
                            key={u.unitName}
                            className="bg-white p-2 rounded-lg border border-amber-200 flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="font-bold text-slate-800 truncate">
                                {u.unitName}
                                {ownAmount(u)}
                              </div>
                              <div className="text-[10px] text-slate-500 flex items-center gap-1.5 flex-wrap">
                                {u.proof?.method && (
                                  <span>
                                    {t("collections.methodPrefix", {
                                      method:
                                        paymentMethods.find(
                                          (m) => m.id === u.proof.method,
                                        )?.label || u.proof.method,
                                    })}
                                  </span>
                                )}
                                {u.proof?.note && <span>• {u.proof.note}</span>}
                                {u.proof?.proof_path && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleViewProof(u.proof.proof_path)
                                    }
                                    className="text-indigo-600 underline font-bold inline-flex items-center gap-0.5"
                                  >
                                    <FileImage size={11} />{" "}
                                    {t("collections.viewProof")}
                                  </button>
                                )}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                handleApproveProof(col, u.unitName)
                              }
                              className="bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1 rounded-lg text-[10px] font-bold shrink-0"
                            >
                              {t("collections.approvePayment")}
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-2 text-[11px]">
                    {paidUnits.length > 0 && (
                      <div className="bg-emerald-50/60 p-2.5 rounded-xl border border-emerald-100 space-y-1">
                        <span className="font-bold text-emerald-800 block">
                          {t("collections.paidListTitle", {
                            count: paidUnits.length,
                          })}
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {paidUnits.map((u) => (
                            <span
                              key={u.unitName}
                              className="bg-white text-emerald-800 border border-emerald-200 px-2 py-0.5 rounded-md font-medium"
                            >
                              {u.unitName}
                              {u.paidBy && u.paidBy !== u.unitName
                                ? ` (${u.paidBy.split(" ")[0]})`
                                : ""}
                              {ownAmount(u)}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {unpaidUnits.length > 0 ? (
                      <div className="bg-rose-50/50 p-2.5 rounded-xl border border-rose-100 space-y-1.5">
                        <span className="font-bold text-rose-800 flex items-center gap-1">
                          <AlertCircle size={12} />{" "}
                          {t("collections.unpaidListTitle", {
                            count: unpaidUnits.length,
                          })}
                        </span>
                        <div className="space-y-1.5">
                          {unpaidUnits.map((u) => (
                            <div
                              key={u.unitName}
                              className="bg-white border border-rose-200 px-2.5 py-1.5 rounded-lg flex items-center justify-between gap-2"
                            >
                              <span className="text-rose-800 font-bold truncate">
                                {u.unitName}
                                {ownAmount(u)}
                                {u.hasNoPayer && (
                                  <span className="block text-[10px] text-slate-500 font-medium">
                                    {t(
                                      col.payer === "owner"
                                        ? "roles.noOwner"
                                        : "roles.noResident",
                                    )}
                                  </span>
                                )}
                                {u.isPendingApproval ? (
                                  <span
                                    className={`text-[10px] text-amber-700 font-medium ${
                                      isRTL ? "mr-1.5" : "ml-1.5"
                                    }`}
                                  >
                                    {t("collections.pendingInline")}
                                  </span>
                                ) : null}
                              </span>

                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() =>
                                    sendPersonalWhatsAppReminder(
                                      col,
                                      u.unitName,
                                    )
                                  }
                                  className="bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded-md text-[10px] font-bold inline-flex items-center gap-1 transition"
                                  title={t(
                                    "collections.whatsappPersonalTitle",
                                    {
                                      unit: u.unitName,
                                    },
                                  )}
                                >
                                  <MessageCircle size={11} />{" "}
                                  {t("collections.whatsappPersonal")}
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div className="text-center py-2 bg-emerald-50 text-emerald-800 rounded-xl font-bold">
                        {t("collections.allPaidBanner", {
                          units:
                            activeGroup?.type === "building"
                              ? t("collections.unitsApartments")
                              : t("collections.unitsParticipants"),
                        })}
                      </div>
                    )}

                    {exemptUnits.length > 0 && (
                      <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-200 text-slate-700">
                        <span className="font-bold">
                          {t("amounts.exemptList", {
                            count: exemptUnits.length,
                          })}
                        </span>{" "}
                        {exemptUnits.map((u) => u.unitName).join(", ")}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })
      )}

      {/* מודל הוכחת תשלום מהירה */}
      {proofModalData && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitPaymentProof}
            className="bg-white rounded-2xl max-w-sm w-full p-5 space-y-3.5 shadow-xl border border-slate-100"
            dir={isRTL ? "rtl" : "ltr"}
          >
            <div className="flex justify-between items-center border-b pb-2.5">
              <div>
                <h3 className="font-bold text-sm text-slate-800">
                  {t("collections.modalTitle", {
                    unit: proofModalData.unitName,
                  })}
                </h3>
                <p className="text-[11px] text-slate-500">
                  {proofModalData.col.title} •{" "}
                  {amountOf(proofModalData.col, proofModalData.unitName).amount}{" "}
                  ₪
                </p>
              </div>
              <button
                type="button"
                onClick={() => setProofModalData(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 block">
                {t("collections.paymentMethodLabel")}
              </label>
              <div className="flex flex-wrap gap-1.5">
                {paymentMethods.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setPaymentMethod(m.id)}
                    className={`px-2.5 py-1.5 rounded-xl text-xs font-bold border transition ${
                      paymentMethod === m.id
                        ? "bg-indigo-600 text-white border-indigo-600"
                        : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700 block">
                {t("collections.noteLabel")}
              </label>
              <input
                type="text"
                placeholder={t("collections.notePlaceholder")}
                value={paymentNote}
                onChange={(e) => setPaymentNote(e.target.value)}
                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700 flex items-center gap-1">
                <Upload size={13} className="text-indigo-600" />{" "}
                {t("collections.proofLabel")}
              </label>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => setProofFile(e.target.files?.[0] || null)}
                className="w-full text-xs text-slate-600 file:mr-2 file:py-1.5 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-indigo-50 file:text-indigo-700 hover:file:bg-indigo-100"
              />
            </div>

            <div className="flex gap-2 pt-2 border-t">
              <button
                type="submit"
                disabled={uploadingProof}
                className="flex-1 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white py-2.5 rounded-xl text-xs font-bold shadow-sm transition"
              >
                {uploadingProof
                  ? t("collections.submittingProof")
                  : t("collections.submitProof")}
              </button>
              <button
                type="button"
                onClick={() => setProofModalData(null)}
                className="px-4 py-2.5 bg-slate-100 text-slate-600 rounded-xl text-xs font-bold"
              >
                {t("collections.cancel")}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
