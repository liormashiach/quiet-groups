import React, { useState, useMemo } from "react";
import {
  Repeat,
  Plus,
  Edit2,
  Trash2,
  Search,
  Clock,
  CheckCircle2,
  Share2,
  Layers,
  UserCheck,
  Sparkles,
  AlertTriangle,
  ShieldCheck,
  X,
  ChefHat,
  List,
  LayoutGrid,
} from "lucide-react";
import ShoppingTemplatesModal from "./ShoppingTemplatesModal";

const COOLDOWN_DAYS = 7;

export default function ExchangeView({
  exchangeItems = [],
  currentUser,
  canManage,
  showExpired,
  groupId,
  formatHebrewDate,
  openCreateItemModal,
  openEditItemModal,
  handleDeleteItem,
  toggleExchangeStatus,
  onQuickAddItem,
  onAddBatchItems,
  labels,
}) {
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [myFocusOnly, setMyFocusOnly] = useState(false);

  // תצוגת כרטיסים כברירת מחדל; מתג לרשימה פשוטה נשמר מקומית לכל מכשיר
  const [simpleListView, setSimpleListView] = useState(() => {
    try {
      return localStorage.getItem("family_app_simple_list_view") === "true";
    } catch {
      return false;
    }
  });

  function toggleSimpleListView() {
    setSimpleListView((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("family_app_simple_list_view", String(next));
      } catch {}
      return next;
    });
  }

  const [isRecipeModalOpen, setIsRecipeModalOpen] = useState(false);

  const [quickTitle, setQuickTitle] = useState("");
  const [quickCategory, setQuickCategory] = useState("כללי");

  const [preventedCount, setPreventedCount] = useState(() => {
    const saved = localStorage.getItem("family_app_prevented_duplicates");
    return saved ? parseInt(saved, 10) || 0 : 0;
  });

  // סטייט לניהול מודל הסימון 'סמן שקניתי' עם מחיר וחנות
  const [purchasingItem, setPurchasingItem] = useState(null);
  const [purchasePrice, setPurchasePrice] = useState("");
  const [purchaseStore, setPurchaseStore] = useState("אושר עד");

  // רשימת חנויות דינמית שמתעדכנת אוטומטית
  const [customStores, setCustomStores] = useState(() => {
    try {
      const saved = localStorage.getItem("family_app_custom_stores");
      return saved
        ? JSON.parse(saved)
        : ["אושר עד", "ויקטורי", "AM-PM", "סופר שינקין", "שופרסל", "רמי לוי"];
    } catch {
      return ["אושר עד", "ויקטורי", "AM-PM", "סופר שינקין"];
    }
  });
  const [newStoreInput, setNewStoreInput] = useState("");
  const [showNewStoreField, setShowNewStoreField] = useState(false);

  function handleOpenPurchaseModal(item) {
    setPurchasingItem(item);
    setPurchasePrice(item.price || "");
    setPurchaseStore(item.store || customStores[0] || "אושר עד");
    setShowNewStoreField(false);
    setNewStoreInput("");
  }

  function handleConfirmPurchase(withDetails = true) {
    if (!purchasingItem) return;

    let finalStore = purchaseStore;
    if (showNewStoreField && newStoreInput.trim()) {
      finalStore = newStoreInput.trim();
      if (!customStores.includes(finalStore)) {
        const updatedStores = [...customStores, finalStore];
        setCustomStores(updatedStores);
        localStorage.setItem(
          "family_app_custom_stores",
          JSON.stringify(updatedStores),
        );
      }
    }

    if (typeof toggleExchangeStatus === "function") {
      toggleExchangeStatus(
        purchasingItem,
        withDetails ? purchasePrice : null,
        withDetails ? finalStore : null,
      );
    }
    setPurchasingItem(null);
  }

  function incrementPreventedCount() {
    const next = preventedCount + 1;
    setPreventedCount(next);
    localStorage.setItem("family_app_prevented_duplicates", String(next));
    setQuickTitle("");
    setQuickCategory("כללי");
  }

  function isItemTaken(item) {
    const currentStatus = (item.status || "").toLowerCase();
    return (
      currentStatus === "taken" ||
      currentStatus === "claimed" ||
      currentStatus === "reserved" ||
      currentStatus === "bought" ||
      Boolean(item.reserved_by) ||
      Boolean(item.claimed_by) ||
      item.is_taken === true
    );
  }

  const historicalCatalog = useMemo(() => {
    const map = new Map();
    exchangeItems.forEach((item) => {
      const cleanName = item.title?.trim();
      if (!cleanName) return;
      if (!map.has(cleanName) || item.category) {
        map.set(cleanName, item.category || "כללי");
      }
    });
    return map;
  }, [exchangeItems]);

  const suggestionTitles = useMemo(
    () =>
      Array.from(historicalCatalog.keys()).sort((a, b) =>
        a.localeCompare(b, "he"),
      ),
    [historicalCatalog],
  );

  const duplicateGuard = useMemo(() => {
    const normalizedInput = quickTitle.trim().toLowerCase();
    if (normalizedInput.length < 2) return null;

    const activeMatch = exchangeItems.find(
      (item) =>
        !isItemTaken(item) &&
        (item.title || "").trim().toLowerCase() === normalizedInput,
    );

    if (activeMatch) {
      return {
        type: "active_duplicate",
        item: activeMatch,
        message: `"${activeMatch.title}" כבר נמצא ברשימת הקניות הפעילה (פורסם ע״י ${activeMatch.owner_name || "בן בית"}).`,
      };
    }

    const now = new Date();
    const recentMatch = exchangeItems.find((item) => {
      if (!isItemTaken(item)) return false;
      if ((item.title || "").trim().toLowerCase() !== normalizedInput) {
        return false;
      }
      const refDateStr = item.updated_at || item.created_at;
      if (!refDateStr) return false;
      const diffDays = Math.floor(
        (now - new Date(refDateStr)) / (1000 * 60 * 60 * 24),
      );
      return diffDays >= 0 && diffDays <= COOLDOWN_DAYS;
    });

    if (recentMatch) {
      const refDateStr = recentMatch.updated_at || recentMatch.created_at;
      const diffDays = Math.max(
        0,
        Math.floor((now - new Date(refDateStr)) / (1000 * 60 * 60 * 24)),
      );
      const whenText =
        diffDays === 0
          ? "היום"
          : diffDays === 1
            ? "אתמול"
            : `לפני ${diffDays} ימים`;

      return {
        type: "recent_purchase",
        item: recentMatch,
        message: `שימו לב: "${recentMatch.title}" סומן כנקנה ${whenText}. בטוחים שצריך שוב?`,
      };
    }

    return null;
  }, [quickTitle, exchangeItems]);

  const priceHistoryHint = useMemo(() => {
    const normalized = quickTitle.trim().toLowerCase();
    if (normalized.length < 2) return null;

    const pricedMatches = exchangeItems.filter(
      (it) =>
        (it.title || "").trim().toLowerCase() === normalized &&
        (it.price != null || it.store),
    );
    if (pricedMatches.length === 0) return null;

    const latest = pricedMatches[0];
    const cheapest = pricedMatches.reduce((best, cur) =>
      cur.price != null && (best.price == null || cur.price < best.price)
        ? cur
        : best,
    );
    return { latest, cheapest };
  }, [quickTitle, exchangeItems]);

  function handleQuickTitleChange(newValue) {
    setQuickTitle(newValue);
    const trimmed = newValue.trim();
    if (historicalCatalog.has(trimmed)) {
      setQuickCategory(historicalCatalog.get(trimmed));
    }
  }

  function proceedAddQuickItem() {
    if (!quickTitle.trim()) return;

    if (typeof onQuickAddItem === "function") {
      onQuickAddItem({ title: quickTitle.trim(), category: quickCategory });
    } else if (typeof openCreateItemModal === "function") {
      openCreateItemModal({
        title: quickTitle.trim(),
        category: quickCategory,
      });
    }
    setQuickTitle("");
    setQuickCategory("כללי");
  }

  function handleQuickSubmit(e) {
    e.preventDefault();
    if (!quickTitle.trim()) return;
    proceedAddQuickItem();
  }

  function isItemExpired(item) {
    if (!item?.expires_at) return false;
    return new Date(item.expires_at) < new Date();
  }

  const visibleItems = showExpired
    ? exchangeItems
    : exchangeItems.filter((item) => !isItemExpired(item));

  const filteredItems = visibleItems.filter((item) => {
    const taken = isItemTaken(item);

    if (statusFilter === "available" && taken) return false;
    if (statusFilter === "taken" && !taken) return false;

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

  const groupedItems = filteredItems.reduce((acc, item) => {
    const cat = item.category?.trim() || "כללי";
    if (!acc[cat]) {
      acc[cat] = [];
    }
    acc[cat].push(item);
    return acc;
  }, {});

  function renderActionButton(item, taken) {
    if (!toggleExchangeStatus) return null;
    const actionLabel =
      labels?.exchangeActionBtn && labels.exchangeActionBtn !== "קניתי ✅"
        ? labels.exchangeActionBtn
        : "סמן שקניתי";
    const undoLabel = labels?.exchangeUndoBtn || "החזר לרשימה";

    return (
      <button
        type="button"
        onClick={() => {
          if (taken) {
            toggleExchangeStatus(item);
          } else {
            handleOpenPurchaseModal(item);
          }
        }}
        className={`px-3 py-1 rounded-xl text-xs font-bold flex items-center gap-1 border transition shrink-0 ${
          taken
            ? "bg-white text-slate-600 border-slate-300 hover:bg-slate-50"
            : "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100"
        }`}
      >
        <CheckCircle2 size={13} />
        {taken ? undoLabel : actionLabel}
      </button>
    );
  }

  return (
    <div className="space-y-3" dir="rtl">
      {preventedCount > 0 && (
        <div className="bg-emerald-50/90 border border-emerald-200 px-3 py-1.5 rounded-xl flex items-center justify-between text-[11px] text-emerald-800">
          <span className="flex items-center gap-1.5 font-semibold">
            <ShieldCheck size={14} className="text-emerald-600 shrink-0" />
            מדד יעילות קניות: נמנעו <strong>{preventedCount}</strong> רכישות
            כפולות!
          </span>
        </div>
      )}

      {/* שורת הוספה מהירה + כפתור מתכונים */}
      <div className="bg-indigo-50/70 p-3 rounded-2xl border border-indigo-200 space-y-2 shadow-xs max-w-full overflow-hidden">
        <form onSubmit={handleQuickSubmit} className="space-y-2">
          <div className="flex gap-2 items-center min-w-0">
            <div className="relative flex-1 min-w-0">
              <Sparkles
                size={14}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-indigo-500"
              />
              <input
                type="text"
                list="exchange-history-suggestions"
                placeholder="הוספה מהירה (למשל חלב, טחינה...)"
                value={quickTitle}
                onChange={(e) => handleQuickTitleChange(e.target.value)}
                className="w-full bg-white border border-indigo-200 rounded-xl pr-9 pl-3 py-1.5 text-xs focus:outline-none focus:border-indigo-500 font-medium text-slate-800"
              />
              <datalist id="exchange-history-suggestions">
                {suggestionTitles.map((itemTitle) => (
                  <option
                    key={itemTitle}
                    value={itemTitle}
                    label={historicalCatalog.get(itemTitle)}
                  />
                ))}
              </datalist>
            </div>

            <select
              value={quickCategory}
              onChange={(e) => setQuickCategory(e.target.value)}
              className="bg-white border border-indigo-200 rounded-xl px-2 py-1.5 text-xs text-slate-700 focus:outline-none focus:border-indigo-500 max-w-26.25 shrink-0"
              title="בחר מחלקה"
            >
              <option value="כללי">כללי</option>
              <option value="מוצרי חלב וביצים">חלב וביצים</option>
              <option value="פירות וירקות">פירות וירקות</option>
              <option value="מזווה ושימורים">מזווה</option>
              <option value="בשר ודגים">בשר ודגים</option>
              <option value="ניקיון ופארם">ניקיון ופארם</option>
            </select>

            <button
              type="submit"
              disabled={duplicateGuard?.type === "active_duplicate"}
              className={`text-xs px-3 py-1.5 rounded-xl font-bold flex items-center gap-1 shadow-sm transition shrink-0 ${
                duplicateGuard?.type === "active_duplicate"
                  ? "bg-slate-300 text-slate-500 cursor-not-allowed"
                  : "bg-indigo-600 hover:bg-indigo-700 text-white"
              }`}
            >
              <Plus size={14} /> הוסף
            </button>
          </div>

          <div className="flex justify-start">
            <button
              type="button"
              onClick={() => setIsRecipeModalOpen(true)}
              className="bg-amber-500 hover:bg-amber-600 text-white text-xs px-3.5 py-1.5 rounded-xl font-bold flex items-center gap-1.5 shadow-sm transition"
              title="פתח ערכות קנייה ומתכונים"
            >
              <ChefHat size={14} /> מתכונים 🍳
            </button>
          </div>
        </form>

        {duplicateGuard && (
          <div
            className={`p-2.5 rounded-xl border text-xs flex items-center justify-between gap-2 flex-wrap ${
              duplicateGuard.type === "active_duplicate"
                ? "bg-rose-50 border-rose-200 text-rose-800"
                : "bg-amber-50 border-amber-200 text-amber-900"
            }`}
          >
            <div className="flex items-center gap-1.5 font-medium">
              <AlertTriangle
                size={14}
                className={
                  duplicateGuard.type === "active_duplicate"
                    ? "text-rose-600 shrink-0"
                    : "text-amber-600 shrink-0"
                }
              />
              <span>{duplicateGuard.message}</span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={incrementPreventedCount}
                className="bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 transition"
              >
                <X size={12} /> ויתרתי (חסכנו!)
              </button>

              {duplicateGuard.type === "recent_purchase" && (
                <button
                  type="button"
                  onClick={proceedAddQuickItem}
                  className="bg-amber-600 hover:bg-amber-700 text-white px-2.5 py-1 rounded-lg text-[11px] font-bold transition"
                >
                  הוסף בכל זאת
                </button>
              )}
            </div>
          </div>
        )}

        {priceHistoryHint && (
          <div className="bg-white/90 border border-indigo-100 px-2.5 py-1.5 rounded-xl text-[11px] text-slate-600 flex items-center justify-between gap-2 flex-wrap">
            <span>
              💡 היסטוריית מחיר:{" "}
              {priceHistoryHint.latest.price != null && (
                <strong>
                  {Number(priceHistoryHint.latest.price).toFixed(2)} ₪
                </strong>
              )}{" "}
              {priceHistoryHint.latest.store &&
                `(${priceHistoryHint.latest.store})`}
            </span>
            {priceHistoryHint.cheapest?.price != null &&
              priceHistoryHint.cheapest.id !== priceHistoryHint.latest.id && (
                <span className="text-emerald-700 font-bold">
                  הכי זול אצלכם:{" "}
                  {Number(priceHistoryHint.cheapest.price).toFixed(2)} ₪ (
                  {priceHistoryHint.cheapest.store || "חנות לא צוינה"})
                </span>
              )}
          </div>
        )}
      </div>

      {/* מודול ערכות קנייה ומתכונים דינמי (BOM) */}
      <ShoppingTemplatesModal
        isOpen={isRecipeModalOpen}
        onClose={() => setIsRecipeModalOpen(false)}
        onDeployBundle={onAddBatchItems}
        groupId={groupId}
        currentUser={currentUser}
      />

      {/* שורת חיפוש, מתג פוקוס וכפתורים */}
      <div className="flex items-center gap-2 flex-wrap">
        <div className="relative flex-1 min-w-35">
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

        <button
          type="button"
          onClick={toggleSimpleListView}
          className={`text-xs px-2.5 py-1.5 rounded-xl flex items-center gap-1 font-bold border transition shrink-0 ${
            simpleListView
              ? "bg-amber-50 text-amber-800 border-amber-300"
              : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
          }`}
          title="החלף בין תצוגת כרטיסים לרשימה פשוטה"
        >
          {simpleListView ? (
            <>
              <LayoutGrid size={13} /> כרטיסים
            </>
          ) : (
            <>
              <List size={13} /> רשימה פשוטה
            </>
          )}
        </button>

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

        <button
          type="button"
          onClick={() => {
            const activeItems = exchangeItems.filter(
              (item) => !isItemTaken(item),
            );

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
                  const activeCategoryItems = itemsInCategory.filter(
                    (item) => !isItemTaken(item),
                  );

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

            {simpleListView ? (
              <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100 shadow-xs">
                {itemsInCategory.map((item) => {
                  const taken = isItemTaken(item);
                  return (
                    <div
                      key={item.id}
                      className={`px-3.5 py-2.5 flex items-center justify-between gap-2 ${
                        taken ? "bg-slate-50/70" : ""
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className={`text-sm font-bold ${
                              taken
                                ? "line-through text-slate-400"
                                : "text-slate-800"
                            }`}
                          >
                            {item.title}
                          </span>
                          {item.condition && (
                            <span className="text-[11px] bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded">
                              {item.condition}
                            </span>
                          )}
                          {taken && (item.store || item.price != null) && (
                            <span className="text-[10px] bg-indigo-50 text-indigo-800 px-2 py-0.5 rounded-full font-bold">
                              🏪 {item.store || "נרכש"}
                              {item.price != null
                                ? ` • ${Number(item.price).toFixed(2)} ₪`
                                : ""}
                            </span>
                          )}
                        </div>
                        {item.description && (
                          <p className="text-xs text-slate-500 truncate mt-0.5">
                            {item.description}
                          </p>
                        )}
                      </div>

                      {renderActionButton(item, taken)}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="space-y-2">
                {itemsInCategory.map((item) => {
                  const taken = isItemTaken(item);
                  const allowEdit =
                    typeof canManage === "function"
                      ? canManage(item.owner_name)
                      : true;

                  return (
                    <div
                      key={item.id}
                      className={`bg-white p-4 rounded-2xl shadow-sm border space-y-2.5 transition ${
                        taken
                          ? "border-slate-200 bg-slate-50/60"
                          : "border-slate-200"
                      }`}
                    >
                      <div className="flex justify-between items-start gap-2">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {item.condition && (
                            <span
                              className={`text-[10px] px-2 py-0.5 rounded-md font-bold ${
                                item.condition.startsWith("מתכון:")
                                  ? "bg-amber-100 text-amber-900 border border-amber-200"
                                  : "bg-slate-100 text-slate-600 font-medium"
                              }`}
                            >
                              {item.condition}
                            </span>
                          )}
                          {taken && (
                            <span className="text-[10px] bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full font-bold">
                              ✓{" "}
                              {item.reserved_by
                                ? `נקנה ע״י ${item.reserved_by}`
                                : item.claimed_by
                                  ? `נמסר ל-${item.claimed_by}`
                                  : "נקנה"}
                            </span>
                          )}
                          {taken && (item.store || item.price != null) && (
                            <span className="text-[10px] bg-indigo-50 text-indigo-800 border border-indigo-200 px-2 py-0.5 rounded-full font-bold">
                              🏪 {item.store || "נרכש"}
                              {item.price != null
                                ? ` • ${Number(item.price).toFixed(2)} ₪`
                                : ""}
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
                            taken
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

                        {renderActionButton(item, taken)}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ))
      )}

      {/* --- מודל סימון רכישה מהיר (מחיר וחנות) --- */}
      {purchasingItem && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div
            className="bg-white rounded-2xl max-w-sm w-full p-5 space-y-4 shadow-xl border border-slate-100"
            dir="rtl"
          >
            <div className="flex justify-between items-center border-b pb-3">
              <h3 className="font-bold text-base text-slate-800">
                🛒 סימון רכישה: {purchasingItem.title}
              </h3>
              <button
                type="button"
                onClick={() => setPurchasingItem(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  איפה נקנה?
                </label>
                <select
                  value={purchaseStore}
                  onChange={(e) => {
                    if (e.target.value === "__ADD_NEW__") {
                      setShowNewStoreField(true);
                    } else {
                      setShowNewStoreField(false);
                      setPurchaseStore(e.target.value);
                    }
                  }}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-indigo-500"
                >
                  {customStores.map((storeName) => (
                    <option key={storeName} value={storeName}>
                      {storeName}
                    </option>
                  ))}
                  <option value="__ADD_NEW__">
                    ➕ הוסף סופר / חנות חדשה...
                  </option>
                </select>

                {showNewStoreField && (
                  <div className="flex gap-1.5 mt-2">
                    <input
                      type="text"
                      placeholder="שם החנות החדשה..."
                      value={newStoreInput}
                      onChange={(e) => setNewStoreInput(e.target.value)}
                      className="flex-1 border border-slate-300 rounded-xl px-3 py-1.5 text-xs focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                )}
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  מחיר (בש״ח - אופציונלי)
                </label>
                <input
                  type="number"
                  step="0.01"
                  placeholder="למשל: 14.90"
                  value={purchasePrice}
                  onChange={(e) => setPurchasePrice(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>

            <div className="flex gap-2 pt-2 border-t">
              <button
                type="button"
                onClick={() => handleConfirmPurchase(false)}
                className="bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs px-3 py-2 rounded-xl font-bold flex-1"
              >
                סמן כנקנה מהיר
              </button>
              <button
                type="button"
                onClick={() => handleConfirmPurchase(true)}
                className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs px-4 py-2 rounded-xl font-bold flex-1 shadow-sm"
              >
                שמור וסמן שקניתי ✅
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
