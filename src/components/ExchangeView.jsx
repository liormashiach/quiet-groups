import React, { useState, useEffect } from "react";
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
  ShieldCheck,
  X,
  ChefHat,
  List,
  LayoutGrid,
} from "lucide-react";
import ShoppingTemplatesModal from "./ShoppingTemplatesModal";
import { isSamePerson } from "../utils/people";
import { useLanguage } from "../i18n/LanguageContext";
import { displayStored, isRecipeNote } from "../utils/storedText";

export default function ExchangeView({
  exchangeItems = [],
  currentUser,
  myUserId,
  canManage,
  canAdd = true,
  showExpired,
  groupId,
  groupType = "",
  formatHebrewDate,
  openCreateItemModal,
  openEditItemModal,
  handleDeleteItem,
  toggleExchangeStatus,
  onAddBatchItems,
  labels,
  mode, // "shopping" | "exchange"
  showRecipes = false,
}) {
  const { t, isRTL } = useLanguage();
  const resolvedGroupType = groupType || "";
  const isKindergartenOrBuilding =
    resolvedGroupType === "kindergarten" || resolvedGroupType === "building";

  const isShopping =
    mode === "shopping" ||
    (mode !== "exchange" && resolvedGroupType === "family");

  const canShowRecipes =
    Boolean(showRecipes) && isShopping && !isKindergartenOrBuilding;

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [myFocusOnly, setMyFocusOnly] = useState(false);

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

  const [purchasingItem, setPurchasingItem] = useState(null);
  const [purchasePrice, setPurchasePrice] = useState("");
  const [purchaseStore, setPurchaseStore] = useState("אושר עד");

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

  function isItemExpired(item) {
    if (!item?.expires_at) return false;
    return new Date(item.expires_at) < new Date();
  }

  const hasShoppingActivity = exchangeItems.some(
    (item) => isItemTaken(item) || Boolean(item.store) || item.price != null,
  );

  const [preventedCount, setPreventedCount] = useState(0);

  useEffect(() => {
    try {
      const scopedKey = groupId
        ? `family_app_prevented_duplicates_${groupId}`
        : null;
      const saved = scopedKey ? localStorage.getItem(scopedKey) : null;
      setPreventedCount(saved ? parseInt(saved, 10) || 0 : 0);
    } catch {
      setPreventedCount(0);
    }
  }, [groupId]);

  const visibleItems = showExpired
    ? exchangeItems
    : exchangeItems.filter((item) => !isItemExpired(item));

  const filteredItems = visibleItems.filter((item) => {
    const taken = isItemTaken(item);

    if (statusFilter === "available" && taken) return false;
    if (statusFilter === "taken" && !taken) return false;

    if (myFocusOnly) {
      const isOwner = isSamePerson(
        item.owner_id,
        item.owner_name,
        myUserId,
        currentUser,
      );
      const isReservedByMe = isSamePerson(
        item.reserved_by_id,
        item.reserved_by,
        myUserId,
        currentUser,
      );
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
    const actionLabel = isShopping
      ? labels?.purchaseActionBtn || t("exchange.actionBought")
      : labels?.exchangeActionBtn || t("exchange.actionReserve");
    const undoLabel =
      labels?.exchangeUndoBtn ||
      t(isShopping ? "exchange.undoShopping" : "exchange.undoExchange");

    return (
      <button
        type="button"
        onClick={() => {
          if (taken) {
            toggleExchangeStatus(item);
          } else if (isShopping) {
            handleOpenPurchaseModal(item);
          } else {
            toggleExchangeStatus(item);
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
    <div className="space-y-3" dir={isRTL ? "rtl" : "ltr"}>
      {isShopping && hasShoppingActivity && preventedCount > 0 && (
        <div className="bg-emerald-50/90 border border-emerald-200 px-3 py-1.5 rounded-xl flex items-center justify-between text-[11px] text-emerald-800">
          <span className="flex items-center gap-1.5 font-semibold">
            <ShieldCheck size={14} className="text-emerald-600 shrink-0" />
            {t("exchange.efficiencyBanner", { count: preventedCount })}
          </span>
        </div>
      )}

      {canShowRecipes && (
        <>
          <div className="flex justify-start">
            <button
              type="button"
              onClick={() => setIsRecipeModalOpen(true)}
              className="bg-amber-500 hover:bg-amber-600 text-white text-xs px-3.5 py-1.5 rounded-xl font-bold flex items-center gap-1.5 shadow-sm transition"
              title={t("exchange.recipesTitle")}
            >
              <ChefHat size={14} /> {t("exchange.recipesBtn")}
            </button>
          </div>

          <ShoppingTemplatesModal
            isOpen={isRecipeModalOpen}
            onClose={() => setIsRecipeModalOpen(false)}
            onDeployBundle={onAddBatchItems}
            groupId={groupId}
            currentUser={currentUser}
          />
        </>
      )}

      {/* שורת חיפוש, מתג פוקוס וכפתורים */}
      <div className="flex items-center gap-2 flex-wrap">
        <div className="relative flex-1 min-w-35">
          <Search
            size={14}
            className="absolute start-3 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <input
            type="text"
            placeholder={
              isShopping
                ? t("exchange.searchShopping")
                : t("exchange.searchExchange")
            }
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-white border border-slate-200 rounded-xl ps-8 pe-3 py-1.5 text-xs focus:outline-none focus:border-indigo-400"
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
          title={t("exchange.toggleViewTitle")}
        >
          {simpleListView ? (
            <>
              <LayoutGrid size={13} /> {t("exchange.cardsView")}
            </>
          ) : (
            <>
              <List size={13} /> {t("exchange.simpleListView")}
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
          title={t("exchange.myItemsTitle")}
        >
          <UserCheck size={14} /> {t("exchange.myItems")}
        </button>

        {isShopping && (
          <button
            type="button"
            onClick={() => {
              const activeItems = visibleItems.filter(
                (item) => !isItemTaken(item),
              );

              if (activeItems.length === 0) {
                alert(t("exchange.shareEmptyAlert"));
                return;
              }

              const listText = activeItems
                .map(
                  (item, idx) =>
                    `${idx + 1}. ${item.title}${item.condition ? ` (${displayStored(item.condition, t)})` : ""}`,
                )
                .join("\n");

              const fullMessage = `${t("exchange.shareListHeader")}

${listText}

${t("exchange.shareFooter")}`;
              window.open(
                `https://wa.me/?text=${encodeURIComponent(fullMessage)}`,
                "_blank",
                "noopener,noreferrer",
              );
            }}
            className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs px-3 py-1.5 rounded-xl flex items-center gap-1 font-bold shadow-sm transition shrink-0"
            title={t("exchange.shareListTitle")}
          >
            <Share2 size={14} /> {t("exchange.shareList")}
          </button>
        )}

        {canAdd && (
          <button
            type="button"
            onClick={() => openCreateItemModal()}
            className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs px-3 py-1.5 rounded-xl flex items-center gap-1 font-bold shadow-sm transition shrink-0"
          >
            <Plus size={15} /> {t("exchange.addItem")}
          </button>
        )}
      </div>

      <div className="flex gap-1.5 text-xs font-bold">
        {[
          {
            id: "all",
            label: t("exchange.filterAll", { count: visibleItems.length }),
          },
          {
            id: "available",
            label: isShopping
              ? t("exchange.filterAvailableShopping")
              : t("exchange.filterAvailableExchange"),
          },
          {
            id: "taken",
            label: isShopping
              ? t("exchange.filterTakenShopping")
              : t("exchange.filterTakenExchange"),
          },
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
              ? t("exchange.emptyFiltered")
              : isShopping
                ? t("exchange.emptyShopping")
                : t("exchange.emptyExchange")}
          </p>
          {!searchQuery && !myFocusOnly && canAdd && (
            <button
              type="button"
              onClick={() => openCreateItemModal()}
              className="text-xs text-indigo-600 font-bold hover:underline"
            >
              {t("exchange.publishFirst")}
            </button>
          )}
        </div>
      ) : (
        Object.entries(groupedItems).map(([categoryName, itemsInCategory]) => (
          <div key={categoryName} className="space-y-2 pt-2">
            <div className="flex justify-between items-center px-1">
              <div className="flex items-center gap-1.5 text-slate-700 font-bold text-xs">
                <Layers size={13} className="text-indigo-600" />
                <span>{displayStored(categoryName, t)}</span>
                <span className="text-[10px] bg-slate-200 text-slate-600 px-1.5 py-0.2 rounded-full font-normal">
                  {itemsInCategory.length}
                </span>
                {canAdd && (
                  <button
                    type="button"
                    onClick={() =>
                      openCreateItemModal({ category: categoryName })
                    }
                    className="bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 w-5 h-5 rounded-full flex items-center justify-center transition"
                    title={t("exchange.addToCategoryTitle", {
                      category: displayStored(categoryName, t),
                    })}
                  >
                    <Plus size={12} />
                  </button>
                )}
              </div>

              {isShopping && (
                <button
                  type="button"
                  onClick={() => {
                    const activeCategoryItems = itemsInCategory.filter(
                      (item) => !isItemTaken(item),
                    );

                    if (activeCategoryItems.length === 0) {
                      alert(
                        t("exchange.shareCategoryEmptyAlert", {
                          category: displayStored(categoryName, t),
                        }),
                      );
                      return;
                    }

                    const listText = activeCategoryItems
                      .map(
                        (item, idx) =>
                          `${idx + 1}. ${item.title}${item.condition ? ` (${displayStored(item.condition, t)})` : ""}`,
                      )
                      .join("\n");
                    const fullMessage = `${t("exchange.shareCategoryHeader", { category: displayStored(categoryName, t) })}

${listText}

${t("exchange.shareFooter")}`;
                    window.open(
                      `https://wa.me/?text=${encodeURIComponent(fullMessage)}`,
                      "_blank",
                      "noopener,noreferrer",
                    );
                  }}
                  className="text-[10px] bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded-lg font-bold flex items-center gap-1 transition"
                  title={t("exchange.shareCategoryTitle", {
                    category: displayStored(categoryName, t),
                  })}
                >
                  <Share2 size={11} /> {t("exchange.shareCategory")}
                </button>
              )}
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
                            <span
                              className={`text-[11px] px-1.5 py-0.5 rounded ${
                                isRecipeNote(item.condition)
                                  ? "bg-amber-100 text-amber-900 font-bold"
                                  : "bg-slate-100 text-slate-600"
                              }`}
                            >
                              {displayStored(item.condition, t)}
                            </span>
                          )}
                          {isShopping &&
                            taken &&
                            (item.store || item.price != null) && (
                              <span className="text-[10px] bg-indigo-50 text-indigo-800 px-2 py-0.5 rounded-full font-bold">
                                🏪{" "}
                                {item.store || t("exchange.defaultBoughtStore")}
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
                      ? canManage(item.owner_name, item.owner_id)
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
                                isRecipeNote(item.condition)
                                  ? "bg-amber-100 text-amber-900 border border-amber-200"
                                  : "bg-slate-100 text-slate-600 font-medium"
                              }`}
                            >
                              {displayStored(item.condition, t)}
                            </span>
                          )}
                          {taken && (
                            <span className="text-[10px] bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full font-bold">
                              ✓{" "}
                              {item.reserved_by
                                ? t(
                                    isShopping
                                      ? "exchange.boughtBy"
                                      : "exchange.reservedFor",
                                    { name: item.reserved_by },
                                  )
                                : item.claimed_by
                                  ? t("exchange.claimedBy", {
                                      name: item.claimed_by,
                                    })
                                  : isShopping
                                    ? t("exchange.boughtBadge")
                                    : t("exchange.reservedBadge")}
                            </span>
                          )}
                          {isShopping &&
                            taken &&
                            (item.store || item.price != null) && (
                              <span className="text-[10px] bg-indigo-50 text-indigo-800 border border-indigo-200 px-2 py-0.5 rounded-full font-bold">
                                🏪{" "}
                                {item.store || t("exchange.defaultBoughtStore")}
                                {item.price != null
                                  ? ` • ${Number(item.price).toFixed(2)} ₪`
                                  : ""}
                              </span>
                            )}
                          {item.expires_at && (
                            <span className="text-[10px] bg-slate-100 text-slate-500 px-2 py-0.5 rounded-full flex items-center gap-1">
                              <Clock size={10} />{" "}
                              {t("exchange.untilDate", {
                                date: formatHebrewDate(
                                  item.expires_at.split("T")[0],
                                ),
                              })}
                            </span>
                          )}
                        </div>

                        {allowEdit && (
                          <div className="flex items-center gap-1 text-slate-400 shrink-0">
                            <button
                              type="button"
                              onClick={() => openEditItemModal(item)}
                              className="p-1 hover:text-indigo-600 transition"
                              title={t("exchange.editTitle")}
                            >
                              <Edit2 size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleDeleteItem("exchange_items", item.id)
                              }
                              className="p-1 hover:text-rose-600 transition"
                              title={t("exchange.deleteTitle")}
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
                          {t("exchange.postedBy", { author: item.owner_name })}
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
      {isShopping && purchasingItem && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div
            className="bg-white rounded-2xl max-w-sm w-full p-5 space-y-4 shadow-xl border border-slate-100"
            dir={isRTL ? "rtl" : "ltr"}
          >
            <div className="flex justify-between items-center border-b pb-3">
              <h3 className="font-bold text-base text-slate-800">
                {t("exchange.purchaseModalTitle", {
                  title: purchasingItem.title,
                })}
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
                  {t("exchange.whereBought")}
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
                    {t("exchange.addNewStoreOption")}
                  </option>
                </select>

                {showNewStoreField && (
                  <div className="flex gap-1.5 mt-2">
                    <input
                      type="text"
                      placeholder={t("exchange.newStorePlaceholder")}
                      value={newStoreInput}
                      onChange={(e) => setNewStoreInput(e.target.value)}
                      className="flex-1 border border-slate-300 rounded-xl px-3 py-1.5 text-xs focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                )}
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  {t("exchange.priceLabel")}
                </label>
                <input
                  type="number"
                  step="0.01"
                  placeholder={t("exchange.pricePlaceholder")}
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
                {t("exchange.quickBought")}
              </button>
              <button
                type="button"
                onClick={() => handleConfirmPurchase(true)}
                className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs px-4 py-2 rounded-xl font-bold flex-1 shadow-sm"
              >
                {t("exchange.saveBought")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
