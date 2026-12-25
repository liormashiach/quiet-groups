import React, { useState } from "react";
import { Phone, Plus, Pencil, Trash2, Copy, Check } from "lucide-react";
import { useLanguage } from "../i18n/LanguageContext";
import { displayStored } from "../utils/storedText";

export default function ContactsView({
  contacts = [],
  canManage,
  openCreateItemModal,
  openEditItemModal,
  handleDeleteItem,
}) {
  const { t, isRTL } = useLanguage();
  const [copiedId, setCopiedId] = useState(null);

  function handleCopyPhone(contact) {
    if (!contact?.phone) return;
    navigator.clipboard?.writeText(contact.phone);
    setCopiedId(contact.id);
    setTimeout(() => setCopiedId(null), 1800);
  }

  return (
    <div className="space-y-3" dir={isRTL ? "rtl" : "ltr"}>
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => openCreateItemModal()}
          className="bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 shadow-xs transition"
        >
          <Plus size={14} /> {t("contacts.addNew")}
        </button>
      </div>

      {contacts.length === 0 ? (
        <div className="bg-white p-6 rounded-2xl border border-slate-200 text-center space-y-2">
          <Phone size={24} className="mx-auto text-slate-300" />
          <p className="text-xs font-bold text-slate-600">
            {t("contacts.emptyDefault")}
          </p>
          <p className="text-[11px] text-slate-400">
            {t("contacts.emptyHint")}
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {contacts.map((contact) => {
            const allowManage =
              typeof canManage === "function"
                ? canManage(contact.creator || "")
                : false;

            return (
              <div
                key={contact.id}
                className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-xs flex items-start justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-sm text-slate-800">
                      {contact.name}
                    </span>
                    {contact.role && (
                      <span className="text-[10px] bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded-full font-bold">
                        {displayStored(contact.role, t)}
                      </span>
                    )}
                  </div>

                  {contact.phone && (
                    <div className="flex items-center gap-2 text-xs">
                      <a
                        href={`tel:${contact.phone}`}
                        dir="ltr"
                        className="font-mono font-bold text-indigo-600 hover:underline"
                      >
                        {contact.phone}
                      </a>
                      <button
                        type="button"
                        onClick={() => handleCopyPhone(contact)}
                        className="text-[10px] text-slate-500 hover:text-indigo-600 inline-flex items-center gap-1 bg-slate-100 px-1.5 py-0.5 rounded-md"
                      >
                        {copiedId === contact.id ? (
                          <>
                            <Check size={11} className="text-emerald-600" />{" "}
                            {t("common.copied")}
                          </>
                        ) : (
                          <>
                            <Copy size={11} /> {t("common.copy")}
                          </>
                        )}
                      </button>
                    </div>
                  )}

                  {contact.note && (
                    <p className="text-[11px] text-slate-500 leading-relaxed">
                      {contact.note}
                    </p>
                  )}
                </div>

                {allowManage && (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditItemModal(contact)}
                      className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition"
                      title={t("contacts.editTitle")}
                    >
                      <Pencil size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteItem("contacts", contact.id)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition"
                      title={t("contacts.deleteTitle")}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
