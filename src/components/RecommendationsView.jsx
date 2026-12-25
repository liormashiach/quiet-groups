import React, { useState } from "react";
import {
  Sparkles,
  Plus,
  Edit2,
  Trash2,
  Search,
  Clock,
  Star,
  MapPin,
  ExternalLink,
} from "lucide-react";
import { useLanguage } from "../i18n/LanguageContext";
import { displayStored } from "../utils/storedText";

export default function RecommendationsView({
  recommendations = [],
  currentUser,
  canManage,
  showExpired,
  formatHebrewDate,
  openCreateItemModal,
  openEditItemModal,
  handleDeleteItem,
}) {
  const { t, isRTL, locale } = useLanguage();
  const [searchQuery, setSearchQuery] = useState("");

  function isItemExpired(item) {
    if (!item?.expires_at) return false;
    return new Date(item.expires_at) < new Date();
  }

  // חילוץ קישור ראשון מתוך שדות ההמלצה
  function extractLink(rec) {
    const combined = `${rec.location_or_phone || ""} ${rec.description || ""} ${rec.title || ""}`;
    const match = combined.match(/(https?:\/\/[^\s]+)/);
    return match ? match[0] : null;
  }

  // זיהוי וחילוץ מזהה סרטון מתוך קישור של YouTube
  function getYouTubeEmbedUrl(url) {
    if (!url) return null;
    const regExp =
      /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|&v=)([^#&?]*).*/;
    const match = url.match(regExp);
    return match && match[2].length === 11
      ? `https://www.youtube.com/embed/${match[2]}`
      : null;
  }

  const visibleItems = showExpired
    ? recommendations
    : recommendations.filter((item) => !isItemExpired(item));

  const filteredItems = searchQuery.trim()
    ? visibleItems.filter((item) => {
        const q = searchQuery.toLowerCase();
        return (
          (item.title || "").toLowerCase().includes(q) ||
          (item.description || "").toLowerCase().includes(q) ||
          (item.category || "").toLowerCase().includes(q) ||
          (item.location_or_phone || "").toLowerCase().includes(q) ||
          (item.author || "").toLowerCase().includes(q)
        );
      })
    : visibleItems;

  return (
    <div className="space-y-3" dir={isRTL ? "rtl" : "ltr"}>
      {/* שורת חיפוש וכפתור הוספה ייעודי */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search
            size={14}
            className={`absolute top-1/2 -translate-y-1/2 text-slate-400 ${
              isRTL ? "right-3" : "left-3"
            }`}
          />
          <input
            type="text"
            placeholder={t("recommendations.searchPlaceholder")}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className={`w-full bg-white border border-slate-200 rounded-xl py-1.5 text-xs focus:outline-none focus:border-indigo-400 ${
              isRTL ? "pr-8 pl-3" : "pl-8 pr-3"
            }`}
          />
        </div>

        <button
          type="button"
          onClick={() => openCreateItemModal()}
          className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs px-3 py-1.5 rounded-xl flex items-center gap-1 font-bold shadow-sm transition shrink-0"
        >
          <Plus size={15} /> {t("recommendations.addNew")}
        </button>
      </div>

      {/* רשימת המלצות */}
      {filteredItems.length === 0 ? (
        <div className="text-center py-8 bg-white rounded-2xl border border-dashed border-slate-300 space-y-2">
          <Sparkles size={26} className="mx-auto text-slate-400" />
          <p className="text-xs text-slate-500">
            {searchQuery
              ? t("recommendations.emptySearch")
              : t("recommendations.emptyDefault")}
          </p>
          {!searchQuery && (
            <button
              type="button"
              onClick={() => openCreateItemModal()}
              className="text-xs text-indigo-600 font-bold hover:underline"
            >
              {t("recommendations.addFirst")}
            </button>
          )}
        </div>
      ) : (
        filteredItems.map((rec) => {
          const linkUrl = extractLink(rec);
          const ytEmbed = getYouTubeEmbedUrl(linkUrl);
          // Links get their own button below, so only show plain text here
          const contactInfo = (rec.location_or_phone || "")
            .replace(/https?:\/\/\S+/g, "")
            .trim();

          return (
            <div
              key={rec.id}
              className="bg-white p-4 rounded-2xl shadow-sm border border-slate-200 space-y-2.5 transition"
            >
              <div className="flex justify-between items-start gap-2">
                <div className="flex items-center gap-1.5 flex-wrap">
                  {rec.category && (
                    <span className="text-[10px] bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded-md font-bold flex items-center gap-1">
                      <Star size={10} /> {displayStored(rec.category, t)}
                    </span>
                  )}
                  {contactInfo && (
                    <span className="text-[10px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded-md font-medium flex items-center gap-1">
                      <MapPin size={10} /> {contactInfo}
                    </span>
                  )}
                  {rec.expires_at && (
                    <span className="text-[10px] bg-slate-100 text-slate-500 px-2 py-0.5 rounded-full flex items-center gap-1">
                      <Clock size={10} />{" "}
                      {t("recommendations.untilDate", {
                        date: formatHebrewDate(rec.expires_at.split("T")[0]),
                      })}
                    </span>
                  )}
                </div>

                {canManage(rec.author, rec.owner_id) && (
                  <div className="flex items-center gap-1 text-slate-400 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditItemModal(rec)}
                      className="p-1 hover:text-indigo-600"
                      title={t("recommendations.editTitle")}
                    >
                      <Edit2 size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleDeleteItem("recommendations", rec.id)
                      }
                      className="p-1 hover:text-rose-600"
                      title={t("recommendations.deleteTitle")}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                )}
              </div>

              <div>
                <h3 dir="auto" className="font-bold text-slate-800 text-base">
                  {rec.title}
                </h3>
                {rec.description && (
                  <p
                    dir="auto"
                    className="text-sm text-slate-600 mt-0.5 whitespace-pre-line leading-relaxed"
                  >
                    {rec.description}
                  </p>
                )}
              </div>

              {/* תצוגה מקדימה ל-YouTube אם קיים לינק תואם */}
              {ytEmbed ? (
                <div className="relative w-full pt-[56.25%] rounded-xl overflow-hidden bg-slate-900 shadow-inner mt-2">
                  <iframe
                    src={ytEmbed}
                    title={rec.title}
                    className="absolute top-0 left-0 w-full h-full border-0"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  ></iframe>
                </div>
              ) : (
                linkUrl && (
                  <div className="pt-1">
                    <a
                      href={linkUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 px-3 py-1.5 rounded-xl text-xs font-bold transition shadow-xs"
                    >
                      <ExternalLink size={13} /> {t("recommendations.openLink")}
                    </a>
                  </div>
                )
              )}

              <div className="text-[11px] text-slate-400 pt-1 border-t border-slate-100 flex justify-between items-center">
                <span>
                  {t("recommendations.recommendedBy", { author: rec.author })}
                </span>
                {rec.created_at && (
                  <span>
                    {new Date(rec.created_at).toLocaleDateString(locale)}
                  </span>
                )}
              </div>
            </div>
          );
        })
      )}
    </div>
  );
}
