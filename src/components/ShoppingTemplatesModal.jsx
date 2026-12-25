import React, { useState, useEffect } from "react";
import { supabase } from "../supabaseClient";
import {
  ChefHat,
  Plus,
  Trash2,
  X,
  ShoppingCart,
  Edit2,
  Check,
  PackagePlus,
  Loader2,
} from "lucide-react";
import { useLanguage } from "../i18n/LanguageContext";
import { displayStored } from "../utils/storedText";

const CATEGORIES = [
  "כללי",
  "מוצרי חלב וביצים",
  "פירות וירקות",
  "מזווה ושימורים",
  "בשר ודגים",
  "ניקיון ופארם",
  "ציוד ואירועים",
];

// Item names are translated when the bundles are first created; categories are
// saved in Hebrew like everywhere else (see utils/storedText.js)
const DEFAULT_TEMPLATES = [
  {
    titleKey: "weekendTitle",
    items: [
      ["milk", "מוצרי חלב וביצים"],
      ["eggs", "מוצרי חלב וביצים"],
      ["bread", "כללי"],
      ["whiteCheese", "מוצרי חלב וביצים"],
      ["tomatoes", "פירות וירקות"],
      ["cucumbers", "פירות וירקות"],
    ],
  },
  {
    titleKey: "campingTitle",
    items: [
      ["charcoal", "ציוד ואירועים"],
      ["disposables", "ציוד ואירועים"],
      ["water", "מזווה ושימורים"],
      ["marshmallows", "מזווה ושימורים"],
    ],
  },
];

