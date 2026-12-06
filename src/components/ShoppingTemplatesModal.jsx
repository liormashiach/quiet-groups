import React, { useState } from "react";
import {
  ChefHat,
  Plus,
  Trash2,
  X,
  ShoppingCart,
  Edit2,
  Check,
  PackagePlus,
} from "lucide-react";

const CATEGORIES = [
  "כללי",
  "מוצרי חלב וביצים",
  "פירות וירקות",
  "מזווה ושימורים",
  "בשר ודגים",
  "ניקיון ופארם",
  "ציוד ואירועים",
];

const DEFAULT_TEMPLATES = [
  {
    id: "preset-shabbat",
    title: "🛒 קניות שבת בסיסיות",
    items: [
      { title: "חלב 3%", category: "מוצרי חלב וביצים" },
      { title: "ביצים L", category: "מוצרי חלב וביצים" },
      { title: "לחם פרוס", category: "כללי" },
      { title: "גבינה לבנה", category: "מוצרי חלב וביצים" },
      { title: "עגבניות", category: "פירות וירקות" },
      { title: "מלפפונים", category: "פירות וירקות" },
    ],
  },
  {
    id: "preset-camping",
    title: "⛺ ציוד ואוכל לקמפינג",
    items: [
      { title: "פחמים ומדליק פחמים", category: "ציוד ואירועים" },
      { title: "כלים חד פעמיים", category: "ציוד ואירועים" },
      { title: "שישיית מים מינרליים", category: "מזווה ושימורים" },
      { title: "מרשמלו ושיפודים", category: "מזווה ושימורים" },
    ],
  },
];

export default function ShoppingTemplatesModal({
  isOpen,
  onClose,
  onDeployBundle,
}) {
  const [templates, setTemplates] = useState(() => {
    try {
      const saved = localStorage.getItem("family_app_bom_templates");
      return saved ? JSON.parse(saved) : DEFAULT_TEMPLATES;
    } catch {
      return DEFAULT_TEMPLATES;
    }
  });

  const [mode, setMode] = useState("list"); // 'list' | 'editor'
  const [editingId, setEditingId] = useState(null);
  const [bundleTitle, setBundleTitle] = useState("");
  const [bundleItems, setBundleItems] = useState([]);

  const [newItemTitle, setNewItemTitle] = useState("");
  const [newItemCategory, setNewItemCategory] = useState("כללי");
  const [isDeploying, setIsDeploying] = useState(false);

  if (!isOpen) return null;

  function persistTemplates(updated) {
    setTemplates(updated);
    localStorage.setItem("family_app_bom_templates", JSON.stringify(updated));
  }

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
    setBundleItems([...tpl.items]);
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

  function handleSaveTemplate() {
    if (!bundleTitle.trim() || bundleItems.length === 0) return;

    if (editingId) {
      const updated = templates.map((t) =>
        t.id === editingId
          ? { ...t, title: bundleTitle.trim(), items: bundleItems }
          : t,
      );
      persistTemplates(updated);
    } else {
      const newTpl = {
        id: `tpl-${Date.now()}`,
        title: bundleTitle.trim(),
        items: bundleItems,
      };
      persistTemplates([newTpl, ...templates]);
    }
    setMode("list");
  }

  function handleDeleteTemplate(id) {
    persistTemplates(templates.filter((t) => t.id !== id));
  }

  async function handleDeploy(tpl) {
    if (!tpl.items || tpl.items.length === 0) return;
    setIsDeploying(true);
    try {
      await onDeployBundle(tpl.items);
      onClose();
    } finally {
      setIsDeploying(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div
        className="bg-white rounded-2xl max-w-lg w-full p-5 space-y-4 shadow-xl border border-slate-100 max-h-[88vh] flex flex-col"
        dir="rtl"
      >
        <div className="flex justify-between items-center border-b pb-3 shrink-0">
          <div className="flex items-center gap-2">
            <ChefHat size={20} className="text-amber-600" />
            <h3 className="font-bold text-base text-slate-800">
              {mode === "list"
                ? "ערכות קנייה ומתכונים (BOM)"
                : editingId
                  ? "עריכת ערכת קנייה"
                  : "בניית ערכת קנייה חדשה"}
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
              <p className="text-xs text-slate-500">
                בחר ערכה לשיגור מיידי לרשימת הקניות, או צור ערכה משפחתית חדשה:
              </p>
              <button
                type="button"
                onClick={startCreateNew}
                className="bg-amber-500 hover:bg-amber-600 text-white text-xs px-3 py-1.5 rounded-xl font-bold flex items-center gap-1 shrink-0 shadow-xs transition"
              >
                <PackagePlus size={14} /> ערכה חדשה +
              </button>
            </div>

            <div className="space-y-2.5 overflow-y-auto flex-1 pr-0.5">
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
                        {tpl.items.length} פריטים
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 line-clamp-2">
                      {tpl.items.map((i) => i.title).join(" • ")}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => startEditTemplate(tpl)}
                      className="p-1.5 text-slate-400 hover:text-indigo-600 bg-white border border-slate-200 rounded-lg transition"
                      title="ערוך ערכה"
                    >
                      <Edit2 size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteTemplate(tpl.id)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 bg-white border border-slate-200 rounded-lg transition"
                      title="מחק ערכה"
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
                      {isDeploying ? "מוסיף..." : "הוסף לרשימה"}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        {mode === "editor" && (
          <div className="space-y-3.5 overflow-y-auto flex-1">
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">
                שם הערכה / המתכון / האירוע
              </label>
              <input
                type="text"
                placeholder="למשל: יום הולדת לארי, קמפינג, סופ״ש..."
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
                placeholder="שם פריט להוספה לערכה..."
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
                    {cat}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="bg-indigo-600 hover:bg-indigo-700 text-white px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 shrink-0"
              >
                <Plus size={13} /> הוסף
              </button>
            </form>

            <div className="space-y-1.5 max-h-48 overflow-y-auto">
              {bundleItems.length === 0 ? (
                <p className="text-center text-xs text-slate-400 py-4 border border-dashed rounded-xl">
                  עדיין לא נוספו פריטים לערכה זו.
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
                      <span className="text-[10px] text-slate-400 mr-2">
                        ({it.category})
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
                חזרה לרשימה
              </button>
              <button
                type="button"
                disabled={!bundleTitle.trim() || bundleItems.length === 0}
                onClick={handleSaveTemplate}
                className="bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white text-xs px-4 py-2 rounded-xl font-bold flex items-center gap-1"
              >
                <Check size={14} /> שמור ערכה ({bundleItems.length} פריטים)
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
