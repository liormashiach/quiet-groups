import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Check,
  ChevronsUpDown,
  Maximize2,
  Minimize2,
  Search,
  X,
} from "lucide-react";
import { displayStored } from "../utils/storedText";

const GROUP_TYPE_EMOJI = {
  kindergarten: "🧸",
  building: "🏢",
  family: "🏠",
  general: "👥",
};

export default function GroupSwitcher({
  groups = [],
  activeGroup,
  onSelectGroup,
  isRTL,
  t,
}) {
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [query, setQuery] = useState("");
  const touchStartYRef = useRef(null);

  useEffect(() => {
    if (!open || typeof document === "undefined") return;

    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;

    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
    };
  }, [open]);

  const filteredGroups = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return groups;
    return groups.filter(
      (g) =>
        (g.name || "").toLowerCase().includes(q) ||
        (g.subtitle || "").toLowerCase().includes(q),
    );
  }, [groups, query]);

  if (!activeGroup || groups.length === 0) return null;

  function closeSheet() {
    setOpen(false);
    setExpanded(false);
    setQuery("");
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={t("groupSwitcher.ariaLabel")}
        className="w-full mt-2 bg-white text-indigo-950 rounded-2xl px-3.5 py-2.5 shadow-sm border border-indigo-200/80 flex items-center justify-between gap-2 hover:bg-indigo-50/70 transition"
      >
        <div className={`min-w-0 ${isRTL ? "text-right" : "text-left"}`}>
          <div className="flex items-center gap-1.5">
            <span className="text-sm shrink-0">
              {GROUP_TYPE_EMOJI[activeGroup.type] || "📁"}
            </span>
            <span className="font-extrabold text-sm truncate">
              {activeGroup.name}
            </span>
            <span
              className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold shrink-0 ${
                activeGroup.myRole === "admin"
                  ? "bg-amber-100 text-amber-800"
                  : "bg-indigo-100 text-indigo-700"
              }`}
            >
              {activeGroup.myRole === "admin"
                ? t("common.admin")
                : t("common.member")}
            </span>
          </div>
          {activeGroup.subtitle && (
            <div className="text-[11px] text-slate-500 truncate mt-0.5">
              {displayStored(activeGroup.subtitle, t)}
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0 text-indigo-600">
          <span className="text-[11px] font-bold bg-indigo-50 px-2 py-0.5 rounded-lg">
            {groups.length}
          </span>
          <ChevronsUpDown size={16} />
        </div>
      </button>

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-60 bg-black/55 flex items-end sm:items-center justify-center p-0 sm:p-4 overscroll-none"
            onClick={closeSheet}
          >
            <div
              dir={isRTL ? "rtl" : "ltr"}
              className={`w-full max-w-md bg-white text-slate-800 rounded-t-3xl sm:rounded-3xl p-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl space-y-2.5 flex flex-col min-h-0 transition-[height,max-height] duration-200 ${
                expanded ? "h-[92dvh] max-h-[92dvh]" : "max-h-[78dvh]"
              }`}
              onClick={(e) => e.stopPropagation()}
            >
              <div
                className="flex flex-col items-center gap-1.5 border-b pb-2.5 shrink-0"
                onTouchStart={(e) => {
                  touchStartYRef.current = e.touches[0].clientY;
                }}
                onTouchEnd={(e) => {
                  if (touchStartYRef.current === null) return;
                  const deltaY =
                    e.changedTouches[0].clientY - touchStartYRef.current;
                  if (deltaY < -40) setExpanded(true);
                  if (deltaY > 60) {
                    if (expanded) setExpanded(false);
                    else closeSheet();
                  }
                  touchStartYRef.current = null;
                }}
              >
                <span className="w-10 h-1 rounded-full bg-slate-300" />
                <div className="w-full flex items-center justify-between">
                  <div className="font-bold text-sm">
                    {t("groupSwitcher.title", { count: groups.length })}
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setExpanded((prev) => !prev)}
                      className="p-1.5 text-slate-500 hover:text-indigo-600 rounded-lg"
                      title={t(
                        expanded
                          ? "groupSwitcher.collapse"
                          : "groupSwitcher.expand",
                      )}
                    >
                      {expanded ? (
                        <Minimize2 size={16} />
                      ) : (
                        <Maximize2 size={16} />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={closeSheet}
                      className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
                    >
                      <X size={18} />
                    </button>
                  </div>
                </div>
              </div>

              {groups.length > 3 && (
                <div className="relative shrink-0">
                  <Search
                    size={14}
                    className={`absolute top-1/2 -translate-y-1/2 text-slate-400 ${
                      isRTL ? "right-3" : "left-3"
                    }`}
                  />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={t("groupSwitcher.searchPlaceholder")}
                    className={`w-full border border-slate-200 rounded-xl py-2 text-xs ${
                      isRTL ? "pr-8 pl-3" : "pl-8 pr-3"
                    }`}
                  />
                </div>
              )}

              <div
                className="space-y-1.5 flex-1 min-h-0 overflow-y-scroll overscroll-contain touch-pan-y pb-12"
                style={{
                  scrollbarWidth: "thin",
                  scrollbarColor: "#cbd5e1 transparent",
                  paddingInlineEnd: "0.25rem",
                }}
              >
                {filteredGroups.map((g) => {
                  const isSelected = g.id === activeGroup.id;
                  return (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => {
                        onSelectGroup(g);
                        closeSheet();
                      }}
                      className={`w-full px-3 py-2 rounded-xl border flex items-center justify-between gap-2 transition ${
                        isRTL ? "text-right" : "text-left"
                      } ${
                        isSelected
                          ? "bg-indigo-50 border-indigo-400"
                          : "bg-white border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs shrink-0">
                            {GROUP_TYPE_EMOJI[g.type] || "📁"}
                          </span>
                          <span className="font-bold text-xs text-slate-900 truncate">
                            {g.name}
                          </span>
                        </div>
                        {g.subtitle && (
                          <div className="text-[10px] text-slate-500 truncate mt-0.5">
                            {displayStored(g.subtitle, t)}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <span
                          className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${
                            g.myRole === "admin"
                              ? "bg-amber-100 text-amber-800"
                              : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {g.myRole === "admin"
                            ? t("common.admin")
                            : t("common.member")}
                        </span>
                        {isSelected && (
                          <Check size={14} className="text-indigo-600" />
                        )}
                      </div>
                    </button>
                  );
                })}

                {filteredGroups.length === 0 && (
                  <div className="text-center text-xs text-slate-400 py-6">
                    {t("groupSwitcher.noResults")}
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