export default function ShoppingTemplatesModal({
  isOpen,
  onClose,
  onDeployBundle,
  groupId,
  currentUser,
}) {
  const { t, isRTL } = useLanguage();
  const [templates, setTemplates] = useState([]);
  const [loading, setLoading] = useState(false);

  const [mode, setMode] = useState("list"); // 'list' | 'editor'
  const [editingId, setEditingId] = useState(null);
  const [bundleTitle, setBundleTitle] = useState("");
  const [bundleItems, setBundleItems] = useState([]);

  const [newItemTitle, setNewItemTitle] = useState("");
  const [newItemCategory, setNewItemCategory] = useState("כללי");
  const [isSaving, setIsSaving] = useState(false);
  const [isDeploying, setIsDeploying] = useState(false);

  useEffect(() => {
    if (isOpen && groupId) {
      // וידוא קיומו של משתמש מחובר לפני ביצוע השאילתא
      supabase.auth.getSession().then(({ data: { session } }) => {
        if (session) {
          fetchTemplates();
        }
      });
    }
  }, [isOpen, groupId]);

  async function fetchTemplates() {
    setLoading(true);
    const { data, error } = await supabase
      .from("shopping_templates")
      .select("*")
      .eq("group_id", groupId)
      .order("created_at", { ascending: false });

    if (!error && data) {
      if (data.length === 0) {
        // Seed starter bundles into Supabase on first open
        const seedRows = DEFAULT_TEMPLATES.map((tpl) => ({
          group_id: groupId,
          title: t(`templates.${tpl.titleKey}`),
          items: tpl.items.map(([key, category]) => ({
            title: t(`templates.${key}`),
            category,
          })),
          created_by: currentUser || t("templates.system"),
        }));
        const { data: seeded } = await supabase
          .from("shopping_templates")
          .insert(seedRows)
          .select();
        setTemplates(seeded || []);
      } else {
        setTemplates(data);
      }
    }
    setLoading(false);
  }

  if (!isOpen) return null;

  function startCreateNew() {
    setEditingId(null);
    setBundleTitle("");
    setBundleItems([]);
    setNewItemTitle("");
    setNewItemCategory("כללי");
    setMode("editor");
  }

  function startEditTemplate(tpl) {
    setEditingId(tpl.id);
    setBundleTitle(tpl.title);
    setBundleItems(Array.isArray(tpl.items) ? [...tpl.items] : []);
    setNewItemTitle("");
    setNewItemCategory("כללי");
    setMode("editor");
  }

  function handleAddItemToDraft(e) {
    e.preventDefault();
    if (!newItemTitle.trim()) return;
    setBundleItems((prev) => [
      ...prev,
      { title: newItemTitle.trim(), category: newItemCategory },
    ]);
    setNewItemTitle("");
  }

  function handleRemoveItemFromDraft(idx) {
    setBundleItems((prev) => prev.filter((_, i) => i !== idx));
  }

  async function handleSaveTemplate() {
    if (!bundleTitle.trim() || bundleItems.length === 0 || !groupId) return;
    setIsSaving(true);

    try {
      if (editingId) {
        const { data, error } = await supabase
          .from("shopping_templates")
          .update({
            title: bundleTitle.trim(),
            items: bundleItems,
          })
          .eq("id", editingId)
          .select()
          .single();

        if (!error && data) {
          setTemplates((prev) =>
            prev.map((tpl) => (tpl.id === editingId ? data : tpl)),
          );
        }
      } else {
        const { data, error } = await supabase
          .from("shopping_templates")
          .insert({
            group_id: groupId,
            title: bundleTitle.trim(),
            items: bundleItems,
            created_by: currentUser || "",
          })
          .select()
          .single();

        if (!error && data) {
          setTemplates((prev) => [data, ...prev]);
        }
      }
      setMode("list");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDeleteTemplate(id) {
    if (!window.confirm(t("templates.deleteConfirm"))) return;
    setTemplates((prev) => prev.filter((tpl) => tpl.id !== id));
    await supabase.from("shopping_templates").delete().eq("id", id);
  }

  async function handleDeploy(tpl) {
    if (!tpl.items || tpl.items.length === 0) return;
    setIsDeploying(true);
    try {
      const taggedItems = tpl.items.map((it) => ({
        ...it,
        recipeTitle: tpl.title,
      }));
      await onDeployBundle(taggedItems, tpl.title);
      onClose();
    } finally {
      setIsDeploying(false);
    }
  }
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div
        className="bg-white rounded-2xl max-w-lg w-full p-5 space-y-4 shadow-xl border border-slate-100 max-h-[88vh] flex flex-col"
        dir={isRTL ? "rtl" : "ltr"}
      >
        <div className="flex justify-between items-center border-b pb-3 shrink-0">
          <div className="flex items-center gap-2">
            <ChefHat size={20} className="text-amber-600" />
            <h3 className="font-bold text-base text-slate-800">
              {mode === "list"
                ? t("templates.listTitle")
                : editingId
                  ? t("templates.editTitle")
                  : t("templates.newTitle")}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1"
          >
            <X size={18} />
          </button>
        </div>

        {mode === "list" && (
          <>
            <div className="flex justify-between items-center gap-2 shrink-0">
              <p className="text-xs text-slate-500">{t("templates.intro")}</p>
              <button
                type="button"
                onClick={startCreateNew}
                className="bg-amber-500 hover:bg-amber-600 text-white text-xs px-3 py-1.5 rounded-xl font-bold flex items-center gap-1 shrink-0 shadow-xs transition"
              >
                <PackagePlus size={14} /> {t("templates.new")}
              </button>
            </div>

            {loading ? (
              <div className="py-10 flex items-center justify-center gap-2 text-xs text-slate-400">
                <Loader2 size={16} className="animate-spin" />{" "}
                {t("templates.loading")}
              </div>
            ) : (
              <div className="space-y-2.5 overflow-y-auto flex-1 pe-0.5">
                {templates.map((tpl) => (
                  <div
                    key={tpl.id}
                    className="bg-slate-50 hover:bg-indigo-50/40 border border-slate-200 p-3.5 rounded-xl flex justify-between items-center gap-3 transition"
                  >
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <h4 className="font-bold text-sm text-slate-800 truncate">
                          {tpl.title}
                        </h4>
                        <span className="text-[10px] bg-slate-200 text-slate-700 px-1.5 py-0.5 rounded-full font-bold shrink-0">
                          {t("templates.itemsCount", {
                            count: tpl.items?.length || 0,
                          })}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 line-clamp-2">
                        {(tpl.items || []).map((i) => i.title).join(" • ")}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => startEditTemplate(tpl)}
                        className="p-1.5 text-slate-400 hover:text-indigo-600 bg-white border border-slate-200 rounded-lg transition"
                        title={t("templates.edit")}
                      >
                        <Edit2 size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteTemplate(tpl.id)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 bg-white border border-slate-200 rounded-lg transition"
                        title={t("templates.delete")}
                      >
                        <Trash2 size={13} />
                      </button>
                      <button
                        type="button"
                        disabled={isDeploying}
                        onClick={() => handleDeploy(tpl)}
                        className="bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-400 text-white px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 shadow-xs transition"
                      >
                        <ShoppingCart size={13} />
                        {t(
                          isDeploying
                            ? "templates.adding"
                            : "templates.addToList",
                        )}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {mode === "editor" && (
          <div className="space-y-3.5 overflow-y-auto flex-1">
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">
                {t("templates.name")}
              </label>
              <input
                type="text"
                placeholder={t("templates.namePlaceholder")}
                value={bundleTitle}
                onChange={(e) => setBundleTitle(e.target.value)}
                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold focus:outline-none focus:border-indigo-500"
              />
            </div>

            <form
              onSubmit={handleAddItemToDraft}
              className="bg-slate-50 p-2.5 rounded-xl border border-slate-200 flex gap-1.5 items-center"
            >
              <input
                type="text"
                placeholder={t("templates.itemPlaceholder")}
                value={newItemTitle}
                onChange={(e) => setNewItemTitle(e.target.value)}
                className="flex-1 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:border-indigo-500"
              />
              <select
                value={newItemCategory}
                onChange={(e) => setNewItemCategory(e.target.value)}
                className="bg-white border border-slate-200 rounded-lg px-2 py-1.5 text-xs text-slate-700"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {displayStored(cat, t)}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="bg-indigo-600 hover:bg-indigo-700 text-white px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 shrink-0"
              >
                <Plus size={13} /> {t("templates.add")}
              </button>
            </form>

            <div className="space-y-1.5 max-h-48 overflow-y-auto">
              {bundleItems.length === 0 ? (
                <p className="text-center text-xs text-slate-400 py-4 border border-dashed rounded-xl">
                  {t("templates.empty")}
                </p>
              ) : (
                bundleItems.map((it, idx) => (
                  <div
                    key={idx}
                    className="flex justify-between items-center bg-white border border-slate-200 px-3 py-1.5 rounded-lg text-xs"
                  >
                    <div>
                      <span className="font-bold text-slate-800">
                        {it.title}
                      </span>
                      <span className="text-[10px] text-slate-400 ms-2">
                        ({displayStored(it.category, t)})
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveItemFromDraft(idx)}
                      className="text-slate-400 hover:text-rose-600"
                    >
                      <X size={14} />
                    </button>
                  </div>
                ))
              )}
            </div>

            <div className="flex justify-between items-center pt-2 border-t">
              <button
                type="button"
                onClick={() => setMode("list")}
                className="bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs px-3.5 py-2 rounded-xl font-bold"
              >
                {t("templates.back")}
              </button>
              <button
                type="button"
                disabled={
                  isSaving || !bundleTitle.trim() || bundleItems.length === 0
                }
                onClick={handleSaveTemplate}
                className="bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white text-xs px-4 py-2 rounded-xl font-bold flex items-center gap-1"
              >
                <Check size={14} />
                {isSaving
                  ? t("templates.saving")
                  : t("templates.save", { count: bundleItems.length })}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
