import React from "react";
import {
  BarChart2,
  Plus,
  Edit2,
  Trash2,
  CheckCircle2,
  Clock,
  Archive,
  Share2,
  CalendarPlus,
} from "lucide-react";
import { shareToWhatsApp } from "../utils/whatsappShare";
import { useLanguage } from "../i18n/LanguageContext";
import { personName } from "../utils/people";

export default function PollsView({
  polls = [],
  pollVotes = [],
  myUserId,
  groupMembersList = [],
  canManage,
  showExpired,
  setShowExpired,
  formatHebrewDate,
  openCreateItemModal,
  openEditItemModal,
  handleDeleteItem,
  handleVotePoll,
  convertPollOptionToEvent,
  groupCode = "",
}) {
  const { t, isRTL } = useLanguage();

  function isItemExpired(item) {
    if (!item?.expires_at) return false;
    return new Date(item.expires_at) < new Date();
  }

  const visiblePolls = showExpired
    ? polls
    : polls.filter((p) => !isItemExpired(p));

  return (
    <div className="space-y-4" dir={isRTL ? "rtl" : "ltr"}>
      {/* כותרת ולשונית ארכיון לסקרים */}
      <div className="flex justify-between items-center bg-white p-3 rounded-2xl border border-slate-200">
        <button
          type="button"
          onClick={() => setShowExpired(!showExpired)}
          className={`text-xs px-3 py-1.5 rounded-xl flex items-center gap-1.5 border transition font-bold ${
            showExpired
              ? "bg-amber-100 text-amber-800 border-amber-300 shadow-sm"
              : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
          }`}
        >
          <Archive size={14} />{" "}
          {showExpired ? t("polls.showActive") : t("polls.archive")}
        </button>

        <button
          type="button"
          onClick={() => openCreateItemModal()}
          className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs px-3.5 py-1.5 rounded-xl flex items-center gap-1.5 font-bold shadow-sm transition"
        >
          <Plus size={15} /> {t("polls.newPoll")}
        </button>
      </div>

      {/* רשימת סקרים */}
      {visiblePolls.length === 0 ? (
        <div className="text-center py-10 bg-white rounded-2xl border border-dashed border-slate-300 space-y-2">
          <BarChart2 size={28} className="mx-auto text-slate-400" />
          <p className="text-xs text-slate-500">
            {showExpired ? t("polls.emptyArchive") : t("polls.emptyActive")}
          </p>
          {!showExpired && (
            <button
              type="button"
              onClick={() => openCreateItemModal()}
              className="text-xs text-indigo-600 font-bold hover:underline"
            >
              {t("polls.openFirst")}
            </button>
          )}
        </div>
      ) : (
        visiblePolls.map((poll) => {
          const options = poll.options || [];
          const votesForPoll = pollVotes.filter((v) => v.poll_id === poll.id);

          // נרמול כל האפשרויות למבנה אחיד
          const normalizedOptions = options.map((optionItem, idx) => {
            const isObj = typeof optionItem === "object" && optionItem !== null;
            const optId =
              isObj && optionItem.id !== undefined ? optionItem.id : idx;
            const optText = isObj
              ? optionItem.text || optionItem.title || String(optionItem)
              : optionItem;

            const votersList = votesForPoll.filter(
              (v) => v.option_key === String(optId),
            );

            return {
              raw: optionItem,
              optId,
              optIdx: idx,
              optText,
              votersList,
            };
          });

          const totalVotesCount = normalizedOptions.reduce(
            (sum, o) => sum + o.votersList.length,
            0,
          );

          return (
            <div
              key={poll.id}
              className="bg-white p-4 rounded-2xl shadow-sm border border-slate-200 space-y-3"
            >
              <div className="flex justify-between items-start gap-2">
                <div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[10px] bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded-md font-bold">
                      {t("polls.badge")}
                    </span>
                    {poll.expires_at && (
                      <span className="text-[10px] bg-slate-100 text-slate-500 px-2 py-0.5 rounded-full flex items-center gap-1">
                        <Clock size={10} />{" "}
                        {t("polls.untilDate", {
                          date: formatHebrewDate(poll.expires_at.split("T")[0]),
                        })}
                      </span>
                    )}
                  </div>
                  <h3 className="font-bold text-slate-800 text-base mt-1">
                    {poll.question}
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    {t("polls.createdByAndVotes", {
                      creator: poll.creator,
                      count: totalVotesCount,
                    })}
                  </p>
                </div>

                <div className="flex items-center gap-1 text-slate-400 shrink-0">
                  {/* כפתור שיתוף בוואטסאפ */}
                  <button
                    type="button"
                    onClick={() =>
                      shareToWhatsApp({
                        t,
                        type: "poll",
                        title: poll.question,
                        details: t("polls.shareDetails", {
                          count: options.length,
                        }),
                        groupCode,
                        tab: "polls",
                        itemId: poll.id,
                      })
                    }
                    className="p-1 text-emerald-600 hover:bg-emerald-50 rounded-lg transition"
                    title={t("polls.shareTitle")}
                  >
                    <Share2 size={14} />
                  </button>

                  {canManage(poll.creator, poll.owner_id) && (
                    <>
                      <button
                        type="button"
                        onClick={() => openEditItemModal(poll)}
                        className="p-1 hover:text-indigo-600"
                        title={t("polls.editTitle")}
                      >
                        <Edit2 size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteItem("polls", poll.id)}
                        className="p-1 hover:text-rose-600"
                        title={t("polls.deleteTitle")}
                      >
                        <Trash2 size={14} />
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* רשימת אפשרויות והצבעה לחיצה */}
              <div className="space-y-2 pt-1">
                {normalizedOptions.map((opt) => {
                  const votesCount = opt.votersList.length;
                  const percentage =
                    totalVotesCount > 0
                      ? Math.round((votesCount / totalVotesCount) * 100)
                      : 0;
                  const isUserVotedHere = opt.votersList.some(
                    (vote) => vote.user_id === myUserId,
                  );

                  return (
                    <button
                      key={opt.optId}
                      type="button"
                      onClick={() => {
                        if (typeof handleVotePoll === "function") {
                          handleVotePoll(poll, opt.optId);
                        }
                      }}
                      className={`w-full ${
                        isRTL ? "text-right" : "text-left"
                      } p-3 rounded-xl border transition relative overflow-hidden group cursor-pointer ${
                        isUserVotedHere
                          ? "border-indigo-500 bg-indigo-50/50 shadow-sm"
                          : "border-slate-200 bg-slate-50/60 hover:bg-slate-100"
                      }`}
                    >
                      {/* פס התקדמות ברקע */}
                      <div
                        className={`absolute ${
                          isRTL ? "right-0" : "left-0"
                        } top-0 bottom-0 bg-indigo-100/70 transition-all duration-300 pointer-events-none`}
                        style={{ width: `${percentage}%` }}
                      />

                      <div className="relative z-10 flex justify-between items-center gap-2">
                        <div className="flex items-center gap-2">
                          <div
                            className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                              isUserVotedHere
                                ? "bg-indigo-600 border-indigo-600 text-white"
                                : "border-slate-300 bg-white"
                            }`}
                          >
                            {isUserVotedHere && <CheckCircle2 size={12} />}
                          </div>
                          <span
                            className={`text-xs font-bold ${
                              isUserVotedHere
                                ? "text-indigo-900"
                                : "text-slate-800"
                            }`}
                          >
                            {opt.optText}
                          </span>
                        </div>

                        <div
                          className={`${
                            isRTL ? "text-left" : "text-right"
                          } shrink-0`}
                        >
                          <span className="text-xs font-bold text-slate-700">
                            {t("polls.votesPct", {
                              count: votesCount,
                              pct: percentage,
                            })}
                          </span>
                        </div>
                      </div>

                      {opt.votersList.length > 0 && (
                        <div
                          className={`relative z-10 text-[10px] text-slate-500 mt-1 ${
                            isRTL ? "pr-6" : "pl-6"
                          }`}
                        >
                          {t("polls.voters", {
                            names: opt.votersList
                              .map((v) =>
                                personName(
                                  v.user_id,
                                  v.label,
                                  groupMembersList,
                                ),
                              )
                              .join(", "),
                          })}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* מודול 6: המרת אפשרות מהסקר לאירוע ביומן */}
              {canManage(poll.creator, poll.owner_id) &&
                typeof convertPollOptionToEvent === "function" &&
                normalizedOptions.length > 0 && (
                  <div className="mt-3 pt-2.5 border-t border-slate-100 bg-indigo-50/50 p-2.5 rounded-xl space-y-1.5">
                    <span className="text-[11px] text-indigo-800 font-bold flex items-center gap-1">
                      <CalendarPlus size={13} /> {t("polls.convertLabel")}
                    </span>
                    <div className="flex gap-1.5 flex-wrap">
                      {normalizedOptions.map((opt) => (
                        <button
                          key={`conv-${opt.optId}`}
                          type="button"
                          onClick={() =>
                            convertPollOptionToEvent(poll, opt.optText)
                          }
                          className="bg-indigo-600 hover:bg-indigo-700 text-white text-[10px] font-bold px-2.5 py-1 rounded-lg shadow-xs transition flex items-center gap-1"
                        >
                          📅 {opt.optText}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
            </div>
          );
        })
      )}
    </div>
  );
}
