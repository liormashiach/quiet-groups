import React, { useState } from "react";
import {
  Repeat,
  Plus,
  Edit2,
  Trash2,
  Search,
  Clock,
  CheckCircle2,
  Tag,
  Share2,
  Layers,
  UserCheck,
} from "lucide-react";

export default function ExchangeView({
  exchangeItems = [],
  currentUser,
  canManage,
  showExpired,
  formatHebrewDate,
  openCreateItemModal,
  openEditItemModal,
  handleDeleteItem,
  toggleExchangeStatus,
  labels,
}) {
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all"); // all | available | taken
  const [myFocusOnly, setMyFocusOnly] = useState(false); // מצב פוקוס אישי

  function isItemExpired(item) {
    if (!item?.expires_at) return false;
    return new Date(item.expires_at) < new Date();
  }

  const visibleItems = showExpired
    ? exchangeItems
    : exchangeItems.filter((item) => !isItemExpired(item));

  const filteredItems = visibleItems.filter((item) => {
    const isTaken =
      item.status === "taken" ||
      item.status === "claimed" ||
      Boolean(item.claimed_by) ||
      Boolean(item.reserved_by);

    if (statusFilter === "available" && isTaken) return false;
    if (statusFilter === "taken" && !isTaken) return false;

    // סינון פוקוס אישי (הפריטים שלי בלבד)
    if (myFocusOnly) {
      const isOwner =
        item.owner_name &&
        currentUser &&
        item.owner_name.trim() === currentUser.trim();
      const isReservedByMe =
        item.reserved_by &&
        currentUser &&
        item.reserved_by.trim() === currentUser.trim();
      if (!isOwner && !isReservedByMe) return false;
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        (item.title || "").toLowerCase().includes(q) ||
        (item.description || "").toLowerCase().includes(q) ||
        (item.category || "").toLowerCase().includes(q) ||
        (item.owner_name || "").toLowerCase().includes(q)
      );
    }
    return true;
  });

  // קיבוץ הפריטים לפי קטגוריה / מחלקה
  const groupedItems = filteredItems.reduce((acc, item) => {
    const cat = item.category?.trim() || "כללי";
    if (!acc[cat]) {
      acc[cat] = [];
    }
    acc[cat].push(item);
    return acc;
  }, {});

  return (
    <div className="space-y-3" dir="rtl">
      {/* שורת חיפוש, מתג פוקוס וכפתורים */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search
            size={14}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <input
            type="text"
            placeholder="חיפוש בקח-תן / קניות..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-white border border-slate-200 rounded-xl pr-8 pl-3 py-1.5 text-xs focus:outline-none focus:border-indigo-400"
          />
        </div>

        {/* כפתור מתג פוקוס אישי ("הפריטים שלי") */}
        <button
          type="button"
          onClick={() => setMyFocusOnly(!myFocusOnly)}
          className={`text-xs px-3 py-1.5 rounded-xl flex items-center gap-1 font-bold border transition shrink-0 ${
            myFocusOnly
              ? "bg-indigo-600 text-white border-indigo-600 shadow-sm"
              : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
          }`}
          title="הצג רק פריטים שלי"
        >
          <UserCheck size={14} /> הפריטים שלי
        </button>

        {/* כפתור שיתוף כל הרשימה הפעילה בוואטסאפ */}
        <button
          type="button"
          onClick={() => {
            const activeItems = exchangeItems.filter((item) => {
              const currentStatus = (item.status || "").toLowerCase();
              const isTaken =
                currentStatus === "taken" ||
                currentStatus === "claimed" ||
                currentStatus === "reserved" ||
                currentStatus === "bought" ||
                Boolean(item.reserved_by) ||
                Boolean(item.claimed_by) ||
                item.is_taken === true;
              return !isTaken;
            });

            if (activeItems.length === 0) {
              alert("אין כרגע פריטים פעילים ברשימה לשיתוף! 🎉");
              return;
            }

            const listText = activeItems
              .map(
                (item, idx) =>
                  `${idx + 1}. ${item.title}${item.condition ? ` (${item.condition})` : ""}`,
              )
              .join("\n");

            const fullMessage = `🛒 *רשימת קניות פעילה*\n\n${listText}\n\n*צפה והתעדכן בקבוצות שקטות*`;
            window.open(
              `https://wa.me/?text=${encodeURIComponent(fullMessage)}`,
              "_blank",
            );
          }}
          className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs px-3 py-1.5 rounded-xl flex items-center gap-1 font-bold shadow-sm transition shrink-0"
          title="שתף את כל הפריטים שטרם נקנו בוואטסאפ"
        >
          <Share2 size={14} /> שיתוף רשימה
        </button>

        <button
          type="button"
          onClick={() => openCreateItemModal()}
          className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs px-3 py-1.5 rounded-xl flex items-center gap-1 font-bold shadow-sm transition shrink-0"
        >
          <Plus size={15} /> פריט חדש
        </button>
      </div>

      {/* סינון מהיר: הכל / זמין / נמסר */}
      <div className="flex gap-1.5 text-xs font-bold">
        {[
          { id: "all", label: `הכל (${visibleItems.length})` },
          { id: "available", label: "זמין למסירה / מכירה" },
          { id: "taken", label: "נמסר / טופל" },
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

      {/* רשימת פריטים מחולקת לפי מחלקות/קטגוריות */}
      {Object.keys(groupedItems).length === 0 ? (
        <div className="text-center py-8 bg-white rounded-2xl border border-dashed border-slate-300 space-y-2">
          <Repeat size={26} className="mx-auto text-slate-400" />
          <p className="text-xs text-slate-500">
            {searchQuery || myFocusOnly
              ? "לא נמצאו פריטים התואמים לסינון האישי."
              : "אין כרגע פריטים בלוח קח-תן / קניות."}
          </p>
          {!searchQuery && !myFocusOnly && (
            <button
              type="button"
              onClick={() => openCreateItemModal()}
              className="text-xs text-indigo-600 font-bold hover:underline"
            >
              + פרסם פריט ראשון
            </button>
          )}
        </div>
      ) : (
        Object.entries(groupedItems).map(([categoryName, itemsInCategory]) => (
          <div key={categoryName} className="space-y-2 pt-2">
            <div className="flex justify-between items-center px-1">
              <div className="flex items-center gap-1.5 text-slate-700 font-bold text-xs">
                <Layers size={13} className="text-indigo-600" />
                <span>{categoryName}</span>
                <span className="text-[10px] bg-slate-200 text-slate-600 px-1.5 py-0.2 rounded-full font-normal">
                  {itemsInCategory.length}
                </span>
              </div>

              <button
                type="button"
                onClick={() => {
                  const activeCategoryItems = itemsInCategory.filter((item) => {
                    const currentStatus = (item.status || "").toLowerCase();
                    const isTaken =
                      currentStatus === "taken" ||
                      currentStatus === "claimed" ||
                      currentStatus === "reserved" ||
                      currentStatus === "bought" ||
                      Boolean(item.reserved_by) ||
                      Boolean(item.claimed_by) ||
                      item.is_taken === true;
                    return !isTaken;
                  });

                  if (activeCategoryItems.length === 0) {
                    alert(
                      `אין כרגע פריטים פעילים במחלקה "${categoryName}" לשיתוף! 🎉`,
                    );
                    return;
                  }

                  const listText = activeCategoryItems
                    .map(
                      (item, idx) =>
                        `${idx + 1}. ${item.title}${item.condition ? ` (${item.condition})` : ""}`,
                    )
                    .join("\n");

                  const fullMessage = `🛒 *רשימת קניות - ${categoryName}*\n\n${listText}\n\n*צפה והתעדכן בקבוצות שקטות*`;
                  window.open(
                    `https://wa.me/?text=${encodeURIComponent(fullMessage)}`,
                    "_blank",
                  );
                }}
                className="text-[10px] bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded-lg font-bold flex items-center gap-1 transition"
                title={`שתף רק את מחלקת ${categoryName} בוואטסאפ`}
              >
                <Share2 size={11} /> שתף מחלקה
              </button>
            </div>

            <div className="space-y-2">
              {itemsInCategory.map((item) => {
                const currentStatus = (item.status || "").toLowerCase();
                const isTaken =
                  currentStatus === "taken" ||
                  currentStatus === "claimed" ||
                  currentStatus === "reserved" ||
                  Boolean(item.reserved_by) ||
                  Boolean(item.claimed_by);

                const allowEdit =
                  typeof canManage === "function"
                    ? canManage(item.owner_name)
                    : true;

                return (
                  <div
                    key={item.id}
                    className={`bg-white p-4 rounded-2xl shadow-sm border space-y-2.5 transition ${
                      isTaken
                        ? "border-slate-200 bg-slate-50/60"
                        : "border-slate-200"
                    }`}
                  >
                    <div className="flex justify-between items-start gap-2">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {item.condition && (
                          <span className="text-[10px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded-md font-medium">
                            {item.condition}
                          </span>
                        )}
                        {isTaken && (
                          <span className="text-[10px] bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full font-bold">
                            ✓{" "}
                            {item.reserved_by
                              ? `נקנה ע״י ${item.reserved_by}`
                              : item.claimed_by
                                ? `נמסר ל-${item.claimed_by}`
                                : "נקנה"}
                          </span>
                        )}
                        {item.expires_at && (
                          <span className="text-[10px] bg-slate-100 text-slate-500 px-2 py-0.5 rounded-full flex items-center gap-1">
                            <Clock size={10} /> עד{" "}
                            {formatHebrewDate(item.expires_at.split("T")[0])}
                          </span>
                        )}
                      </div>

                      {allowEdit && (
                        <div className="flex items-center gap-1 text-slate-400 shrink-0">
                          <button
                            type="button"
                            onClick={() => openEditItemModal(item)}
                            className="p-1 hover:text-indigo-600 transition"
                            title="ערוך פריט"
                          >
                            <Edit2 size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleDeleteItem("exchange_items", item.id)
                            }
                            className="p-1 hover:text-rose-600 transition"
                            title="מחק פריט"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      )}
                    </div>

                    <div>
                      <h3
                        className={`font-bold text-base ${
                          isTaken
                            ? "line-through text-slate-400"
                            : "text-slate-800"
                        }`}
                      >
                        {item.title}
                      </h3>
                      {item.description && (
                        <p className="text-sm text-slate-600 mt-0.5 whitespace-pre-line">
                          {item.description}
                        </p>
                      )}
                    </div>

                    <div className="flex justify-between items-center pt-2 border-t border-slate-100">
                      <span className="text-[11px] text-slate-400">
                        פורסם ע״י {item.owner_name}
                      </span>

                      {toggleExchangeStatus && (
                        <button
                          type="button"
                          onClick={() => toggleExchangeStatus(item)}
                          className={`px-3 py-1 rounded-xl text-xs font-bold flex items-center gap-1 border transition ${
                            isTaken
                              ? "bg-white text-slate-600 border-slate-300 hover:bg-slate-50"
                              : "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100"
                          }`}
                        >
                          <CheckCircle2 size={13} />
                          {isTaken
                            ? labels?.exchangeUndoBtn || "החזר לרשימה"
                            : labels?.exchangeActionBtn || "קניתי ✅"}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))
      )}
    </div>
  );
}
