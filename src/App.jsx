import { useEffect, useState, useRef, useMemo } from "react";
import { supabase } from "./supabaseClient";
import {
  Megaphone,
  RefreshCw,
  Repeat,
  Calendar,
  Sparkles,
  Check,
  ChevronsUpDown,
  Search,
  Plus,
  Users,
  Trash2,
  FolderPlus,
  Bell,
  Clock,
  Archive,
  LogOut,
  Lock,
  KeyRound,
  Copy,
  UserPlus,
  BarChart2,
  Phone,
  Link2,
  UserCog,
  MailCheck,
  X,
  Share2,
  UserCheck,
  Wallet,
  Settings2,
  ShoppingCart,
  Utensils,
  Wrench,
} from "lucide-react";

import TasksView from "./components/TasksView";
import CollectionsView from "./components/CollectionsView";
import EventsView from "./components/EventsView";
import AnnouncementsView from "./components/AnnouncementsView";
import PollsView from "./components/PollsView";
import ExchangeView from "./components/ExchangeView";
import RecommendationsView from "./components/RecommendationsView";
import ContactsView from "./components/ContactsView";
import MaintenanceView from "./components/MaintenanceView";
import { shareToWhatsApp } from "./utils/whatsappShare";
import { buildIcsContent, getGoogleCalendarUrl } from "./utils/calendar";
import {
  formatEventDate,
  formatSentAt,
  formatShortDate,
  toLocalIso,
} from "./utils/date";
import {
  LOCATION_TBD,
  SUPPLIES_CATEGORY,
  displayStored,
  recipeNote,
  toStored,
} from "./utils/storedText";
import { DEFAULT_ROLE_BADGE, buildMemberLabel } from "./utils/memberLabel";
import { sendNotifications } from "./utils/notify";
import { isSamePerson, isTaskMine, upsertRow } from "./utils/people";
import { getPollOptionText, mergePollOptions } from "./utils/polls";
import { disablePush } from "./utils/push";
import { LanguageProvider, useLanguage } from "./i18n/LanguageContext";
import LanguageMenu from "./components/LanguageMenu";
import { isSupportedLang } from "./i18n/translate";
import { TRANSLATIONS } from "./i18n/translations";
import AttendanceView from "./components/AttendanceView";
import WeeklySummaryModal from "./components/WeeklySummaryModal";
import GroupSwitcher from "./components/GroupSwitcher";
import PushPrompt from "./components/PushPrompt";
import PushToggle from "./components/PushToggle";
import UnitPickerModal from "./components/UnitPickerModal";
import UnitsManagerModal from "./components/UnitsManagerModal";
import UnitsNotice from "./components/UnitsNotice";
import { useGroupUnits } from "./hooks/useGroupUnits";
import { useOnce } from "./hooks/useOnce";
import { useCollectionAmounts } from "./hooks/useCollectionAmounts";
import { findPaidEntry, owes } from "./utils/units";
import { findGroupByCode } from "./utils/groupCode";
import RotationsView from "./components/RotationsView";
import FormerDebts from "./components/FormerDebts";
import DifferentAmounts from "./components/DifferentAmounts";
import { sameAmounts, toDifferentAmounts } from "./utils/amounts";

// The bottom bar scrolls when the tabs don't fit; keeps the open one visible
function scrollTabIntoView(button) {
  button?.scrollIntoView({ block: "nearest", inline: "nearest" });
}

const GROUP_TYPE_EMOJI = {
  kindergarten: "🧸",
  building: "🏢",
  family: "🏠",
  general: "👥",
};

/* function GroupSwitcher({ groups, activeGroup, onSelectGroup, isRTL, t }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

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

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="החלף קבוצה"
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
              {activeGroup.subtitle}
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

      {open && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => {
            setOpen(false);
            setQuery("");
          }}
        >
          <div
            dir={isRTL ? "rtl" : "ltr"}
            className="w-full max-w-md bg-white text-slate-800 rounded-t-3xl sm:rounded-3xl p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-2xl space-y-3 max-h-[85dvh] flex flex-col min-h-0"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b pb-2.5 shrink-0">
              <div className="font-bold text-sm">
                מעבר בין קבוצות ({groups.length})
              </div>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  setQuery("");
                }}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X size={18} />
              </button>
            </div>

            {groups.length > 4 && (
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
                  placeholder="חיפוש קבוצה או תיאור..."
                  className={`w-full border border-slate-200 rounded-xl py-2 text-xs ${
                    isRTL ? "pr-8 pl-3" : "pl-8 pr-3"
                  }`}
                />
              </div>
            )}

            <div className="space-y-1.5 flex-1 min-h-0 overflow-y-auto overscroll-contain pr-0.5">
              {filteredGroups.map((g) => {
                const isSelected = g.id === activeGroup.id;
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => {
                      onSelectGroup(g);
                      setOpen(false);
                      setQuery("");
                    }}
                    className={`w-full p-3 rounded-2xl border flex items-center justify-between gap-2 transition ${
                      isRTL ? "text-right" : "text-left"
                    } ${
                      isSelected
                        ? "bg-indigo-50 border-indigo-400"
                        : "bg-white border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span>{GROUP_TYPE_EMOJI[g.type] || "📁"}</span>
                        <span className="font-bold text-sm text-slate-900 truncate">
                          {g.name}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 truncate mt-0.5">
                        {g.subtitle || "—"}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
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
                        <Check size={16} className="text-indigo-600" />
                      )}
                    </div>
                  </button>
                );
              })}

              {filteredGroups.length === 0 && (
                <div className="text-center text-xs text-slate-400 py-6">
                  לא נמצאו קבוצות תואמות
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
 */

function AppContent() {
  const { lang, setLang, isRTL, locale, t } = useLanguage();
  // True from a choice in the language menu until the choice is saved
  const langPickedRef = useRef(false);

  // --- Auth & Profile State ---
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authMode, setAuthMode] = useState("login"); // 'login' | 'signup' | 'forgot'
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [roleBadge, setRoleBadge] = useState("");
  const [authError, setAuthError] = useState("");
  const [authMessage, setAuthMessage] = useState("");
  const [showWeeklySummaryModal, setShowWeeklySummaryModal] = useState(false);

  // WhatsApp Share Prompt State
  const [sharePrompt, setSharePrompt] = useState(null);

  // Password Recovery Modal
  const [showResetPasswordModal, setShowResetPasswordModal] = useState(false);
  const [newPasswordInput, setNewPasswordInput] = useState("");

  // Edit Profile & Per-Group Membership Modal State
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [editProfileName, setEditProfileName] = useState("");
  const [editProfileBadge, setEditProfileBadge] = useState("");
  const [editUnitKey, setEditUnitKey] = useState("");
  const [showUnitsManager, setShowUnitsManager] = useState(false);
  const [unitPickerMember, setUnitPickerMember] = useState(null);
  const [editMemberRelation, setEditMemberRelation] = useState("");

  // --- App & Membership State ---
  const [groups, setGroups] = useState([]);
  const [activeGroup, setActiveGroup] = useState(null);
  const [activeTab, setActiveTab] = useState("announcements");
  const [loading, setLoading] = useState(true);
  const [showExpired, setShowExpired] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  // Group Members Modal & List State
  const [showMembersModal, setShowMembersModal] = useState(false);
  const [groupMembersList, setGroupMembersList] = useState([]);
  const [loadingMembers, setLoadingMembers] = useState(false);

  // Calendar Month Grid State
  const [selectedDateFilter, setSelectedDateFilter] = useState(null);

  // Join Group Modal
  const [showJoinModal, setShowJoinModal] = useState(false);
  const [joinCodeInput, setJoinCodeInput] = useState("");
  const [joinError, setJoinError] = useState("");

  // Data states
  const [announcements, setAnnouncements] = useState([]);
  const [exchangeItems, setExchangeItems] = useState([]);
  const [events, setEvents] = useState([]);
  const [recommendations, setRecommendations] = useState([]);
  const [polls, setPolls] = useState([]);
  const [pollVotes, setPollVotes] = useState([]); // one row per person per poll
  const [eventRsvps, setEventRsvps] = useState([]); // one row per person per event
  const [contacts, setContacts] = useState([]);
  const [collections, setCollections] = useState([]);
  const [tasks, setTasks] = useState([]);

  // Catalog / Autocomplete State
  const [filteredCatalogSuggestions, setFilteredCatalogSuggestions] = useState(
    [],
  );

  // Notifications state
  const [notifications, setNotifications] = useState([]);
  const [showNotifDropdown, setShowNotifDropdown] = useState(false);

  // Item Modal State
  const [showItemModal, setShowItemModal] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [formTitle, setFormTitle] = useState("");
  const [formCategory, setFormCategory] = useState("");
  const [formEventTime, setFormEventTime] = useState("10:00");
  const [formEndDate, setFormEndDate] = useState("");
  const [formDesc, setFormDesc] = useState("");
  const [formExtra, setFormExtra] = useState("");
  const [formExpiresAt, setFormExpiresAt] = useState("");
  const [pollOptionsText, setPollOptionsText] = useState("");
  const [formChecklist, setFormChecklist] = useState([]);
  const [newChecklistInput, setNewChecklistInput] = useState("");
  const [inlineItemInputs, setInlineItemInputs] = useState({});
  const [isSaving, setIsSaving] = useState(false);
  const { once, isBusy } = useOnce();
  const savingLockRef = useRef(false);
  const fetchSeqRef = useRef(0);
  const activeGroupIdRef = useRef(null);
  const lastLoadedGroupIdRef = useRef(null);
  const pendingDeepLinkRef = useRef(null); // { code, tab } from a shared link
  const productSearchSeqRef = useRef(0);

  useEffect(() => {
    activeGroupIdRef.current = activeGroup?.id || null;
  }, [activeGroup?.id]);

  // Recurring Collections State
  const [isRecurringCollection, setIsRecurringCollection] = useState(false);
  const [recurringMonthsCount, setRecurringMonthsCount] = useState("10");
  const [recurringBillingDay, setRecurringBillingDay] = useState("1");

  // Group Modal State
  const [showGroupModal, setShowGroupModal] = useState(false);
  const [editingGroup, setEditingGroup] = useState(null);
  const [groupName, setGroupName] = useState("");
  const [groupType, setGroupType] = useState("building");
  const [groupSubtitle, setGroupSubtitle] = useState("");
  const [groupEnabledTabs, setGroupEnabledTabs] = useState([
    "announcements",
    "exchange",
    "events",
    "polls",
    "collections",
    "recommendations",
    "contacts",
  ]);
  const [groupAdminOnlyTabs, setGroupAdminOnlyTabs] = useState([]);

  // Assets & Maintenance State
  const [assets, setAssets] = useState([]);
  const [showAssetModal, setShowAssetModal] = useState(false);
  const [editingAsset, setEditingAsset] = useState(null);
  const [formAssetName, setFormAssetName] = useState("");
  const [formAssetCategory, setFormAssetCategory] = useState("מוצרי חשמל");
  const [formAssetInterval, setFormAssetInterval] = useState("365");
  const [formAssetLastDate, setFormAssetLastDate] = useState("");
  const [formAssetNotes, setFormAssetNotes] = useState("");

  const myUserId = session?.user?.id || null;
  const currentMembership = groupMembersList.find(
    (m) => m.user_id === myUserId,
  );
  // Until the member list loads, use the membership that came with the group
  const userUnitKey =
    (currentMembership ? currentMembership.unit_key : activeGroup?.myUnitKey) ||
    "";
  const userRelation =
    (currentMembership
      ? currentMembership.member_relation
      : activeGroup?.myMemberRelation) ||
    profile?.role_badge ||
    "";

  const currentUser = profile
    ? buildMemberLabel({
        displayName: profile.display_name,
        unitKey: userUnitKey,
        relation: userRelation,
      })
    : "";
  const isGroupAdmin = activeGroup?.myRole === "admin";
  const unitData = useGroupUnits(activeGroup, groupMembersList, myUserId);
  // null: this group has no managed list, so the views group by unit_key
  const managedUnits =
    unitData.enabled && unitData.units.length > 0 ? unitData.units : null;
  const {
    amountOf,
    differentAmounts,
    reload: reloadAmounts,
  } = useCollectionAmounts(
    activeGroup?.id,
    managedUnits,
    collections,
    unitData.myUnits,
  );
  // The payment form: { unitId: text typed by the manager }
  const [formAmounts, setFormAmounts] = useState({});
  const [applyToFollowing, setApplyToFollowing] = useState(false);
  // Building groups: "resident" (whoever lives there) or "owner"
  const [formPayer, setFormPayer] = useState("resident");
  // Only the role a manager grants counts; the relation text is self-written
  const isStaffOrAdmin = isGroupAdmin;

  const ALL_TABS_CONFIG = [
    { id: "announcements", label: t("tabs.announcements"), icon: Megaphone },
    { id: "exchange", label: t("tabs.exchange"), icon: Repeat },
    { id: "supplies", label: t("tabs.supplies"), icon: ShoppingCart },
    { id: "events", label: t("tabs.events"), icon: Calendar },
    { id: "polls", label: t("tabs.polls"), icon: BarChart2 },
    { id: "collections", label: t("tabs.collections"), icon: Wallet },
    { id: "recommendations", label: t("tabs.recommendations"), icon: Sparkles },
    { id: "contacts", label: t("tabs.contacts"), icon: Phone },
    { id: "tasks", label: t("tabs.tasks"), icon: Check },
    { id: "rotations", label: t("tabs.rotations"), icon: RefreshCw },
    { id: "maintenance", label: t("tabs.maintenance"), icon: Wrench },
    { id: "attendance", label: t("tabs.attendance"), icon: UserCheck },
  ];

  const adminOnlyTabs = Array.isArray(activeGroup?.admin_only_tabs)
    ? activeGroup.admin_only_tabs
    : [];

  const activeGroupEnabledTabs = (() => {
    let tabs = activeGroup?.enabled_tabs;
    if (typeof tabs === "string") {
      try {
        tabs = JSON.parse(tabs);
      } catch {
        tabs = null;
      }
    }
    const resolvedTabs =
      Array.isArray(tabs) && tabs.length > 0
        ? tabs
        : ALL_TABS_CONFIG.map((tab) => tab.id);

    const typeFiltered =
      activeGroup?.type === "kindergarten"
        ? resolvedTabs
        : resolvedTabs.filter((id) => id !== "attendance");

    return isGroupAdmin
      ? typeFiltered
      : typeFiltered.filter((id) => !adminOnlyTabs.includes(id));
  })();

  const adminOnlyKey = JSON.stringify(adminOnlyTabs);
  const enabledTabsKey = JSON.stringify(activeGroupEnabledTabs);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const targetTab = params.get("tab");
    const targetGroup = params.get("group") || params.get("join");

    if (targetTab) {
      setActiveTab(targetTab);
    }
    if (targetGroup) {
      // Resolved in loadMyGroups, once we know which groups the user is in
      pendingDeepLinkRef.current = {
        code: targetGroup.trim().toUpperCase(),
        tab: targetTab,
      };
    }
    if (targetTab || targetGroup) {
      window.history.replaceState({}, "", window.location.pathname);
    }
  }, []);

  useEffect(() => {
    const groupId = activeGroup?.id;
    const userId = session?.user?.id;
    if (!groupId || !userId) return;

    const isGroupSwitch = lastLoadedGroupIdRef.current !== groupId;
    lastLoadedGroupIdRef.current = groupId;
    activeGroupIdRef.current = groupId;

    if (isGroupSwitch) {
      setSelectedDateFilter(null);
      setGroupMembersList([]);
      fetchGroupData(groupId);
    }

    loadGroupMembers(groupId);
  }, [activeGroup?.id, session?.user?.id]);

  useEffect(() => {
    setNotifications([]);
    if (activeGroup?.id && myUserId) {
      fetchNotifications(activeGroup.id, myUserId);
    }
  }, [activeGroup?.id, myUserId]);

  // A tapped push notification opens its group and tab without reloading
  useEffect(() => {
    if (!("serviceWorker" in navigator) || !myUserId) return;
    const onMessage = (event) => {
      if (event.data?.type !== "open-link") return;
      const params = new URL(event.data.url, window.location.origin)
        .searchParams;
      const target = findGroupByCode(groups, params.get("join"));
      if (!target) return;
      setActiveGroup(target);
      if (params.get("tab")) setActiveTab(params.get("tab"));
    };
    navigator.serviceWorker.addEventListener("message", onMessage);
    return () =>
      navigator.serviceWorker.removeEventListener("message", onMessage);
  }, [myUserId, groups]);

  useEffect(() => {
    if (!activeGroup?.id) return;
    setActiveTab((prevTab) =>
      activeGroupEnabledTabs.includes(prevTab)
        ? prevTab
        : activeGroupEnabledTabs[0] || "announcements",
    );
  }, [activeGroup?.id, isGroupAdmin, adminOnlyKey, enabledTabsKey]);

  function addMonthsKeepDay(isoDateStr, monthsToAdd) {
    const base = isoDateStr ? new Date(`${isoDateStr}T00:00:00`) : new Date();
    const targetYear = base.getFullYear();
    const targetMonth = base.getMonth() + monthsToAdd;
    const originalDay = base.getDate();

    const lastDayOfTargetMonth = new Date(
      targetYear,
      targetMonth + 1,
      0,
    ).getDate();
    const safeDay = Math.min(originalDay, lastDayOfTargetMonth);

    const result = new Date(targetYear, targetMonth, safeDay);
    const yyyy = result.getFullYear();
    const mm = String(result.getMonth() + 1).padStart(2, "0");
    const dd = String(result.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
  }

  function getGroupLabels(type) {
    const langLabels =
      TRANSLATIONS[lang]?.groupLabels || TRANSLATIONS.he.groupLabels;
    const emojiByType = {
      family: "🛒",
      kindergarten: "🧸",
      general: "📦",
      building: "🎁",
    };
    const resolvedType = langLabels[type] ? type : "building";
    return {
      ...langLabels[resolvedType],
      exchangeEmoji: emojiByType[resolvedType] || "🎁",
    };
  }

  const labels = getGroupLabels(activeGroup?.type);

  function canManage(ownerName, ownerId) {
    if (!currentUser) return false;
    return (
      isGroupAdmin || isSamePerson(ownerId, ownerName, myUserId, currentUser)
    );
  }

  function getDefaultTabsForGroupType(type) {
    if (type === "kindergarten") {
      return [
        "announcements",
        "attendance",
        "exchange",
        "supplies",
        "events",
        "polls",
        "collections",
        "contacts",
        "tasks",
      ];
    }
    if (type === "family") {
      return [
        "announcements",
        "exchange",
        "events",
        "polls",
        "collections",
        "recommendations",
        "tasks",
        "maintenance",
      ];
    }
    if (type === "building") {
      return [
        "announcements",
        "exchange",
        "events",
        "polls",
        "collections",
        "recommendations",
        "contacts",
        "maintenance",
      ];
    }
    return ALL_TABS_CONFIG.map((tab) => tab.id);
  }

  function handleGroupTypeChange(newType) {
    setGroupType(newType);
    if (!editingGroup) {
      setGroupEnabledTabs(getDefaultTabsForGroupType(newType));
    } else if (newType !== "kindergarten") {
      setGroupEnabledTabs((prev) => prev.filter((id) => id !== "attendance"));
    }
  }

  async function handleGoogleLogin() {
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: window.location.origin,
      },
    });
    if (error) setAuthError(error.message);
  }

  function getTabBadgeCount(tabId) {
    if (tabId === "tasks") {
      if (!profile && !currentUser) return 0;

      return tasks.filter((task) => {
        const status = (task.status || "").toLowerCase();
        const isDone = status === "done" || status === "completed";
        if (isDone) return false;

        return isTaskMine(task, myUserId, currentUser, profile?.display_name);
      }).length;
    }

    return 0;
  }

  async function searchRealProducts(queryText) {
    const searchId = ++productSearchSeqRef.current;
    const clean = queryText.trim();
    if (clean.length < 2) {
      setFilteredCatalogSuggestions([]);
      return;
    }
    const { data } = await supabase
      .from("product_prices")
      .select("barcode, product_name, chain_name, price")
      .ilike("product_name", `%${clean}%`)
      .order("price", { ascending: true })
      .limit(30);

    if (!data || searchId !== productSearchSeqRef.current) return;
    const grouped = {};
    data.forEach((row) => {
      if (!grouped[row.product_name]) {
        grouped[row.product_name] = {
          name: row.product_name,
          cheapestPrice: row.price,
          cheapestChain: row.chain_name,
          allOffers: [],
        };
      }
      grouped[row.product_name].allOffers.push({
        chain: row.chain_name,
        price: row.price,
      });
    });
    setFilteredCatalogSuggestions(Object.values(grouped).slice(0, 6));
  }

  async function fetchGroupData(groupId) {
    if (!groupId) {
      setLoading(false);
      return;
    }

    const requestId = ++fetchSeqRef.current;
    activeGroupIdRef.current = groupId;

    setAnnouncements([]);
    setExchangeItems([]);
    setEvents([]);
    setRecommendations([]);
    setPolls([]);
    setPollVotes([]);
    setEventRsvps([]);
    setContacts([]);
    setCollections([]);
    setTasks([]);
    setAssets([]);
    setLoading(true);

    try {
      const results = await Promise.allSettled([
        supabase
          .from("announcements")
          .select("*")
          .eq("group_id", groupId)
          .order("created_at", { ascending: false }),
        supabase
          .from("exchange_items")
          .select("*")
          .eq("group_id", groupId)
          .order("created_at", { ascending: false }),
        supabase
          .from("events")
          .select("*")
          .eq("group_id", groupId)
          .order("event_date", { ascending: true })
          .order("event_time", { ascending: true }),
        supabase
          .from("recommendations")
          .select("*")
          .eq("group_id", groupId)
          .order("created_at", { ascending: false }),
        supabase
          .from("polls")
          .select("*")
          .eq("group_id", groupId)
          .order("created_at", { ascending: false }),
        supabase
          .from("contacts")
          .select("*")
          .eq("group_id", groupId)
          .order("created_at", { ascending: true }),
        supabase
          .from("collections")
          .select("*")
          .eq("group_id", groupId)
          .order("created_at", { ascending: false }),
        supabase
          .from("tasks")
          .select("*")
          .eq("group_id", groupId)
          .order("created_at", { ascending: false }),
        supabase
          .from("assets")
          .select("*")
          .eq("group_id", groupId)
          .order("created_at", { ascending: false }),
        supabase
          .from("poll_votes")
          .select("*")
          .eq("group_id", groupId)
          .order("id", { ascending: true }),
        supabase
          .from("event_rsvps")
          .select("*")
          .eq("group_id", groupId)
          .order("id", { ascending: true }),
      ]);

      if (
        requestId !== fetchSeqRef.current ||
        activeGroupIdRef.current !== groupId
      ) {
        return;
      }

      const pickData = (idx) =>
        results[idx]?.status === "fulfilled"
          ? results[idx].value?.data || []
          : [];

      setAnnouncements(pickData(0));
      setExchangeItems(pickData(1));
      setEvents(pickData(2));
      setRecommendations(pickData(3));
      setPolls(pickData(4));
      setContacts(pickData(5));
      setCollections(pickData(6));
      setTasks(pickData(7));
      setAssets(pickData(8));
      setPollVotes(pickData(9));
      setEventRsvps(pickData(10));
    } finally {
      if (requestId === fetchSeqRef.current) {
        setLoading(false);
      }
    }
  }

  function openCreateAssetModal() {
    setEditingAsset(null);
    setFormAssetName("");
    setFormAssetCategory("מוצרי חשמל");
    setFormAssetInterval("365");
    setFormAssetLastDate(toLocalIso());
    setFormAssetNotes("");
    setShowAssetModal(true);
  }

  function openEditAssetModal(asset) {
    setEditingAsset(asset);
    setFormAssetName(asset.name || "");
    setFormAssetCategory(asset.category || "מוצרי חשמל");
    setFormAssetInterval(String(asset.interval_days || 365));
    setFormAssetLastDate(asset.last_service_date || "");
    setFormAssetNotes(asset.notes || "");
    setShowAssetModal(true);
  }

  async function handleSaveAsset(e) {
    e.preventDefault();
    if (!formAssetName.trim() || !activeGroup) return;

    const payload = {
      group_id: activeGroup.id,
      name: formAssetName.trim(),
      category: formAssetCategory,
      interval_days: parseInt(formAssetInterval, 10) || 365,
      last_service_date: formAssetLastDate || null,
      notes: formAssetNotes.trim(),
    };

    if (editingAsset) {
      const { error } = await supabase
        .from("assets")
        .update(payload)
        .eq("id", editingAsset.id);
      if (error) {
        alert(t("errors.save", { error: error.message }));
        return;
      }
      setAssets((prev) =>
        prev.map((a) => (a.id === editingAsset.id ? { ...a, ...payload } : a)),
      );
    } else {
      const { data, error } = await supabase
        .from("assets")
        .insert(payload)
        .select()
        .single();

      if (error) {
        alert(t("errors.save", { error: error.message }));
        return;
      }
      if (data) {
        setAssets((prev) => [data, ...prev]);
      }
    }
    setShowAssetModal(false);
  }

  async function handleDeleteAsset(id) {
    if (!window.confirm(t("confirm.deleteAsset"))) return;
    setAssets((prev) => prev.filter((a) => a.id !== id));
    await supabase.from("assets").delete().eq("id", id);
  }

  async function handleMarkServicedToday(asset) {
    if (!asset?.id) return;
    const todayIso = toLocalIso();

    const { data, error } = await supabase
      .from("assets")
      .update({ last_service_date: todayIso })
      .eq("id", asset.id)
      .select()
      .single();

    if (!error && data) {
      setAssets((prev) =>
        prev.map((item) => (item.id === asset.id ? data : item)),
      );
    } else {
      alert(t("errors.update"));
    }
  }

  async function convertPollOptionToEvent(poll, winningOptionText) {
    if (!activeGroup) return;

    const targetDate = poll.expires_at
      ? poll.expires_at.split("T")[0]
      : toLocalIso();

    const newEventPayload = {
      group_id: activeGroup.id,
      title: `${poll.question}: ${winningOptionText}`,
      event_date: targetDate,
      end_date: targetDate,
      event_time: "19:00",
      date_str: formatHebrewDate(targetDate, "19:00"),
      description: t("messages.fromPoll", { question: poll.question }),
      location: LOCATION_TBD,
      checklist: [],
      organizer: currentUser,
      rsvps: { going: [], maybe: [], declined: [] },
    };

    const { data, error } = await supabase
      .from("events")
      .insert(newEventPayload)
      .select()
      .single();

    if (!error && data) {
      // Realtime may already have delivered this row
      setEvents((prev) => [...prev.filter((ev) => ev.id !== data.id), data]);
      await saveRsvp(data, "going");
      alert(
        t("messages.pollConverted", { date: formatHebrewDate(targetDate) }),
      );
      setActiveTab("events");
    } else {
      alert(t("errors.convertPoll", { error: error?.message || "" }));
    }
  }

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      if (session?.user) fetchUserProfile(session.user);
      else setAuthLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY") {
        setShowResetPasswordModal(true);
      }
      setSession(session);
      if (session?.user) fetchUserProfile(session.user);
      else {
        setProfile(null);
        setGroups([]);
        setActiveGroup(null);
        setGroupMembersList([]);
        lastLoadedGroupIdRef.current = null;
        setAuthLoading(false);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  async function fetchUserProfile(user) {
    const loadProfile = () =>
      supabase.from("profiles").select("*").eq("id", user.id).maybeSingle();

    let { data: userProfile, error } = await loadProfile();

    if (!userProfile && !error) {
      const meta = user.user_metadata || {};
      const { data: created } = await supabase
        .from("profiles")
        .insert({
          id: user.id,
          display_name:
            meta.display_name || meta.full_name || user.email?.split("@")[0],
          role_badge: meta.role_badge || DEFAULT_ROLE_BADGE,
        })
        .select()
        .maybeSingle();
      // The insert fails if a parallel auth event already created the profile
      userProfile = created || (await loadProfile()).data;
    }

    if (userProfile) setProfile(userProfile);
    setAuthLoading(false);
  }

  // The language is saved in the profile, so that notifications from others
  // arrive in it. A choice just made here wins; otherwise the profile decides,
  // which also carries the language over to a new phone.
  useEffect(() => {
    if (!profile?.id) return;
    if (profile.language === lang) {
      langPickedRef.current = false;
      return;
    }
    if (!langPickedRef.current && isSupportedLang(profile.language)) {
      setLang(profile.language);
      return;
    }
    supabase
      .from("profiles")
      .update({ language: lang })
      .eq("id", profile.id)
      .then(({ error }) => {
        if (error) console.warn("language:", error.message);
        else setProfile((prev) => prev && { ...prev, language: lang });
      });
  }, [profile?.id, profile?.language, lang]);

  function pickLang(nextLang) {
    langPickedRef.current = true;
    setLang(nextLang);
  }

  async function handleAuthSubmit(e) {
    e.preventDefault();
    setAuthError("");
    setAuthMessage("");
    setAuthLoading(true);

    if (authMode === "forgot") {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: window.location.origin,
      });
      if (error) setAuthError(error.message);
      else setAuthMessage(t("auth.resetSent"));
      setAuthLoading(false);
      return;
    }

    if (authMode === "signup") {
      // The profile row is created from this metadata in fetchUserProfile
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            display_name: displayName.trim() || email.split("@")[0],
            role_badge: roleBadge.trim() || DEFAULT_ROLE_BADGE,
          },
        },
      });
      if (error) setAuthError(error.message);
      else if (!data?.session) setAuthMessage(t("auth.confirmSent"));
    } else {
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      if (error) setAuthError(t("auth.invalidCredentials"));
    }
    setAuthLoading(false);
  }

  async function handleUpdateNewPassword(e) {
    e.preventDefault();
    if (newPasswordInput.length < 6) return;
    const { error } = await supabase.auth.updateUser({
      password: newPasswordInput,
    });
    if (error) {
      alert(t("errors.password", { error: error.message }));
    } else {
      alert(t("messages.passwordUpdated"));
      setNewPasswordInput("");
      setShowResetPasswordModal(false);
    }
  }

  async function handleLogout() {
    // Otherwise this device would keep getting this person's notifications
    try {
      await disablePush();
    } catch (err) {
      console.warn("push off:", err);
    }
    await supabase.auth.signOut();
  }

  function openProfileModal() {
    if (!profile) return;
    setEditProfileName(profile.display_name || "");
    setEditProfileBadge(profile.role_badge || "");
    const membership = groupMembersList.find(
      (m) => m.user_id === session?.user?.id,
    );
    setEditUnitKey(membership?.unit_key || "");
    setEditMemberRelation(membership?.member_relation || "");
    setShowProfileModal(true);
  }

  async function handleSaveProfile(e) {
    e.preventDefault();
    if (!profile || !editProfileName.trim()) return;

    await supabase
      .from("profiles")
      .update({
        display_name: editProfileName.trim(),
        role_badge: editProfileBadge.trim(),
      })
      .eq("id", profile.id);

    if (activeGroup && session?.user) {
      await supabase
        .from("group_members")
        .update({
          member_relation: editMemberRelation.trim(),
          // With a managed list, the unit is chosen and not typed
          ...(unitData.enabled ? {} : { unit_key: editUnitKey.trim() }),
        })
        .eq("group_id", activeGroup.id)
        .eq("user_id", session.user.id);

      await loadGroupMembers(activeGroup.id);
    }

    const { data: updatedProf } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", profile.id)
      .single();
    if (updatedProf) setProfile(updatedProf);

    setShowProfileModal(false);
  }

  useEffect(() => {
    if (session?.user) loadMyGroups(session.user.id);
  }, [session?.user?.id]);

  async function loadMyGroups(userId, joinedCode = null) {
    setLoading(true);
    const [{ data }, { data: oldCodes }] = await Promise.all([
      supabase
        .from("group_members")
        .select("role, unit_key, member_relation, groups(*)")
        .eq("user_id", userId)
        .order("joined_at", { ascending: true }),
      supabase.from("old_invite_codes").select("code, group_id"),
    ]);

    if (data && data.length > 0) {
      const formatted = data
        .filter((row) => row.groups)
        .map((row) => {
          const group = row.groups;
          let tabs = group.enabled_tabs;
          if (typeof tabs === "string") {
            try {
              tabs = JSON.parse(tabs);
            } catch {
              tabs = null;
            }
          }

          let adminOnlyTabs = group.admin_only_tabs;
          if (typeof adminOnlyTabs === "string") {
            try {
              adminOnlyTabs = JSON.parse(adminOnlyTabs);
            } catch {
              adminOnlyTabs = [];
            }
          }

          return {
            ...group,
            enabled_tabs: Array.isArray(tabs)
              ? tabs
              : ALL_TABS_CONFIG.map((tab) => tab.id),
            admin_only_tabs: Array.isArray(adminOnlyTabs) ? adminOnlyTabs : [],
            oldCodes: (oldCodes || [])
              .filter((c) => c.group_id === group.id)
              .map((c) => c.code),
            myRole: row.role,
            myUnitKey: row.unit_key,
            myMemberRelation: row.member_relation,
          };
        });
      const deepLink = pendingDeepLinkRef.current;
      const targetCode = joinedCode || deepLink?.code;
      const target = findGroupByCode(formatted, targetCode);

      setGroups(formatted);
      setActiveGroup(
        (prev) =>
          target || formatted.find((g) => g.id === prev?.id) || formatted[0],
      );
      if (target && findGroupByCode([target], deepLink?.code)) {
        if (deepLink.tab) setActiveTab(deepLink.tab);
        pendingDeepLinkRef.current = null;
      }
    } else {
      setGroups([]);
      setActiveGroup(null);
    }
    // Shared link to a group the user has not joined yet
    if (pendingDeepLinkRef.current) {
      setJoinCodeInput(pendingDeepLinkRef.current.code);
      setShowJoinModal(true);
    }
    setLoading(false);
  }

  async function loadGroupMembers(groupId, requestId = null) {
    if (!groupId) return;
    setLoadingMembers(true);
    const { data, error } = await supabase
      .from("group_members")
      .select(
        "id, user_id, role, unit_key, member_relation, joined_at, profiles(display_name, role_badge)",
      )
      .eq("group_id", groupId)
      .order("joined_at", { ascending: true });

    if (
      activeGroupIdRef.current !== groupId ||
      (requestId !== null && requestId !== fetchSeqRef.current)
    ) {
      return;
    }

    if (!error && data) {
      setGroupMembersList(data);
    } else {
      const { data: rawMembers } = await supabase
        .from("group_members")
        .select("*")
        .eq("group_id", groupId);
      if (activeGroupIdRef.current === groupId) {
        setGroupMembersList(rawMembers || []);
      }
    }
    setLoadingMembers(false);
  }

  function openMyUnitPicker() {
    if (currentMembership) setUnitPickerMember(currentMembership);
  }

  async function refreshUnits() {
    await Promise.all([unitData.reload(), loadGroupMembers(activeGroup.id)]);
  }

  function groupManagerIds() {
    return groupMembersList
      .filter((m) => m.role === "admin")
      .map((m) => m.user_id);
  }

  async function handleUnitRole(unit, userId, role) {
    const { error } = await supabase.rpc("set_unit_role", {
      p_unit: unit.id,
      p_user: userId,
      p_role: role,
    });
    if (error) {
      alert(t("units.saveFailed"));
      return;
    }
    // The role decides which payments this person can see
    await reloadPaymentsAndUnits();
    if (userId === myUserId && !isGroupAdmin) {
      await notifyMembers(
        groupManagerIds(),
        ({ t: tr }) =>
          tr(`role_${role}`, {
            name: profile?.display_name,
            unit: unit.unitName,
          }),
        { kind: "info" },
      );
    }
  }

  async function handleUnitsPicked(chosen) {
    const isSelf = unitPickerMember.user_id === myUserId;
    setUnitPickerMember(null);
    await reloadPaymentsAndUnits();
    if (isSelf && chosen.length > 0) {
      await notifyMembers(
        groupManagerIds(),
        ({ t }) =>
          t("unitChosen", {
            name: profile?.display_name,
            units: chosen.map((u) => u.unitName).join(", "),
          }),
        { kind: "info" },
      );
    }
  }

  async function handleUnitRequested(name) {
    setUnitPickerMember(null);
    await unitData.reload();
    await notifyMembers(groupManagerIds(), ({ t }) =>
      t("unitRequested", { name: profile?.display_name, unit: name }),
    );
  }

  async function openGroupMembersModal() {
    if (!activeGroup) return;
    setShowMembersModal(true);
    await loadGroupMembers(activeGroup.id);
  }

  async function toggleMemberRole(memberRow) {
    const nextRole = memberRow.role === "admin" ? "member" : "admin";
    setGroupMembersList((prev) =>
      prev.map((m) => (m.id === memberRow.id ? { ...m, role: nextRole } : m)),
    );
    await supabase
      .from("group_members")
      .update({ role: nextRole })
      .eq("id", memberRow.id);
  }

  async function removeMemberFromGroup(memberRow) {
    const memberName = memberRow.profiles?.display_name || t("common.user");
    if (!window.confirm(t("confirm.removeMember", { name: memberName })))
      return;

    setGroupMembersList((prev) => prev.filter((m) => m.id !== memberRow.id));
    await supabase.from("group_members").delete().eq("id", memberRow.id);
  }

  async function handleJoinByCode(e) {
    e.preventDefault();
    setJoinError("");
    const cleanCode = joinCodeInput.trim().toUpperCase();
    if (!cleanCode || !session?.user) return;

    const { data: groupId, error: rpcErr } = await supabase.rpc(
      "join_group_by_code",
      { p_code: cleanCode },
    );

    if (rpcErr || !groupId) {
      setJoinError(t("errors.joinCode"));
      return;
    }

    await loadMyGroups(session.user.id, cleanCode);
    pendingDeepLinkRef.current = null;
    setShowJoinModal(false);
    setJoinCodeInput("");
    if (window.location.search.includes("join=")) {
      window.history.replaceState({}, "", window.location.pathname);
    }
  }

  function copyInviteCode() {
    if (!activeGroup?.invite_code) return;
    navigator.clipboard.writeText(activeGroup.invite_code);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  }

  function getInviteText(code) {
    return t("messages.invite", {
      group: activeGroup.name,
      code,
      url: `${window.location.origin}/?join=${code}`,
    });
  }

  // Returns the new code, or null if it wasn't replaced
  async function replaceInviteCode() {
    const group = activeGroup;
    const { data: code, error } = await supabase.rpc("replace_invite_code", {
      p_group: group.id,
    });
    if (error || !code) return null;
    const withCode = (g) =>
      g?.id === group.id
        ? {
            ...g,
            invite_code: code,
            oldCodes: [...(g.oldCodes || []), group.invite_code],
          }
        : g;
    setGroups((prev) => prev.map(withCode));
    setActiveGroup(withCode);
    setEditingGroup(withCode);
    return code;
  }

  async function handleReplaceCode() {
    if (!window.confirm(t("inviteCode.confirm"))) return;
    const code = await replaceInviteCode();
    alert(code ? t("inviteCode.done", { code }) : t("errors.update"));
  }

  async function reloadPaymentsAndUnits() {
    const { data } = await supabase
      .from("collections")
      .select("*")
      .eq("group_id", activeGroup.id)
      .order("created_at", { ascending: false });
    if (data && activeGroupIdRef.current === activeGroup.id) {
      setCollections(data);
    }
    await refreshUnits();
  }

  function shareInviteWhatsApp() {
    if (!activeGroup?.invite_code) return;
    const text = getInviteText(activeGroup.invite_code);
    window.open(
      `https://wa.me/?text=${encodeURIComponent(text)}`,
      "_blank",
      "noopener,noreferrer",
    );
  }

  async function toggleExchangeStatus(item, price = null, store = null) {
    const currentStatus = (item.status || "").toLowerCase();
    const isTaken =
      currentStatus === "taken" ||
      currentStatus === "claimed" ||
      currentStatus === "reserved" ||
      Boolean(item.reserved_by);

    const numericPrice =
      price !== null && price !== "" && !Number.isNaN(Number(price))
        ? Number(price)
        : null;

    const updatedFields = isTaken
      ? {
          status: "AVAILABLE",
          reserved_by: null,
          reserved_by_id: null,
          price: null,
          store: null,
        }
      : {
          status: "RESERVED",
          reserved_by: currentUser,
          reserved_by_id: myUserId,
          price: numericPrice,
          store: store || null,
        };

    setExchangeItems((prev) =>
      prev.map((i) => (i.id === item.id ? { ...i, ...updatedFields } : i)),
    );

    const { error } = await supabase
      .from("exchange_items")
      .update(updatedFields)
      .eq("id", item.id);

    if (error) {
      console.error("שגיאה בעדכון סטטוס פריט ב-DB:", error.message);
    }
  }

  async function handleToggleReaction(table, item, emoji) {
    if (!currentUser || !item?.id) return;

    const currentReactions =
      item.reactions && typeof item.reactions === "object"
        ? item.reactions
        : {};
    const usersForEmoji = Array.isArray(currentReactions[emoji])
      ? currentReactions[emoji]
      : [];

    const alreadyReacted = usersForEmoji.includes(currentUser);
    const nextUsers = alreadyReacted
      ? usersForEmoji.filter((u) => u !== currentUser)
      : [...usersForEmoji, currentUser];

    const updatedReactions = {
      ...currentReactions,
      [emoji]: nextUsers,
    };

    if (nextUsers.length === 0) {
      delete updatedReactions[emoji];
    }

    if (table === "announcements") {
      setAnnouncements((prev) =>
        prev.map((a) =>
          a.id === item.id ? { ...a, reactions: updatedReactions } : a,
        ),
      );
    } else if (table === "events") {
      setEvents((prev) =>
        prev.map((ev) =>
          ev.id === item.id ? { ...ev, reactions: updatedReactions } : ev,
        ),
      );
    }

    const { error } = await supabase
      .from(table)
      .update({ reactions: updatedReactions })
      .eq("id", item.id);

    if (error) {
      console.error("שגיאה בעדכון ריאקציה:", error.message);
    }
  }

  useEffect(() => {
    if (!activeGroup?.id) return;

    const tasksChannel = supabase
      .channel(`realtime-tasks-${activeGroup.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "tasks",
          filter: `group_id=eq.${activeGroup.id}`,
        },
        (payload) => {
          if (payload.eventType === "INSERT" && payload.new?.id) {
            setTasks((prev) =>
              prev.some((taskItem) => taskItem.id === payload.new.id)
                ? prev
                : [payload.new, ...prev],
            );
          } else if (payload.eventType === "UPDATE" && payload.new?.id) {
            setTasks((prev) =>
              prev.map((taskItem) =>
                taskItem.id === payload.new.id ? payload.new : taskItem,
              ),
            );
          } else if (payload.eventType === "DELETE" && payload.old?.id) {
            setTasks((prev) =>
              prev.filter((taskItem) => taskItem.id !== payload.old.id),
            );
          }
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(tasksChannel);
    };
  }, [activeGroup?.id]);

  useEffect(() => {
    if (!activeGroup?.id) return;

    const collectionsChannel = supabase
      .channel(`realtime-collections-${activeGroup.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "collections",
          filter: `group_id=eq.${activeGroup.id}`,
        },
        (payload) => {
          if (payload.eventType === "INSERT" && payload.new?.id) {
            setCollections((prev) =>
              prev.some((c) => c.id === payload.new.id)
                ? prev
                : [payload.new, ...prev],
            );
          } else if (payload.eventType === "UPDATE" && payload.new?.id) {
            setCollections((prev) =>
              prev.map((c) => (c.id === payload.new.id ? payload.new : c)),
            );
          } else if (payload.eventType === "DELETE" && payload.old?.id) {
            setCollections((prev) =>
              prev.filter((c) => c.id !== payload.old.id),
            );
          }
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(collectionsChannel);
    };
  }, [activeGroup?.id]);

  useEffect(() => {
    if (!activeGroup?.id) return;

    const announcementsChannel = supabase
      .channel(`realtime-announcements-${activeGroup.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "announcements",
          filter: `group_id=eq.${activeGroup.id}`,
        },
        (payload) => {
          if (payload.eventType === "INSERT" && payload.new?.id) {
            setAnnouncements((prev) =>
              prev.some((a) => a.id === payload.new.id)
                ? prev
                : [payload.new, ...prev],
            );
          } else if (payload.eventType === "UPDATE" && payload.new?.id) {
            setAnnouncements((prev) =>
              prev.map((a) => (a.id === payload.new.id ? payload.new : a)),
            );
          } else if (payload.eventType === "DELETE" && payload.old?.id) {
            setAnnouncements((prev) =>
              prev.filter((a) => a.id !== payload.old.id),
            );
          }
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(announcementsChannel);
    };
  }, [activeGroup?.id]);

  useEffect(() => {
    if (!activeGroup?.id) return;

    const exchangeChannel = supabase
      .channel(`realtime-exchange-${activeGroup.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "exchange_items",
          filter: `group_id=eq.${activeGroup.id}`,
        },
        (payload) => {
          if (payload.eventType === "INSERT" && payload.new?.id) {
            setExchangeItems((prev) =>
              prev.some((item) => item.id === payload.new.id)
                ? prev
                : [payload.new, ...prev],
            );
          } else if (payload.eventType === "UPDATE" && payload.new?.id) {
            setExchangeItems((prev) =>
              prev.map((item) =>
                item.id === payload.new.id ? payload.new : item,
              ),
            );
          } else if (payload.eventType === "DELETE" && payload.old?.id) {
            setExchangeItems((prev) =>
              prev.filter((item) => item.id !== payload.old.id),
            );
          }
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(exchangeChannel);
    };
  }, [activeGroup?.id]);

  useEffect(() => {
    const groupId = activeGroup?.id;
    if (!groupId || !session?.user?.id) return;

    const channel = supabase
      .channel(`realtime-notifs-${groupId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "notifications",
          filter: `group_id=eq.${groupId}`,
        },
        (payload) => {
          if (
            payload.new.group_id === activeGroupIdRef.current &&
            payload.new.recipient_user_id === myUserId
          ) {
            setNotifications((prev) =>
              prev.some((n) => n.id === payload.new.id)
                ? prev
                : [payload.new, ...prev],
            );
          }
        },
      )
      // Its task, event or payment was deleted. Only the id arrives here, and
      // Supabase can't filter deletions by group.
      .on(
        "postgres_changes",
        { event: "DELETE", schema: "public", table: "notifications" },
        (payload) =>
          setNotifications((prev) =>
            prev.some((n) => n.id === payload.old.id)
              ? prev.filter((n) => n.id !== payload.old.id)
              : prev,
          ),
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [activeGroup?.id, session?.user?.id]);

  useEffect(() => {
    const groupId = activeGroup?.id;
    if (!groupId) return;

    const sortEvents = (list) =>
      [...list].sort((a, b) =>
        `${a.event_date || ""}${a.event_time || ""}`.localeCompare(
          `${b.event_date || ""}${b.event_time || ""}`,
        ),
      );

    const eventsChannel = supabase
      .channel(`realtime-events-${groupId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "events",
          filter: `group_id=eq.${groupId}`,
        },
        (payload) => {
          const incomingGroupId =
            payload.new?.group_id || payload.old?.group_id;
          if (incomingGroupId && incomingGroupId !== activeGroupIdRef.current) {
            return;
          }

          if (payload.eventType === "INSERT" && payload.new?.id) {
            setEvents((prev) =>
              prev.some((ev) => ev.id === payload.new.id)
                ? prev
                : sortEvents([...prev, payload.new]),
            );
          } else if (payload.eventType === "UPDATE" && payload.new?.id) {
            setEvents((prev) =>
              sortEvents(
                prev.map((ev) => (ev.id === payload.new.id ? payload.new : ev)),
              ),
            );
          } else if (payload.eventType === "DELETE" && payload.old?.id) {
            setEvents((prev) => prev.filter((ev) => ev.id !== payload.old.id));
          }
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(eventsChannel);
    };
  }, [activeGroup?.id]);

  // Live votes and RSVPs. Rows are never deleted (a withdrawn vote has no
  // option), so inserts and updates cover everything.
  useEffect(() => {
    const groupId = activeGroup?.id;
    if (!groupId) return;

    const channel = supabase.channel(`realtime-responses-${groupId}`);
    [
      ["poll_votes", setPollVotes],
      ["event_rsvps", setEventRsvps],
    ].forEach(([table, setRows]) => {
      channel.on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table,
          filter: `group_id=eq.${groupId}`,
        },
        (payload) => {
          if (activeGroupIdRef.current === groupId && payload.new?.id) {
            setRows((prev) => upsertRow(prev, payload.new));
          }
        },
      );
    });
    channel.subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [activeGroup?.id]);

  async function fetchNotifications(groupId, userId) {
    const { data } = await supabase
      .from("notifications")
      .select("*")
      .eq("group_id", groupId)
      .eq("recipient_user_id", userId)
      .order("created_at", { ascending: false })
      .limit(15);
    if (groupId === activeGroupIdRef.current) {
      setNotifications(data || []);
    }
  }

  function notifyMembers(recipientIds, message, options) {
    return sendNotifications({
      groupId: activeGroupIdRef.current,
      actorId: myUserId,
      actorLabel: currentUser,
      members: groupMembersList,
      recipientIds,
      message,
      ...options,
    });
  }

  // A phone that was asleep may have missed live changes
  async function refreshBell() {
    if (unreadCount > 0) await markAllNotifsRead();
    await fetchNotifications(activeGroupIdRef.current, myUserId);
  }

  async function markAllNotifsRead() {
    const groupId = activeGroupIdRef.current;
    if (!groupId || !myUserId) return;
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    await supabase
      .from("notifications")
      .update({ is_read: true })
      .eq("group_id", groupId)
      .eq("recipient_user_id", myUserId)
      .eq("is_read", false);
  }

  async function toggleCollectionPaid(col, unitName) {
    const paidList = col.paid_users || [];
    const existingEntry = findPaidEntry(paidList, unitName);

    const updatedList = existingEntry
      ? paidList.filter((entry) => entry !== existingEntry)
      : [...paidList, `${unitName}|${currentUser}`];

    setCollections((prev) =>
      prev.map((c) =>
        c.id === col.id ? { ...c, paid_users: updatedList } : c,
      ),
    );
    await supabase
      .from("collections")
      .update({ paid_users: updatedList })
      .eq("id", col.id);
    reloadAmounts();

    if (!existingEntry) {
      await notifyMembers(
        [col.owner_id],
        ({ t }) =>
          t("paymentMarked", {
            name: currentUser,
            amount: amountOf(col, unitName).amount,
            unit: unitName,
            title: col.title,
          }),
        { kind: "info", tab: "collections", itemId: col.id },
      );
    }
  }

  function notifyPaymentReported(col, unitName) {
    notifyMembers(
      [col.owner_id, ...groupManagerIds()],
      ({ t }) =>
        t("paymentReported", {
          name: currentUser,
          unit: unitName,
          title: col.title,
        }),
      { kind: "info", tab: "collections", itemId: col.id },
    );
  }

  async function sendCollectionReminder(col, unpaidUnits) {
    if (!unpaidUnits || unpaidUnits.length === 0) {
      alert(t("messages.everyonePaid"));
      return;
    }

    let sentCount = 0;
    for (const unit of unpaidUnits) {
      sentCount += await notifyMembers(
        unit.members
          .filter((m) => owes(col.payer, m.role))
          .map((m) => m.userId),
        ({ t }) =>
          t("paymentReminder", {
            amount: amountOf(col, unit.unitName).amount,
            unit: unit.unitName,
            title: col.title,
          }),
        { tab: "collections", itemId: col.id },
      );
    }
    alert(t("messages.paymentReminderSent", { count: sentCount }));
  }

  function formatHebrewDate(dateStr, timeStr) {
    return formatShortDate(dateStr, timeStr, locale);
  }

  function downloadIcsFile(ev) {
    const blob = new Blob([buildIcsContent(ev)], {
      type: "text/calendar;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${ev.title.replace(/\s+/g, "_")}.ics`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  function getFutureDateString(days) {
    const d = new Date();
    d.setDate(d.getDate() + days);
    return toLocalIso(d);
  }

  function setQuickExpiryDays(days) {
    if (!days) {
      setFormExpiresAt("");
      return;
    }
    setFormExpiresAt(getFutureDateString(days));
  }

  function generateInviteCode() {
    return "QG-" + Math.random().toString(36).substring(2, 8).toUpperCase();
  }

  function openNewGroupModal() {
    setEditingGroup(null);
    setGroupName("");
    setGroupType("building");
    setGroupSubtitle("");
    setGroupEnabledTabs(getDefaultTabsForGroupType("building"));
    setShowGroupModal(true);
    setGroupAdminOnlyTabs([]);
  }

  function openEditGroupModal() {
    if (!activeGroup) return;
    setEditingGroup(activeGroup);
    setGroupName(activeGroup.name);
    setGroupType(activeGroup.type || "building");
    setGroupSubtitle(activeGroup.subtitle || "");
    setGroupEnabledTabs(
      activeGroup.enabled_tabs || ALL_TABS_CONFIG.map((tab) => tab.id),
    );
    setShowGroupModal(true);
    setGroupAdminOnlyTabs(
      Array.isArray(activeGroup.admin_only_tabs)
        ? activeGroup.admin_only_tabs
        : [],
    );
  }

  async function handleSaveGroup(e) {
    e.preventDefault();
    if (!groupName.trim() || !session?.user) return;

    const tabsToSave = Array.isArray(groupEnabledTabs)
      ? groupEnabledTabs
      : ALL_TABS_CONFIG.map((tab) => tab.id);

    if (editingGroup) {
      const { data, error } = await supabase
        .from("groups")
        .update({
          name: groupName,
          type: groupType,
          subtitle: groupSubtitle,
          enabled_tabs: tabsToSave,
          admin_only_tabs: groupAdminOnlyTabs,
        })
        .eq("id", editingGroup.id)
        .select();

      if (error) {
        alert(t("errors.save", { error: error.message }));
        return;
      }

      if (!data || data.length === 0) {
        alert(t("errors.update"));
        return;
      }

      const updatedGroupFromDb = {
        ...editingGroup, // keeps my role / unit / relation
        ...data[0],
      };

      setGroups((prev) =>
        prev.map((g) =>
          g.id === updatedGroupFromDb.id ? updatedGroupFromDb : g,
        ),
      );
      setActiveGroup(updatedGroupFromDb);
    } else {
      const newCode = generateInviteCode();
      const { data: createdGroup, error: createErr } = await supabase.rpc(
        "create_group_with_admin",
        {
          p_name: groupName,
          p_type: groupType,
          p_subtitle: groupSubtitle || "קבוצה שקטה חדשה",
          p_invite_code: newCode,
          p_enabled_tabs: tabsToSave,
          p_admin_only_tabs: groupAdminOnlyTabs,
        },
      );

      if (createErr) {
        alert(t("errors.save", { error: createErr.message }));
        return;
      }

      if (createdGroup) {
        const groupWithRole = {
          ...createdGroup,
          enabled_tabs: tabsToSave,
          myRole: "admin",
        };
        setGroups((prev) => [...prev, groupWithRole]);
        setActiveGroup(groupWithRole);
      }
    }
    setShowGroupModal(false);
  }

  async function handleDeleteGroup() {
    if (
      !activeGroup ||
      !window.confirm(t("confirm.deleteGroup", { name: activeGroup.name }))
    )
      return;
    const deletedId = activeGroup.id;
    const { error } = await supabase
      .from("groups")
      .delete()
      .eq("id", deletedId);
    if (error) {
      alert(t("errors.delete", { error: error.message }));
      return;
    }
    const remaining = groups.filter((g) => g.id !== deletedId);
    setGroups(remaining);
    setActiveGroup(remaining[0] || null);
  }

  function openCreateItemModal(overrideDateOrData = null) {
    productSearchSeqRef.current++;
    setFilteredCatalogSuggestions([]);
    setEditingItem(null);
    setIsRecurringCollection(false);
    setRecurringMonthsCount(activeGroup?.type === "kindergarten" ? "10" : "3");
    setRecurringBillingDay("1");

    let initialTitle = "";
    let initialCategory = "";
    let overrideDate = null;

    if (overrideDateOrData && typeof overrideDateOrData === "object") {
      initialTitle = overrideDateOrData.title || "";
      initialCategory = displayStored(overrideDateOrData.category, t);
    } else if (typeof overrideDateOrData === "string") {
      overrideDate = overrideDateOrData;
    }

    setFormTitle(initialTitle);
    setFormDesc("");
    setFormExtra("");
    setFormEndDate("");
    setFormEventTime("10:00");
    setPollOptionsText(
      activeGroup?.type === "family"
        ? t("itemModal.familyPollDefaults")
        : t("itemModal.pollDefaults"),
    );
    setNewChecklistInput("");

    if (activeTab === "events") {
      const defaultDate =
        overrideDate || selectedDateFilter || getFutureDateString(7);
      setFormCategory(defaultDate);
      setFormEndDate(defaultDate);
      setFormExpiresAt(defaultDate);
      setFormChecklist([
        {
          id: Date.now(),
          item: t("itemModal.checklistDefault"),
          assignedTo: null,
        },
      ]);
    } else if (activeTab === "announcements" || activeTab === "polls") {
      setFormCategory(initialCategory || "");
      setQuickExpiryDays(7);
      setFormChecklist([]);
    } else if (
      activeTab === "exchange" ||
      activeTab === "supplies" ||
      activeTab === "recommendations"
    ) {
      setFormCategory(initialCategory || "");
      setQuickExpiryDays(30);
      setFormChecklist([]);
    } else if (activeTab === "collections") {
      setFormCategory(initialCategory || "50");
      setFormAmounts({});
      setFormPayer("resident");
      setFormExpiresAt("");
      setFormChecklist([]);
    } else {
      setFormCategory(initialCategory || "");
      setFormExpiresAt("");
      setFormChecklist([]);
    }
    setShowItemModal(true);
  }

  async function handleAddBatchExchangeItems(itemsArray) {
    if (
      !activeGroup?.id ||
      !Array.isArray(itemsArray) ||
      itemsArray.length === 0
    )
      return;

    const defaultExpiry = new Date();
    defaultExpiry.setDate(defaultExpiry.getDate() + 30);

    const rowsToInsert = itemsArray.map((item) => ({
      group_id: activeGroup.id,
      title: item.title,
      category: item.category || "כללי",
      condition: item.recipeTitle ? recipeNote(item.recipeTitle) : "ערכת קניות",
      owner_name: currentUser,
      status: "AVAILABLE",
      emoji: labels.exchangeEmoji,
      expires_at: defaultExpiry.toISOString(),
    }));

    const { data, error } = await supabase
      .from("exchange_items")
      .insert(rowsToInsert)
      .select();

    if (!error && data) {
      const addedIds = new Set(data.map((row) => row.id));
      setExchangeItems((prev) => [
        ...data,
        ...prev.filter((item) => !addedIds.has(item.id)),
      ]);
      alert(t("messages.bundleAdded", { count: data.length }));
    } else if (error) {
      alert(t("errors.save", { error: error.message }));
    }
  }

  function openEditItemModal(item) {
    productSearchSeqRef.current++;
    setFilteredCatalogSuggestions([]);
    setEditingItem(item);
    setFormTitle(item.title || item.question || item.name || "");
    setFormExpiresAt(item.expires_at ? item.expires_at.split("T")[0] : "");
    setNewChecklistInput("");
    setFormEndDate(item.end_date || item.event_date || "");

    if (activeTab === "announcements") {
      setFormCategory(displayStored(item.role, t));
      setFormDesc(item.content || "");
    } else if (activeTab === "exchange" || activeTab === "supplies") {
      setFormCategory(displayStored(item.category, t));
      setFormDesc(displayStored(item.condition, t));
    } else if (activeTab === "events") {
      setFormCategory(item.event_date || "");
      setFormEventTime(item.event_time || "10:00");
      setFormDesc(item.description || "");
      setFormExtra(displayStored(item.location, t));
      setFormChecklist(item.checklist || []);
    } else if (activeTab === "recommendations") {
      setFormCategory(displayStored(item.category, t));
      setFormDesc(item.description || "");
      setFormExtra(item.location_or_phone || "");
    } else if (activeTab === "polls") {
      setPollOptionsText(
        (item.options || []).map(getPollOptionText).join("\n"),
      );
    } else if (activeTab === "contacts") {
      setFormCategory(displayStored(item.role, t));
      setFormExtra(item.phone || "");
      setFormDesc(item.note || "");
    } else if (activeTab === "collections") {
      setFormCategory(String(item.amount || "50"));
      setFormPayer(item.payer || "resident");
      setFormAmounts(
        Object.fromEntries(
          Object.entries(differentAmounts(item.id)).map(([unitId, n]) => [
            unitId,
            String(n),
          ]),
        ),
      );
      setApplyToFollowing(false);
      setFormExtra(item.payment_link || "");
      setFormExpiresAt(item.due_date || "");
    }
    setShowItemModal(true);
  }

  // Later payments of the same monthly series
  function followingInstallments(col) {
    if (!col?.series_id) return [];
    return collections.filter(
      (c) =>
        c.series_id === col.series_id &&
        c.installment_number > col.installment_number,
    );
  }

  async function saveDifferentAmounts(cols, amounts) {
    const { data, error } = await supabase.rpc("set_collection_amounts", {
      p_collections: cols.map((c) => c.id),
      p_amounts: amounts,
    });
    if (!error) {
      const saved = new Map((data || []).map((row) => [row.id, row]));
      setCollections((prev) => prev.map((c) => saved.get(c.id) || c));
      reloadAmounts();
    }
    return { error };
  }

  // The payment itself is already saved, so an error here must not keep the
  // form open: saving again would create it twice
  async function addAmountsToNew(cols, amounts) {
    if (Object.keys(amounts).length === 0) return;
    const { error } = await saveDifferentAmounts(cols, amounts);
    if (error) alert(t("amounts.saveFailed", { error: error.message }));
  }

  // Earlier payments whose different amounts can be copied. One per series.
  function paymentsToCopyFrom() {
    const seen = new Set();
    return collections
      .filter((c) => c.id !== editingItem?.id)
      .map((c) => ({
        id: c.id,
        title: c.title,
        amounts: differentAmounts(c.id),
        series: c.series_id || c.id,
      }))
      .filter((c) => {
        if (Object.keys(c.amounts).length === 0 || seen.has(c.series)) {
          return false;
        }
        seen.add(c.series);
        return true;
      })
      .slice(0, 12);
  }

  async function handleSaveItem(e) {
    e.preventDefault();
    if (!formTitle.trim() || !activeGroup || savingLockRef.current || isSaving)
      return;

    savingLockRef.current = true;
    setIsSaving(true);
    try {
      const expiresIso = formExpiresAt
        ? new Date(formExpiresAt + "T23:59:59").toISOString()
        : null;

      let savedItemData = null;

      const saveOrThrow = async (query) => {
        const { data, error } = await query;
        if (error) throw new Error(error.message);
        return data;
      };

      const mergeById = (prev, row, prepend = true) => {
        if (!row?.id) return prev;
        const exists = prev.some((item) => item.id === row.id);
        if (exists) {
          return prev.map((item) => (item.id === row.id ? row : item));
        }
        return prepend ? [row, ...prev] : [...prev, row];
      };

      if (activeTab === "announcements") {
        const payload = {
          title: formTitle,
          role: toStored(formCategory, t) || "מנהל הקבוצה",
          content: formDesc,
          expires_at: expiresIso,
        };
        if (editingItem) {
          await saveOrThrow(
            supabase
              .from("announcements")
              .update(payload)
              .eq("id", editingItem.id),
          );
          setAnnouncements((prev) =>
            prev.map((a) =>
              a.id === editingItem.id ? { ...a, ...payload } : a,
            ),
          );
        } else {
          const data = await saveOrThrow(
            supabase
              .from("announcements")
              .insert({
                ...payload,
                group_id: activeGroup.id,
                author: currentUser,
                pinned: true,
              })
              .select()
              .single(),
          );
          if (data) {
            setAnnouncements((prev) => mergeById(prev, data, true));
            savedItemData = data;
          }
        }
      } else if (activeTab === "exchange" || activeTab === "supplies") {
        const isSuppliesTab = activeTab === "supplies";
        const defaultCat = isSuppliesTab
          ? SUPPLIES_CATEGORY
          : activeGroup.type === "family"
            ? "סופר"
            : "כללי";
        const defaultDesc = isSuppliesTab
          ? formDesc || "הצטיידות"
          : activeGroup.type === "family"
            ? formDesc || "יחידה 1"
            : formDesc || "מצב מצוין";
        const payload = {
          title: formTitle,
          // The supplies tab is defined by this category, so it can't vary
          category: isSuppliesTab
            ? defaultCat
            : toStored(formCategory, t) || defaultCat,
          condition: toStored(defaultDesc, t),
          expires_at: expiresIso,
        };
        if (editingItem) {
          await saveOrThrow(
            supabase
              .from("exchange_items")
              .update(payload)
              .eq("id", editingItem.id),
          );
          setExchangeItems((prev) =>
            prev.map((i) =>
              i.id === editingItem.id ? { ...i, ...payload } : i,
            ),
          );
        } else {
          const data = await saveOrThrow(
            supabase
              .from("exchange_items")
              .insert({
                ...payload,
                group_id: activeGroup.id,
                owner_name: currentUser,
                status: "AVAILABLE",
                emoji: isSuppliesTab ? "🛒" : labels.exchangeEmoji,
              })
              .select()
              .single(),
          );
          if (data) {
            setExchangeItems((prev) => mergeById(prev, data, true));
            savedItemData = data;
          }
        }
      } else if (activeTab === "events") {
        const chosenDate = formCategory || toLocalIso();
        const chosenEndDate =
          formEndDate && formEndDate >= chosenDate ? formEndDate : chosenDate;
        const isMultiDay = chosenEndDate > chosenDate;

        const readableDate = isMultiDay
          ? `${formatHebrewDate(chosenDate)} – ${formatHebrewDate(chosenEndDate)}`
          : formatHebrewDate(chosenDate, formEventTime);

        const payload = {
          title: formTitle,
          event_date: chosenDate,
          end_date: chosenEndDate,
          event_time: isMultiDay ? "" : formEventTime,
          date_str: readableDate,
          description: formDesc,
          location: toStored(formExtra, t) || LOCATION_TBD,
          checklist: formChecklist,
          expires_at: chosenEndDate,
        };
        if (editingItem) {
          await saveOrThrow(
            supabase.from("events").update(payload).eq("id", editingItem.id),
          );
          setEvents((prev) =>
            prev
              .map((ev) =>
                ev.id === editingItem.id ? { ...ev, ...payload } : ev,
              )
              .sort((a, b) =>
                `${a.event_date}${a.event_time}`.localeCompare(
                  `${b.event_date}${b.event_time}`,
                ),
              ),
          );
        } else {
          const data = await saveOrThrow(
            supabase
              .from("events")
              .insert({
                ...payload,
                group_id: activeGroup.id,
                organizer: currentUser,
                rsvps: { going: [], maybe: [], declined: [] },
              })
              .select()
              .single(),
          );
          if (data) {
            setEvents((prev) =>
              mergeById(prev, data, false).sort((a, b) =>
                `${a.event_date}${a.event_time}`.localeCompare(
                  `${b.event_date}${b.event_time}`,
                ),
              ),
            );
            await saveRsvp(data, "going");
            savedItemData = data;
          }
        }
      } else if (activeTab === "recommendations") {
        const payload = {
          title: formTitle,
          category: toStored(formCategory, t) || "מומלץ",
          description: formDesc,
          location_or_phone: formExtra,
          expires_at: expiresIso,
        };
        if (editingItem) {
          await saveOrThrow(
            supabase
              .from("recommendations")
              .update(payload)
              .eq("id", editingItem.id),
          );
          setRecommendations((prev) =>
            prev.map((r) =>
              r.id === editingItem.id ? { ...r, ...payload } : r,
            ),
          );
        } else {
          const data = await saveOrThrow(
            supabase
              .from("recommendations")
              .insert({
                ...payload,
                group_id: activeGroup.id,
                author: currentUser,
                upvotes: [currentUser],
                emoji: "⭐",
              })
              .select()
              .single(),
          );
          if (data) {
            setRecommendations((prev) => mergeById(prev, data, true));
            savedItemData = data;
          }
        }
      } else if (activeTab === "polls") {
        const optionTexts = pollOptionsText
          .split("\n")
          .map((line) => line.trim())
          .filter(Boolean);

        if (editingItem) {
          // Use the latest copy so votes cast while editing are kept
          const currentPoll =
            polls.find((p) => p.id === editingItem.id) || editingItem;
          const payload = {
            question: formTitle,
            options: mergePollOptions(currentPoll, optionTexts),
            expires_at: expiresIso,
          };
          await saveOrThrow(
            supabase.from("polls").update(payload).eq("id", editingItem.id),
          );
          setPolls((prev) =>
            prev.map((p) =>
              p.id === editingItem.id ? { ...p, ...payload } : p,
            ),
          );
        } else {
          const data = await saveOrThrow(
            supabase
              .from("polls")
              .insert({
                group_id: activeGroup.id,
                creator: currentUser,
                question: formTitle,
                options: mergePollOptions(null, optionTexts),
                expires_at: expiresIso,
              })
              .select()
              .single(),
          );
          setPolls((prev) => mergeById(prev, data, true));
          savedItemData = data;
        }
      } else if (activeTab === "collections") {
        const cleanLink = formExtra.trim()
          ? formExtra.trim().startsWith("http")
            ? formExtra.trim()
            : `https://${formExtra.trim()}`
          : null;
        const numericAmount = parseFloat(formCategory) || 0;
        const amounts = toDifferentAmounts(formAmounts, numericAmount);
        const payerField =
          activeGroup.type === "building" && managedUnits
            ? { payer: formPayer }
            : {};

        if (editingItem) {
          const payload = {
            title: formTitle.trim(),
            amount: numericAmount,
            ...payerField,
            payment_link: cleanLink,
            due_date: formExpiresAt || null,
          };
          await saveOrThrow(
            supabase
              .from("collections")
              .update(payload)
              .eq("id", editingItem.id),
          );
          setCollections((prev) =>
            prev.map((c) =>
              c.id === editingItem.id ? { ...c, ...payload } : c,
            ),
          );
          if (
            applyToFollowing ||
            !sameAmounts(amounts, differentAmounts(editingItem.id))
          ) {
            const following = applyToFollowing
              ? followingInstallments(editingItem)
              : [];
            const { error } = await saveDifferentAmounts(
              [editingItem, ...following],
              amounts,
            );
            if (error) throw new Error(error.message);
          }
        } else if (isRecurringCollection) {
          const monthsCount = Math.min(
            24,
            Math.max(2, parseInt(recurringMonthsCount, 10) || 10),
          );
          const billingDay = Math.min(
            28,
            Math.max(1, parseInt(recurringBillingDay, 10) || 1),
          );
          const baseDate = formExpiresAt
            ? new Date(`${formExpiresAt}T00:00:00`)
            : new Date();
          const startDueDate = `${baseDate.getFullYear()}-${String(
            baseDate.getMonth() + 1,
          ).padStart(2, "0")}-${String(billingDay).padStart(2, "0")}`;

          const seriesId =
            typeof crypto !== "undefined" && crypto.randomUUID
              ? crypto.randomUUID()
              : `series-${Date.now()}`;

          const rowsWithSeries = Array.from(
            { length: monthsCount },
            (_, idx) => {
              const installmentNum = idx + 1;
              const monthDueDate = addMonthsKeepDay(startDueDate, idx);
              return {
                group_id: activeGroup.id,
                creator: currentUser,
                title: `${formTitle.trim()} (${installmentNum}/${monthsCount})`,
                amount: numericAmount,
                ...payerField,
                payment_link: cleanLink,
                due_date: monthDueDate,
                paid_users: [],
                series_id: seriesId,
                installment_number: installmentNum,
                total_installments: monthsCount,
              };
            },
          );

          let { data, error } = await supabase
            .from("collections")
            .insert(rowsWithSeries)
            .select();

          if (
            error &&
            /series_id|installment_number|total_installments/i.test(
              error.message,
            )
          ) {
            const fallbackRows = rowsWithSeries.map(
              ({
                series_id,
                installment_number,
                total_installments,
                ...rest
              }) => rest,
            );
            const retryRes = await supabase
              .from("collections")
              .insert(fallbackRows)
              .select();
            data = retryRes.data;
            error = retryRes.error;
          }

          if (error) {
            throw new Error(error.message);
          } else if (data && data.length > 0) {
            setCollections((prev) => {
              let next = prev;
              [...data].reverse().forEach((row) => {
                next = mergeById(next, row, true);
              });
              return next;
            });
            savedItemData = data[0];
            await addAmountsToNew(data, amounts);
          }
        } else {
          const payload = {
            group_id: activeGroup.id,
            title: formTitle.trim(),
            amount: numericAmount,
            ...payerField,
            payment_link: cleanLink,
            due_date: formExpiresAt || null,
            creator: currentUser,
            paid_users: [],
          };
          const data = await saveOrThrow(
            supabase.from("collections").insert(payload).select().single(),
          );
          if (data) {
            setCollections((prev) => mergeById(prev, data, true));
            savedItemData = data;
            await addAmountsToNew([data], amounts);
          }
        }
      } else if (activeTab === "contacts") {
        const payload = {
          name: formTitle.trim(),
          role: toStored(formCategory, t) || "איש קשר",
          phone: formExtra.trim(),
          note: formDesc.trim(),
        };
        if (editingItem) {
          const { data, error } = await supabase
            .from("contacts")
            .update(payload)
            .eq("id", editingItem.id)
            .select()
            .single();

          if (error) {
            alert(t("errors.save", { error: error.message }));
            return;
          }
          if (data) {
            setContacts((prev) => mergeById(prev, data, false));
          }
        } else {
          const { data, error } = await supabase
            .from("contacts")
            .insert({
              ...payload,
              group_id: activeGroup.id,
            })
            .select()
            .single();

          if (error) {
            alert(t("errors.save", { error: error.message }));
            return;
          }
          if (data) {
            setContacts((prev) => mergeById(prev, data, false));
            savedItemData = data;
          }
        }
      }

      setShowItemModal(false);

      if (!editingItem && savedItemData) {
        setSharePrompt({
          type:
            activeTab === "polls"
              ? "poll"
              : activeTab === "collections"
                ? "collection"
                : activeTab === "events"
                  ? "event"
                  : activeTab === "tasks"
                    ? "task"
                    : "announcement",
          title: formTitle,
          details: formDesc || "",
          tab: activeTab,
          itemId: savedItemData.id,
        });
      }
    } catch (err) {
      console.error("שגיאה בשמירת הפריט:", err);
      // The modal stays open so nothing the user typed is lost
      alert(t("errors.save", { error: err.message }));
    } finally {
      savingLockRef.current = false;
      setIsSaving(false);
    }
  }

  async function handleDeleteItem(table, id) {
    if (!window.confirm(t("confirm.deleteItem"))) return;
    if (table === "announcements")
      setAnnouncements((prev) => prev.filter((a) => a.id !== id));
    if (table === "exchange_items")
      setExchangeItems((prev) => prev.filter((i) => i.id !== id));
    if (table === "events")
      setEvents((prev) => prev.filter((ev) => ev.id !== id));
    if (table === "recommendations")
      setRecommendations((prev) => prev.filter((r) => r.id !== id));
    if (table === "polls") setPolls((prev) => prev.filter((p) => p.id !== id));
    if (table === "collections")
      setCollections((prev) => prev.filter((c) => c.id !== id));
    if (table === "contacts")
      setContacts((prev) => prev.filter((c) => c.id !== id));
    const { error } = await supabase.from(table).delete().eq("id", id);
    if (error) {
      alert(t("errors.delete", { error: error.message }));
      fetchGroupData(activeGroupIdRef.current); // restore the removed row
    }
  }

  async function addInlineChecklistItem(event) {
    const text = (inlineItemInputs[event.id] || "").trim();
    if (!text) return;
    const newItem = { id: Date.now(), item: text, assignedTo: null };
    const updatedList = [...(event.checklist || []), newItem];

    setInlineItemInputs((prev) => ({ ...prev, [event.id]: "" }));
    setEvents((prev) =>
      prev.map((ev) =>
        ev.id === event.id ? { ...ev, checklist: updatedList } : ev,
      ),
    );
    await supabase
      .from("events")
      .update({ checklist: updatedList })
      .eq("id", event.id);
  }

  async function removeInlineChecklistItem(event, itemId) {
    const updatedList = (event.checklist || []).filter((c) => c.id !== itemId);
    setEvents((prev) =>
      prev.map((ev) =>
        ev.id === event.id ? { ...ev, checklist: updatedList } : ev,
      ),
    );
    await supabase
      .from("events")
      .update({ checklist: updatedList })
      .eq("id", event.id);
  }

  async function handleVotePoll(poll, optionId) {
    if (!currentUser || !myUserId || !poll?.id) return;
    const optionKey = String(optionId);
    const myVote = pollVotes.find(
      (v) => v.poll_id === poll.id && v.user_id === myUserId,
    );

    const { data, error } = await supabase
      .from("poll_votes")
      .upsert(
        {
          poll_id: poll.id,
          group_id: poll.group_id,
          user_id: myUserId,
          label: currentUser,
          // Tapping my current choice again withdraws the vote
          option_key: myVote?.option_key === optionKey ? null : optionKey,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "poll_id,user_id" },
      )
      .select()
      .single();

    if (error) {
      alert(t("errors.save", { error: error.message }));
    } else if (activeGroupIdRef.current === poll.group_id) {
      setPollVotes((prev) => upsertRow(prev, data));
    }
  }

  async function saveRsvp(ev, status) {
    const { data, error } = await supabase
      .from("event_rsvps")
      .upsert(
        {
          event_id: ev.id,
          group_id: ev.group_id,
          user_id: myUserId,
          label: currentUser,
          status,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "event_id,user_id" },
      )
      .select()
      .single();

    if (!error && activeGroupIdRef.current === ev.group_id) {
      setEventRsvps((prev) => upsertRow(prev, data));
    }
    return error;
  }

  async function handleRsvp(ev, status) {
    if (!currentUser || !myUserId || !ev?.id) return;
    const error = await saveRsvp(ev, status);
    if (error) alert(t("errors.save", { error: error.message }));
  }

  async function toggleChecklistItem(event, itemId) {
    let takenItemName = "";
    const updatedList = (event.checklist || []).map((c) => {
      if (c.id === itemId) {
        const isTaking = !isSamePerson(
          c.assignedToId,
          c.assignedTo,
          myUserId,
          currentUser,
        );
        if (isTaking) takenItemName = c.item;
        return {
          ...c,
          assignedTo: isTaking ? currentUser : null,
          assignedToId: isTaking ? myUserId : null,
        };
      }
      return c;
    });

    setEvents((prev) =>
      prev.map((ev) =>
        ev.id === event.id ? { ...ev, checklist: updatedList } : ev,
      ),
    );
    await supabase
      .from("events")
      .update({ checklist: updatedList })
      .eq("id", event.id);

    if (takenItemName) {
      await notifyMembers(
        [event.owner_id],
        ({ t }) =>
          t("itemTaken", {
            name: currentUser,
            item: takenItemName,
            title: event.title,
          }),
        { kind: "info", tab: "events", itemId: event.id },
      );
    }
  }

  async function sendEventReminder(ev) {
    const goingIds = eventRsvps
      .filter((r) => r.event_id === ev.id && r.status === "going")
      .map((r) => r.user_id);
    if (goingIds.length === 0) {
      alert(t("messages.nobodyGoing"));
      return;
    }

    const sentCount = await notifyMembers(
      goingIds,
      ({ t, formatDate }) =>
        t("eventReminder", {
          title: ev.title,
          date: formatEventDate(ev, formatDate),
        }),
      { tab: "events", itemId: ev.id },
    );
    alert(t("messages.eventReminderSent", { count: sentCount }));
  }

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-100 text-slate-500">
        {t("common.loadingSystem")}
      </div>
    );
  }

  if (!session) {
    return (
      <div
        dir={isRTL ? "rtl" : "ltr"}
        className="min-h-screen bg-slate-100 flex items-center justify-center p-4 font-sans"
      >
        <div className="w-full max-w-sm bg-white p-6 rounded-3xl shadow-xl border border-slate-200 space-y-4">
          <div className="flex justify-end">
            <LanguageMenu
              onPick={pickLang}
              iconSize={13}
              className="text-xs px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700"
            />
          </div>

          <div className="text-center space-y-1">
            <div className="w-12 h-12 bg-indigo-600 text-white rounded-2xl flex items-center justify-center mx-auto shadow-md">
              <Lock size={22} />
            </div>
            <h1 className="text-xl font-bold text-slate-800 pt-2">
              {t("appName")}
            </h1>
            <p className="text-xs text-slate-500">
              {authMode === "forgot"
                ? t("auth.forgotSubtitle")
                : t("auth.subtitle")}
            </p>
          </div>

          {authError && (
            <div className="bg-rose-50 text-rose-700 text-xs p-3 rounded-xl border border-rose-200">
              {authError}
            </div>
          )}
          {authMessage && (
            <div className="bg-emerald-50 text-emerald-700 text-xs p-3 rounded-xl border border-emerald-200 flex items-start gap-2">
              <MailCheck size={16} className="shrink-0 mt-0.5" />
              <span>{authMessage}</span>
            </div>
          )}

          <form onSubmit={handleAuthSubmit} className="space-y-3">
            {authMode === "signup" && (
              <>
                <input
                  type="text"
                  required
                  placeholder={t("auth.namePlaceholder")}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full border p-2.5 rounded-xl text-sm"
                />
                <input
                  type="text"
                  placeholder={t("auth.badgePlaceholder")}
                  value={roleBadge}
                  onChange={(e) => setRoleBadge(e.target.value)}
                  className="w-full border p-2.5 rounded-xl text-sm"
                />
              </>
            )}
            <input
              type="email"
              required
              placeholder={t("auth.emailPlaceholder")}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full border p-2.5 rounded-xl text-sm"
            />
            {authMode !== "forgot" && (
              <input
                type="password"
                required
                minLength={6}
                placeholder={t("auth.passwordPlaceholder")}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full border p-2.5 rounded-xl text-sm"
              />
            )}

            {authMode === "login" && (
              <div className={isRTL ? "text-left" : "text-right"}>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode("forgot");
                    setAuthError("");
                    setAuthMessage("");
                  }}
                  className="text-[11px] text-slate-500 hover:text-indigo-600"
                >
                  {t("auth.forgotPassword")}
                </button>
              </div>
            )}

            {authMode !== "forgot" && (
              <>
                <button
                  type="button"
                  onClick={handleGoogleLogin}
                  className="w-full bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 py-2.5 rounded-xl text-sm font-bold shadow-sm transition flex items-center justify-center gap-2"
                >
                  <svg className="w-4 h-4" viewBox="0 0 24 24">
                    <path
                      fill="#4285F4"
                      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.66-5.17 3.66-9.17z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.13 0-5.78-2.11-6.73-4.96H1.18v3.15C3.17 21.32 7.23 24 12 24z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.27 14.24c-.25-.72-.38-1.49-.38-2.24s.13-1.52.38-2.24V6.6H1.18C.43 8.12 0 9.83 0 12s.43 3.88 1.18 5.4l4.09-3.16z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.23 0 3.17 2.68 1.18 6.6l4.09 3.15c.95-2.85 3.6-4.96 6.73-4.96z"
                    />
                  </svg>
                  {t("auth.googleLogin")}
                </button>

                <div className="flex items-center my-2">
                  <div className="grow border-t border-slate-200"></div>
                  <span className="px-3 text-xs text-slate-400">
                    {t("auth.orEmail")}
                  </span>
                  <div className="grow border-t border-slate-200"></div>
                </div>
              </>
            )}

            <button
              type="submit"
              className="w-full bg-indigo-600 hover:bg-indigo-700 text-white py-2.5 rounded-xl text-sm font-bold shadow-sm transition"
            >
              {authMode === "signup" && t("auth.signupSubmit")}
              {authMode === "login" && t("auth.loginSubmit")}
              {authMode === "forgot" && t("auth.forgotSubmit")}
            </button>
          </form>

          <div className="text-center pt-2 border-t space-y-1">
            {authMode === "login" ? (
              <button
                type="button"
                onClick={() => {
                  setAuthMode("signup");
                  setAuthError("");
                  setAuthMessage("");
                }}
                className="text-xs text-indigo-600 font-semibold hover:underline"
              >
                {t("auth.switchToSignup")}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setAuthMode("login");
                  setAuthError("");
                  setAuthMessage("");
                }}
                className="text-xs text-indigo-600 font-semibold hover:underline"
              >
                {t("auth.switchToLogin")}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const totalMembersCount =
    groupMembersList.length > 0
      ? groupMembersList.length
      : activeGroup?.members_count || 1;

  const isSuppliesActiveTab = activeTab === "supplies";
  const isShoppingMode = isSuppliesActiveTab || activeGroup?.type === "family";

  const exchangeOnlyItems = exchangeItems.filter(
    (item) => (item.category || "").trim() !== SUPPLIES_CATEGORY,
  );
  const suppliesOnlyItems = exchangeItems.filter(
    (item) => (item.category || "").trim() === SUPPLIES_CATEGORY,
  );

  return (
    <div
      dir={isRTL ? "rtl" : "ltr"}
      className="min-h-screen bg-slate-100 flex justify-center font-sans"
    >
      <div className="w-full max-w-md bg-slate-50 min-h-screen shadow-xl flex flex-col justify-between border-x border-slate-200 relative">
        <div>
          {/* Header */}
          <header className="bg-indigo-600 text-white p-4 shadow-md sticky top-0 z-20">
            <div className="flex justify-between items-center gap-2 mb-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <button
                  onClick={openProfileModal}
                  title={currentUser}
                  className="min-w-0 bg-indigo-700/80 hover:bg-indigo-700 px-2.5 py-1 rounded-full text-xs font-bold flex items-center gap-1.5 border border-indigo-400/30 transition truncate"
                >
                  <UserCog size={13} className="shrink-0" />{" "}
                  <span className="truncate">
                    {profile?.display_name || currentUser}
                  </span>
                </button>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <LanguageMenu
                  onPick={pickLang}
                  iconSize={12}
                  className="text-[11px] bg-white/15 hover:bg-white/25 px-2 py-1"
                />

                <div className="relative">
                  <button
                    onClick={() => {
                      setShowNotifDropdown(!showNotifDropdown);
                      if (!showNotifDropdown) refreshBell();
                    }}
                    className="p-1.5 hover:bg-indigo-500 rounded-lg transition relative"
                  >
                    <Bell size={16} />
                    {unreadCount > 0 && (
                      <span className="absolute -top-1 -right-1 bg-rose-500 text-white text-[10px] font-bold w-4 h-4 rounded-full flex items-center justify-center animate-bounce">
                        {unreadCount}
                      </span>
                    )}
                  </button>

                  {showNotifDropdown && (
                    <div
                      className={`fixed inset-x-3 top-14 sm:absolute sm:top-auto sm:w-72 ${isRTL ? "sm:left-0 sm:right-auto" : "sm:right-0 sm:left-auto"} mt-2 bg-white text-slate-800 rounded-2xl shadow-2xl border border-slate-200 p-3 z-50`}
                    >
                      <div className="flex justify-between items-center border-b pb-2 mb-2">
                        <span className="font-bold text-xs text-slate-700">
                          {t("notifications.title")}
                        </span>
                        <button
                          onClick={() => setShowNotifDropdown(false)}
                          className="text-xs text-slate-400"
                        >
                          {t("common.close")}
                        </button>
                      </div>
                      <PushToggle />
                      {notifications.length === 0 ? (
                        <p className="text-xs text-slate-400 py-4 text-center">
                          {t("notifications.empty")}
                        </p>
                      ) : (
                        <div className="space-y-2 max-h-60 overflow-y-auto">
                          {notifications.map((n) => (
                            <div
                              key={n.id}
                              className="text-xs p-2 rounded-xl bg-indigo-50/60 border border-indigo-100"
                            >
                              <p
                                dir="auto"
                                className="font-medium text-slate-800 whitespace-pre-line"
                              >
                                {n.message}
                              </p>
                              <span className="text-[10px] text-slate-400">
                                {formatSentAt(n.created_at, locale)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <button
                  onClick={() => {
                    setJoinError("");
                    setShowJoinModal(true);
                  }}
                  className="text-xs bg-emerald-500/90 hover:bg-emerald-500 text-white px-2 py-1 rounded-lg flex items-center gap-1 font-bold transition"
                >
                  <UserPlus size={13} /> {t("common.join")}
                </button>

                <button
                  onClick={openNewGroupModal}
                  className="text-xs bg-white/15 hover:bg-white/25 px-2 py-1 rounded-lg flex items-center gap-1 font-medium transition"
                >
                  <FolderPlus size={13} /> {t("common.new")}
                </button>

                <button
                  onClick={handleLogout}
                  className="p-1.5 hover:bg-indigo-500 rounded-lg text-indigo-200 hover:text-white"
                  title={t("common.logout")}
                >
                  <LogOut size={15} />
                </button>
              </div>
            </div>

            <GroupSwitcher
              groups={groups}
              activeGroup={activeGroup}
              onSelectGroup={setActiveGroup}
              isRTL={isRTL}
              t={t}
            />

            {activeGroup && (
              <div className="mt-2.5 pt-2 border-t border-indigo-500/40 space-y-2 text-xs">
                <div className="flex flex-wrap justify-between items-center gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <button
                      onClick={copyInviteCode}
                      className="flex items-center gap-1 bg-indigo-700/70 hover:bg-indigo-700 px-2 py-1 rounded-lg transition shrink-0"
                    >
                      <KeyRound size={11} className="text-amber-300" />
                      <span className="font-mono font-bold">
                        {activeGroup.invite_code}
                      </span>
                      <Copy size={10} className="opacity-75" />
                      {copiedCode && (
                        <span className="text-emerald-300 font-bold text-[10px]">
                          {t("common.copied")}
                        </span>
                      )}
                    </button>

                    <button
                      onClick={shareInviteWhatsApp}
                      className="flex items-center gap-1 bg-emerald-500/25 hover:bg-emerald-500/40 text-emerald-100 px-2 py-1 rounded-lg transition shrink-0"
                    >
                      <Share2 size={11} /> {t("common.share")}
                    </button>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={openGroupMembersModal}
                      className="flex items-center gap-1 bg-indigo-700/70 hover:bg-indigo-700 px-2 py-1 rounded-lg transition"
                    >
                      <Users size={11} className="text-indigo-200" />{" "}
                      {t("common.members", { count: totalMembersCount })}
                    </button>

                    {isGroupAdmin && (
                      <>
                        <button
                          onClick={openEditGroupModal}
                          className="p-1 hover:bg-indigo-500 rounded-lg"
                          title={t("groupModal.editTitle")}
                        >
                          <Settings2 size={13} />
                        </button>
                        <button
                          onClick={handleDeleteGroup}
                          className="p-1 hover:bg-rose-500/80 rounded-lg"
                          title={t("groupModal.deleteTitle")}
                        >
                          <Trash2 size={13} />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Executive KPI Bar */}
                {(() => {
                  const isAvailableItem = (item) => {
                    const isExpired =
                      item?.expires_at &&
                      new Date(item.expires_at) < new Date();
                    if (isExpired) return false;

                    const status = (item.status || "").toLowerCase();
                    const isTaken =
                      status === "taken" ||
                      status === "claimed" ||
                      status === "reserved" ||
                      status === "bought" ||
                      Boolean(item.reserved_by) ||
                      Boolean(item.claimed_by);
                    return !isTaken;
                  };

                  const showSuppliesKpi =
                    activeGroup?.type === "kindergarten" &&
                    activeGroupEnabledTabs.includes("supplies");
                  const showExchangeKpi =
                    !showSuppliesKpi &&
                    activeGroupEnabledTabs.includes("exchange");

                  const kpiCards = [
                    (showSuppliesKpi || showExchangeKpi) && {
                      id: "shopping",
                      targetTab: showSuppliesKpi ? "supplies" : "exchange",
                      label: showSuppliesKpi
                        ? t("kpi.supplies")
                        : activeGroup?.type === "family"
                          ? t("kpi.shopping")
                          : t("kpi.exchange"),
                      value: (showSuppliesKpi
                        ? suppliesOnlyItems
                        : exchangeItems
                      ).filter(isAvailableItem).length,
                      valueClass: "text-indigo-600",
                      hoverClass: "hover:border-indigo-300",
                    },
                    activeGroupEnabledTabs.includes("events") && {
                      id: "events",
                      targetTab: "events",
                      label: t("kpi.events"),
                      value: events.length,
                      valueClass: "text-emerald-600",
                      hoverClass: "hover:border-emerald-300",
                    },
                    activeGroupEnabledTabs.includes("tasks") && {
                      id: "tasks",
                      targetTab: "tasks",
                      label: t("kpi.tasks"),
                      value: tasks.filter((taskItem) => {
                        const status = (taskItem.status || "").toLowerCase();
                        return status !== "done" && status !== "completed";
                      }).length,
                      valueClass: "text-amber-600",
                      hoverClass: "hover:border-amber-300",
                    },
                    activeGroupEnabledTabs.includes("maintenance") && {
                      id: "maintenance",
                      targetTab: "maintenance",
                      label: t("kpi.maintenance"),
                      value: assets.length,
                      valueClass: "text-rose-600",
                      hoverClass: "hover:border-rose-300",
                    },
                  ].filter(Boolean);

                  if (kpiCards.length === 0) return null;

                  const gridColsClass =
                    kpiCards.length === 1
                      ? "grid-cols-1"
                      : kpiCards.length === 2
                        ? "grid-cols-2"
                        : kpiCards.length === 3
                          ? "grid-cols-3"
                          : "grid-cols-4";

                  return (
                    <div className={`grid ${gridColsClass} gap-2 pt-1`}>
                      {kpiCards.map((card) => (
                        <div
                          key={card.id}
                          onClick={() => setActiveTab(card.targetTab)}
                          className={`bg-white p-2 rounded-2xl shadow-sm border border-slate-200 text-center cursor-pointer ${card.hoverClass} transition`}
                        >
                          <div className="text-[10px] text-slate-400 font-bold truncate">
                            {card.label}
                          </div>
                          <div
                            className={`text-base font-extrabold ${card.valueClass} mt-0.5`}
                          >
                            {card.value}
                          </div>
                        </div>
                      ))}
                    </div>
                  );
                })()}
              </div>
            )}
          </header>

          {loading ? (
            <div className="p-8 text-center py-20 text-slate-400 text-xs">
              {t("common.loadingData")}
            </div>
          ) : !activeGroup ? (
            <div className="p-8 text-center space-y-4 mt-10">
              <div className="w-16 h-16 bg-indigo-100 text-indigo-600 rounded-3xl flex items-center justify-center mx-auto">
                <Users size={30} />
              </div>
              <h2 className="text-lg font-bold text-slate-800">
                {t("noGroup.title")}
              </h2>
              <p className="text-xs text-slate-500 max-w-xs mx-auto leading-relaxed">
                {t("noGroup.desc")}
              </p>
              <div className="flex gap-2 justify-center pt-2">
                <button
                  onClick={() => setShowJoinModal(true)}
                  className="bg-emerald-600 text-white px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm"
                >
                  <UserPlus size={15} /> {t("noGroup.joinWithCode")}
                </button>
                <button
                  onClick={openNewGroupModal}
                  className="bg-indigo-600 text-white px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm"
                >
                  <FolderPlus size={15} /> {t("noGroup.createGroup")}
                </button>
              </div>
            </div>
          ) : (
            <main className="p-4 space-y-3 pb-24">
              {unitData.enabled && (
                <UnitsNotice
                  key={activeGroup.id}
                  group={activeGroup}
                  unitData={unitData}
                  isAdmin={isGroupAdmin}
                  myUserId={myUserId}
                  onManage={() => setShowUnitsManager(true)}
                  onPick={openMyUnitPicker}
                  onRole={(unit, role) => handleUnitRole(unit, myUserId, role)}
                />
              )}
              <PushPrompt />
              {!activeGroupEnabledTabs.includes(activeTab) ? (
                <div className="text-center py-10 bg-white rounded-2xl border border-slate-200 text-xs text-slate-500">
                  {t("groupModal.switchingTab")}
                </div>
              ) : (
                <>
                  <div className="flex justify-between items-center">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="font-bold text-slate-800 text-base">
                        {activeTab === "announcements" &&
                          labels.announcementsTitle}
                        {activeTab === "exchange" && labels.exchangeTitle}
                        {activeTab === "supplies" &&
                          t("groupModal.suppliesTitle")}
                        {activeTab === "events" && labels.eventsTitle}
                        {activeTab === "recommendations" &&
                          labels.recommendationsTitle}
                        {activeTab === "polls" && labels.pollsTitle}
                        {activeTab === "collections" && labels.collectionsTitle}
                        {activeTab === "contacts" && labels.contactsTitle}
                        {activeTab === "rotations" && t("tabs.rotationsTitle")}
                        {activeTab === "maintenance" &&
                          t("tabs.maintenanceTitle")}
                        {activeTab === "attendance" &&
                          activeGroup?.type === "kindergarten" &&
                          t("attendance.title")}
                      </h2>
                      {[
                        "announcements",
                        "exchange",
                        "supplies",
                        "events",
                        "polls",
                        "recommendations",
                      ].includes(activeTab) && (
                        <button
                          onClick={() => setShowExpired(!showExpired)}
                          className={`text-[11px] px-2 py-0.5 rounded-full flex items-center gap-1 border transition ${
                            showExpired
                              ? "bg-amber-100 text-amber-800 border-amber-300 font-bold"
                              : "bg-slate-100 text-slate-500 border-slate-200"
                          }`}
                        >
                          <Archive size={11} />{" "}
                          {showExpired
                            ? t("common.showingArchive")
                            : t("common.archive")}
                        </button>
                      )}

                      {(activeTab === "events" ||
                        activeTab === "announcements") && (
                        <button
                          type="button"
                          onClick={() => setShowWeeklySummaryModal(true)}
                          className="text-[11px] bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 px-2.5 py-1 rounded-full font-bold flex items-center gap-1 transition"
                        >
                          <Share2 size={11} /> {t("common.weeklySummary")}
                        </button>
                      )}
                    </div>
                  </div>

                  {activeTab === "announcements" && (
                    <AnnouncementsView
                      announcements={announcements}
                      canManage={canManage}
                      isGroupAdmin={isGroupAdmin}
                      showExpired={showExpired}
                      groupCode={activeGroup?.invite_code}
                      formatHebrewDate={formatHebrewDate}
                      openCreateItemModal={openCreateItemModal}
                      openEditItemModal={openEditItemModal}
                      handleDeleteItem={handleDeleteItem}
                      currentUser={currentUser}
                      onToggleReaction={(item, emoji) =>
                        handleToggleReaction("announcements", item, emoji)
                      }
                    />
                  )}

                  {activeTab === "exchange" && (
                    <ExchangeView
                      exchangeItems={
                        activeGroup?.type === "kindergarten"
                          ? exchangeOnlyItems
                          : exchangeItems
                      }
                      currentUser={currentUser}
                      myUserId={myUserId}
                      canManage={canManage}
                      showExpired={showExpired}
                      groupId={activeGroup?.id}
                      groupType={activeGroup?.type}
                      groupCode={activeGroup?.invite_code}
                      formatHebrewDate={formatHebrewDate}
                      openCreateItemModal={openCreateItemModal}
                      openEditItemModal={openEditItemModal}
                      handleDeleteItem={handleDeleteItem}
                      toggleExchangeStatus={toggleExchangeStatus}
                      labels={labels}
                      onAddBatchItems={handleAddBatchExchangeItems}
                      mode={
                        activeGroup?.type === "family" ? "shopping" : "exchange"
                      }
                      showRecipes={activeGroup?.type === "family"}
                    />
                  )}

                  {activeTab === "supplies" && (
                    <ExchangeView
                      exchangeItems={suppliesOnlyItems}
                      currentUser={currentUser}
                      myUserId={myUserId}
                      canManage={isStaffOrAdmin ? () => true : () => false}
                      canAdd={isStaffOrAdmin}
                      showExpired={showExpired}
                      groupId={activeGroup?.id}
                      groupType={activeGroup?.type}
                      groupCode={activeGroup?.invite_code}
                      formatHebrewDate={formatHebrewDate}
                      openCreateItemModal={() =>
                        openCreateItemModal({ category: SUPPLIES_CATEGORY })
                      }
                      openEditItemModal={openEditItemModal}
                      handleDeleteItem={handleDeleteItem}
                      toggleExchangeStatus={
                        isStaffOrAdmin ? toggleExchangeStatus : null
                      }
                      labels={{
                        ...labels,
                        purchaseActionBtn: t("exchange.actionPurchased"),
                        exchangeUndoBtn: t("exchange.undoShopping"),
                      }}
                      onAddBatchItems={handleAddBatchExchangeItems}
                      mode="shopping"
                      showRecipes={false}
                    />
                  )}

                  {activeTab === "events" && (
                    <EventsView
                      events={events}
                      eventRsvps={eventRsvps}
                      currentUser={currentUser}
                      myUserId={myUserId}
                      groupCode={activeGroup?.invite_code}
                      groupMembersList={groupMembersList}
                      canManage={canManage}
                      showExpired={showExpired}
                      setShowExpired={setShowExpired}
                      formatHebrewDate={formatHebrewDate}
                      getGoogleCalendarUrl={getGoogleCalendarUrl}
                      downloadIcsFile={downloadIcsFile}
                      openCreateItemModal={openCreateItemModal}
                      openEditItemModal={openEditItemModal}
                      handleDeleteItem={handleDeleteItem}
                      handleRsvp={handleRsvp}
                      toggleChecklistItem={toggleChecklistItem}
                      addInlineChecklistItem={addInlineChecklistItem}
                      removeInlineChecklistItem={removeInlineChecklistItem}
                      inlineItemInputs={inlineItemInputs}
                      setInlineItemInputs={setInlineItemInputs}
                      sendEventReminder={(ev) =>
                        once(`event-${ev.id}`, sendEventReminder, ev)
                      }
                      onToggleReaction={(item, emoji) =>
                        handleToggleReaction("events", item, emoji)
                      }
                    />
                  )}

                  {activeTab === "polls" && (
                    <PollsView
                      polls={polls}
                      pollVotes={pollVotes}
                      myUserId={myUserId}
                      groupMembersList={groupMembersList}
                      canManage={canManage}
                      showExpired={showExpired}
                      groupCode={activeGroup?.invite_code}
                      setShowExpired={setShowExpired}
                      formatHebrewDate={formatHebrewDate}
                      openCreateItemModal={openCreateItemModal}
                      openEditItemModal={openEditItemModal}
                      handleDeleteItem={handleDeleteItem}
                      handleVotePoll={handleVotePoll}
                      convertPollOptionToEvent={(poll, option) =>
                        once(
                          `poll-${poll.id}`,
                          convertPollOptionToEvent,
                          poll,
                          option,
                        )
                      }
                    />
                  )}

                  {activeTab === "collections" &&
                    isGroupAdmin &&
                    activeGroup.type === "building" && (
                      <FormerDebts
                        key={activeGroup.id}
                        groupId={activeGroup.id}
                        version={collections
                          .map((c) => c.amounts_changed_at)
                          .join()}
                        formatDate={formatHebrewDate}
                        onClosed={reloadPaymentsAndUnits}
                      />
                    )}

                  {activeTab === "collections" && (
                    <CollectionsView
                      collections={collections}
                      activeGroup={activeGroup}
                      currentUser={currentUser}
                      myUserId={myUserId}
                      userUnitKey={userUnitKey}
                      units={managedUnits}
                      userRoleBadge={profile?.role_badge || ""}
                      groupMembersList={groupMembersList}
                      canManage={canManage}
                      isAdmin={isGroupAdmin}
                      groupCode={activeGroup?.invite_code}
                      formatHebrewDate={formatHebrewDate}
                      onCreateCollection={() => openCreateItemModal()}
                      onEditCollection={openEditItemModal}
                      onDeleteCollection={handleDeleteItem}
                      onToggleUnitPaid={toggleCollectionPaid}
                      onProofSent={notifyPaymentReported}
                      amountOf={amountOf}
                      onSendUnitReminder={(col, unpaidUnits) =>
                        once(
                          `collection-${col.id}`,
                          sendCollectionReminder,
                          col,
                          unpaidUnits,
                        )
                      }
                    />
                  )}

                  {activeTab === "recommendations" && (
                    <RecommendationsView
                      recommendations={recommendations}
                      currentUser={currentUser}
                      canManage={canManage}
                      showExpired={showExpired}
                      groupCode={activeGroup?.invite_code}
                      formatHebrewDate={formatHebrewDate}
                      openCreateItemModal={openCreateItemModal}
                      openEditItemModal={openEditItemModal}
                      handleDeleteItem={handleDeleteItem}
                    />
                  )}

                  {activeTab === "contacts" && (
                    <ContactsView
                      contacts={contacts}
                      currentUser={currentUser}
                      canManage={canManage}
                      groupCode={activeGroup?.invite_code}
                      openCreateItemModal={openCreateItemModal}
                      openEditItemModal={openEditItemModal}
                      handleDeleteItem={handleDeleteItem}
                    />
                  )}

                  {activeTab === "tasks" && (
                    <TasksView
                      activeGroup={activeGroup}
                      currentUser={currentUser}
                      myUserId={myUserId}
                      displayName={profile?.display_name}
                      groupMembersList={groupMembersList}
                      events={events}
                      formatHebrewDate={formatHebrewDate}
                    />
                  )}

                  {activeTab === "rotations" && (
                    <RotationsView
                      key={activeGroup.id}
                      group={activeGroup}
                      members={groupMembersList}
                      myUserId={myUserId}
                      myName={profile?.display_name || ""}
                      isAdmin={isGroupAdmin}
                      signal={
                        notifications.filter((n) => n.tab === "rotations")
                          .length
                      }
                      formatDate={formatHebrewDate}
                      notify={(userIds, message, itemId) =>
                        notifyMembers(userIds, message, {
                          tab: "rotations",
                          itemId,
                        })
                      }
                    />
                  )}

                  {activeTab === "maintenance" && (
                    <MaintenanceView
                      assets={assets}
                      canManage={canManage}
                      openCreateAssetModal={openCreateAssetModal}
                      openEditAssetModal={openEditAssetModal}
                      handleDeleteAsset={handleDeleteAsset}
                      onMarkServicedToday={handleMarkServicedToday}
                      formatHebrewDate={formatHebrewDate}
                    />
                  )}

                  {activeTab === "attendance" &&
                    activeGroup?.type === "kindergarten" && (
                      <AttendanceView
                        activeGroup={activeGroup}
                        currentUser={currentUser}
                        userUnitKey={userUnitKey}
                        units={managedUnits}
                        myUserId={myUserId}
                        groupMembersList={groupMembersList}
                        isStaffOrAdmin={isStaffOrAdmin}
                      />
                    )}
                </>
              )}
            </main>
          )}
        </div>

        {/* WhatsApp Share Prompt Banner */}
        {sharePrompt && (
          <div
            dir={isRTL ? "rtl" : "ltr"}
            className="fixed bottom-20 left-3 right-3 max-w-md mx-auto z-50 bg-emerald-600 text-white p-3.5 rounded-2xl shadow-xl border border-emerald-500 flex items-center justify-between gap-3"
          >
            <div className="text-xs space-y-0.5">
              <p className="font-bold">{t("common.createdSuccess")}</p>
              <p className="text-emerald-100">
                {t("common.shareWhatsAppPrompt")}
              </p>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  shareToWhatsApp({
                    ...sharePrompt,
                    t,
                    groupCode: activeGroup?.invite_code || "",
                  });
                  setSharePrompt(null);
                }}
                className="bg-white text-emerald-700 hover:bg-emerald-50 px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm transition"
              >
                <Share2 size={14} /> {t("common.shareNow")}
              </button>

              <button
                type="button"
                onClick={() => setSharePrompt(null)}
                className="p-1 text-emerald-200 hover:text-white"
              >
                <X size={16} />
              </button>
            </div>
          </div>
        )}

        {unitPickerMember && activeGroup && (
          <UnitPickerModal
            key={unitPickerMember.user_id}
            group={activeGroup}
            member={unitPickerMember}
            units={unitData.units}
            isSelf={unitPickerMember.user_id === myUserId}
            isManager={isGroupAdmin}
            pendingName={
              unitData.requests.find(
                (r) => r.user_id === unitPickerMember.user_id,
              )?.name
            }
            onClose={() => setUnitPickerMember(null)}
            onSaved={handleUnitsPicked}
            onRequested={handleUnitRequested}
          />
        )}

        {showUnitsManager && activeGroup && isGroupAdmin && (
          <UnitsManagerModal
            group={activeGroup}
            units={unitData.units}
            requests={unitData.requests}
            members={groupMembersList}
            onChanged={refreshUnits}
            onRequestResolved={(request, unitName) =>
              notifyMembers(
                [request.user_id],
                ({ t }) => t("unitApproved", { unit: unitName }),
                { kind: "info" },
              )
            }
            collections={collections}
            amountOf={amountOf}
            formatDate={formatHebrewDate}
            onTenantsReplaced={reloadPaymentsAndUnits}
            onReplaceCode={replaceInviteCode}
            getInviteText={getInviteText}
            onRole={handleUnitRole}
            onClose={() => setShowUnitsManager(false)}
          />
        )}

        {/* Group Members List Modal */}
        {showMembersModal && activeGroup && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
            <div className="bg-white w-full max-w-sm p-5 rounded-2xl space-y-3 shadow-xl">
              <div className="flex justify-between items-center border-b pb-2">
                <h3 className="font-bold text-slate-800 text-base flex items-center gap-2">
                  <Users size={18} className="text-indigo-600" />{" "}
                  {t("common.members", { count: groupMembersList.length })}
                </h3>
                <button
                  onClick={() => setShowMembersModal(false)}
                  className="text-slate-400 hover:text-slate-600"
                >
                  <X size={18} />
                </button>
              </div>
              <p className="text-[11px] text-slate-500">
                {t("groupModal.privacy")}
              </p>

              {isGroupAdmin && unitData.enabled && (
                <button
                  type="button"
                  onClick={() => {
                    setShowMembersModal(false);
                    setShowUnitsManager(true);
                  }}
                  className="w-full bg-indigo-50 border border-indigo-200 text-indigo-700 py-2 rounded-xl text-xs font-bold"
                >
                  {t(`units.${activeGroup.type}.manageTitle`, {
                    count: unitData.units.length,
                  })}
                </button>
              )}

              {loadingMembers ? (
                <div className="py-6 text-center text-xs text-slate-400">
                  {t("groupModal.loadingMembers")}
                </div>
              ) : (
                <div className="space-y-2 max-h-64 overflow-y-auto">
                  {groupMembersList.map((m) => {
                    const mName =
                      m.profiles?.display_name || t("stored.groupMember");
                    const mUnit = m.unit_key
                      ? `${t("units.unitPrefix")} ${m.unit_key}`
                      : "";
                    const mRel = m.member_relation
                      ? `(${displayStored(m.member_relation, t)})`
                      : "";
                    const isSelf = m.user_id === session?.user?.id;

                    return (
                      <div
                        key={m.id}
                        className="flex justify-between items-center bg-slate-50 p-2.5 rounded-xl border border-slate-200"
                      >
                        <div>
                          <div className="font-bold text-xs text-slate-800 flex items-center gap-1.5">
                            <span>{mName}</span>
                            {isSelf && (
                              <span className="text-[10px] text-indigo-600">
                                {t("common.youSuffix")}
                              </span>
                            )}
                          </div>
                          {(mUnit || mRel) && (
                            <div className="text-[11px] text-indigo-600 font-medium">
                              {mUnit} {mRel}
                            </div>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5">
                          <span
                            className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                              m.role === "admin"
                                ? "bg-amber-100 text-amber-800"
                                : "bg-slate-200 text-slate-600"
                            }`}
                          >
                            {m.role === "admin"
                              ? t("common.admin")
                              : t("common.member")}
                          </span>

                          {isGroupAdmin && managedUnits && (
                            <button
                              type="button"
                              onClick={() => {
                                setShowMembersModal(false);
                                setUnitPickerMember(m);
                              }}
                              title={t("units.pickForMember", { name: mName })}
                              aria-label={t("units.pickForMember", {
                                name: mName,
                              })}
                              className="p-1 text-slate-400 hover:text-indigo-600"
                            >
                              <Link2 size={14} />
                            </button>
                          )}

                          {isGroupAdmin && !isSelf && (
                            <>
                              <button
                                onClick={() => toggleMemberRole(m)}
                                className="p-1 text-slate-400 hover:text-indigo-600"
                              >
                                <UserCheck size={14} />
                              </button>
                              <button
                                onClick={() => removeMemberFromGroup(m)}
                                className="p-1 text-slate-400 hover:text-rose-600"
                              >
                                <Trash2 size={14} />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <button
                type="button"
                onClick={() => setShowMembersModal(false)}
                className="w-full bg-slate-100 hover:bg-slate-200 text-slate-700 py-2 rounded-xl text-xs font-bold"
              >
                {t("common.close")}
              </button>
            </div>
          </div>
        )}

        {/* Profile / Per-Group Membership Modal */}
        {showProfileModal && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
            <form
              onSubmit={handleSaveProfile}
              className="bg-white w-full max-w-sm p-5 rounded-2xl space-y-3 shadow-xl"
            >
              <h3 className="font-bold text-slate-800 text-lg flex items-center gap-2">
                <UserCog size={20} className="text-indigo-600 shrink-0" />
                <span>
                  {t("membership.title", { group: activeGroup?.name || "" })}
                </span>
              </h3>
              <div>
                <label className="text-xs font-bold text-slate-600">
                  {t("membership.displayName")}
                </label>
                <input
                  type="text"
                  required
                  value={editProfileName}
                  onChange={(e) => setEditProfileName(e.target.value)}
                  className="w-full border p-2.5 rounded-xl text-sm mt-1"
                />
              </div>
              {unitData.enabled ? (
                <div>
                  <span className="text-xs font-bold text-slate-600">
                    {t(`units.${activeGroup.type}.mine`)}
                  </span>
                  <div className="flex items-center justify-between gap-2 border border-slate-200 bg-slate-50 p-2.5 rounded-xl text-sm mt-1">
                    <span className="font-bold text-indigo-700">
                      {unitData.myUnits.map((u) => u.unitName).join(", ") ||
                        (managedUnits
                          ? t("units.noneChosen")
                          : t("units.noListYet"))}
                    </span>
                    {managedUnits && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowProfileModal(false);
                          openMyUnitPicker();
                        }}
                        className="text-xs font-bold text-indigo-600 underline"
                      >
                        {t("units.change")}
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div>
                  <label className="text-xs font-bold text-slate-600">
                    {t("membership.unit")}
                  </label>
                  <input
                    type="text"
                    placeholder={t("membership.unitPlaceholder")}
                    value={editUnitKey}
                    onChange={(e) => setEditUnitKey(e.target.value)}
                    className="w-full border p-2.5 rounded-xl text-sm mt-1 font-bold text-indigo-700"
                  />
                </div>
              )}
              <div>
                <label className="text-xs font-bold text-slate-600">
                  {t("membership.relation")}
                </label>
                <input
                  type="text"
                  placeholder={t("membership.relationPlaceholder")}
                  value={editMemberRelation}
                  onChange={(e) => setEditMemberRelation(e.target.value)}
                  className="w-full border p-2.5 rounded-xl text-sm mt-1"
                />
              </div>
              <div className="flex gap-2 pt-2">
                <button
                  type="submit"
                  className="flex-1 bg-indigo-600 text-white py-2 rounded-xl text-sm font-bold"
                >
                  {t("common.saveChanges")}
                </button>
                <button
                  type="button"
                  onClick={() => setShowProfileModal(false)}
                  className="px-4 py-2 bg-slate-100 text-slate-600 rounded-xl text-sm"
                >
                  {t("common.cancel")}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Password Reset Modal */}
        {showResetPasswordModal && (
          <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50">
            <form
              onSubmit={handleUpdateNewPassword}
              className="bg-white w-full max-w-sm p-5 rounded-2xl space-y-3 shadow-xl"
            >
              <h3 className="font-bold text-slate-800 text-lg">
                {t("passwordModal.title")}
              </h3>
              <p className="text-xs text-slate-500">
                {t("passwordModal.body")}
              </p>
              <input
                type="password"
                required
                minLength={6}
                placeholder={t("passwordModal.placeholder")}
                value={newPasswordInput}
                onChange={(e) => setNewPasswordInput(e.target.value)}
                className="w-full border p-2.5 rounded-xl text-sm"
              />
              <button
                type="submit"
                className="w-full bg-indigo-600 text-white py-2.5 rounded-xl text-sm font-bold"
              >
                {t("passwordModal.submit")}
              </button>
            </form>
          </div>
        )}

        {/* Join Group Modal */}
        {showJoinModal && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
            <form
              onSubmit={handleJoinByCode}
              className="bg-white w-full max-w-sm p-5 rounded-2xl space-y-3 shadow-xl"
            >
              <h3 className="font-bold text-slate-800 text-lg flex items-center gap-2">
                <KeyRound size={20} className="text-emerald-600" />{" "}
                {t("groupModal.joinTitle")}
              </h3>
              {joinError && (
                <div className="bg-rose-50 text-rose-700 text-xs p-2.5 rounded-xl border border-rose-200">
                  {joinError}
                </div>
              )}
              <input
                type="text"
                required
                placeholder="QG-XXXXXX"
                value={joinCodeInput}
                onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                className="w-full border p-3 rounded-xl text-center font-mono text-base tracking-widest uppercase"
              />
              <div className="flex gap-2 pt-2">
                <button
                  type="submit"
                  className="flex-1 bg-emerald-600 text-white py-2.5 rounded-xl text-sm font-bold"
                >
                  {t("common.join")}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    pendingDeepLinkRef.current = null;
                    setShowJoinModal(false);
                  }}
                  className="px-4 py-2.5 bg-slate-100 text-slate-600 rounded-xl text-sm"
                >
                  {t("common.cancel")}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Asset Modal */}
        {showAssetModal && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
            <form
              onSubmit={(e) => once("asset", handleSaveAsset, e)}
              className="bg-white w-full max-w-sm p-5 rounded-2xl space-y-3 shadow-xl"
            >
              <div className="flex justify-between items-center border-b pb-2">
                <h3 className="font-bold text-slate-800 text-base">
                  {editingAsset
                    ? t("assetModal.editTitle")
                    : t("assetModal.newTitle")}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowAssetModal(false)}
                  className="text-slate-400 hover:text-slate-600"
                >
                  <X size={18} />
                </button>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-600">
                  {t("assetModal.name")}
                </label>
                <input
                  type="text"
                  required
                  placeholder={t("assetModal.namePlaceholder")}
                  value={formAssetName}
                  onChange={(e) => setFormAssetName(e.target.value)}
                  className="w-full border p-2.5 rounded-xl text-sm mt-1"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-600">
                  {t("assetModal.category")}
                </label>
                <select
                  value={formAssetCategory}
                  onChange={(e) => setFormAssetCategory(e.target.value)}
                  className="w-full border p-2.5 rounded-xl text-sm bg-white mt-1"
                >
                  <option value="מוצרי חשמל">
                    ⚡ {displayStored("מוצרי חשמל", t)}
                  </option>
                  <option value="רכב ותחבורה">
                    🚗 {displayStored("רכב ותחבורה", t)}
                  </option>
                  <option value="תשתיות הבית">
                    🏠 {displayStored("תשתיות הבית", t)}
                  </option>
                  <option value="ביטוחים ואחריות">
                    🛡️ {displayStored("ביטוחים ואחריות", t)}
                  </option>
                  <option value="בריאות וגוף-נפש">
                    🩺 {displayStored("בריאות וגוף-נפש", t)}
                  </option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-xs font-bold text-slate-600">
                    {t("assetModal.interval")}
                  </label>
                  <input
                    type="number"
                    required
                    min="1"
                    value={formAssetInterval}
                    onChange={(e) => setFormAssetInterval(e.target.value)}
                    className="w-full border p-2.5 rounded-xl text-sm mt-1"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-600">
                    {t("assetModal.lastService")}
                  </label>
                  <input
                    type="date"
                    value={formAssetLastDate}
                    onChange={(e) => setFormAssetLastDate(e.target.value)}
                    className="w-full border p-2 rounded-xl text-xs mt-1"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-600">
                  {t("assetModal.notes")}
                </label>
                <textarea
                  placeholder={t("assetModal.notesPlaceholder")}
                  value={formAssetNotes}
                  onChange={(e) => setFormAssetNotes(e.target.value)}
                  className="w-full border p-2.5 rounded-xl text-sm mt-1"
                  rows={2}
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="submit"
                  disabled={isBusy("asset")}
                  className="flex-1 bg-indigo-600 text-white py-2 rounded-xl text-sm font-bold disabled:opacity-60"
                >
                  {isBusy("asset") ? t("common.saving") : t("common.save")}
                </button>
                <button
                  type="button"
                  onClick={() => setShowAssetModal(false)}
                  className="px-4 py-2 bg-slate-100 text-slate-600 rounded-xl text-sm"
                >
                  {t("common.cancel")}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Create/Edit Item Modal */}
        {showItemModal && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
            <form
              onSubmit={handleSaveItem}
              className="bg-white w-full max-w-sm p-5 rounded-2xl space-y-3 shadow-xl max-h-[90vh] overflow-y-auto"
            >
              <h3 className="font-bold text-slate-800 text-lg">
                {editingItem
                  ? t("itemModal.edit")
                  : activeTab === "polls"
                    ? activeGroup?.type === "family"
                      ? t("itemModal.newFamilyPoll")
                      : t("itemModal.newPoll")
                    : activeTab === "events"
                      ? t("itemModal.newEvent")
                      : activeTab === "collections"
                        ? t("itemModal.newCollection")
                        : activeTab === "supplies"
                          ? t("itemModal.newSupply")
                          : t("itemModal.newItem")}
              </h3>

              <div className="relative">
                <input
                  type="text"
                  required
                  placeholder={
                    activeTab === "polls"
                      ? labels.pollsQuestionPlaceholder
                      : activeTab === "exchange"
                        ? labels.exchangeItemPlaceholder
                        : activeTab === "supplies"
                          ? t("itemModal.supplyPlaceholder")
                          : activeTab === "collections"
                            ? t("itemModal.collectionPlaceholder")
                            : activeTab === "contacts"
                              ? t("itemModal.contactPlaceholder")
                              : activeTab === "events"
                                ? t("itemModal.eventPlaceholder")
                                : t("itemModal.titlePlaceholder")
                  }
                  value={formTitle}
                  onChange={(e) => {
                    const val = e.target.value;
                    setFormTitle(val);
                    if (isShoppingMode) {
                      searchRealProducts(val);
                    }
                  }}
                  className="w-full border p-2.5 rounded-xl text-sm"
                  autoComplete="off"
                />

                {isShoppingMode && filteredCatalogSuggestions.length > 0 && (
                  <div className="absolute top-full inset-x-0 bg-white border border-slate-200 rounded-xl shadow-lg mt-1 z-30 max-h-48 overflow-y-auto">
                    {filteredCatalogSuggestions.map((prod, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          setFormTitle(prod.name);
                          const summary = prod.allOffers
                            .slice(0, 3)
                            .map((o) => `${o.chain}: ${o.price.toFixed(2)} ₪`)
                            .join(" | ");
                          setFormDesc(summary);
                          setFilteredCatalogSuggestions([]);
                        }}
                        className={`w-full ${isRTL ? "text-right" : "text-left"} px-3 py-2 text-xs hover:bg-indigo-50 flex justify-between items-center border-b border-slate-100 last:border-none gap-2`}
                      >
                        <span className="font-bold text-slate-800 truncate">
                          {prod.name}
                        </span>
                        <span className="text-[11px] bg-emerald-50 text-emerald-700 font-bold px-2 py-0.5 rounded-md shrink-0">
                          {t("itemModal.priceFrom", {
                            price: prod.cheapestPrice.toFixed(2),
                            store: prod.cheapestChain,
                          })}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {activeTab === "collections" ? (
                <>
                  <div>
                    <label className="text-xs font-bold text-slate-600">
                      {t("itemModal.amount")}
                    </label>
                    <input
                      type="number"
                      required
                      min="1"
                      placeholder="50"
                      value={formCategory}
                      onChange={(e) => setFormCategory(e.target.value)}
                      className="w-full border p-2.5 rounded-xl text-sm mt-1"
                    />
                  </div>
                  {managedUnits && activeGroup.type === "building" && (
                    <div>
                      <span className="text-xs font-bold text-slate-600">
                        {t("roles.whoPays")}
                      </span>
                      <div className="grid grid-cols-2 gap-2 mt-1">
                        {["resident", "owner"].map((payer) => (
                          <button
                            key={payer}
                            type="button"
                            aria-pressed={formPayer === payer}
                            onClick={() => setFormPayer(payer)}
                            className={`py-2 rounded-xl text-xs font-bold border ${
                              formPayer === payer
                                ? "bg-indigo-600 text-white border-indigo-600"
                                : "bg-white text-slate-600 border-slate-200"
                            }`}
                          >
                            {payer === "owner"
                              ? t("roles.ownersOnly")
                              : t("roles.residents")}
                          </button>
                        ))}
                      </div>
                      {formPayer === "owner" && (
                        <p className="text-[11px] text-slate-500 mt-1">
                          {t("roles.ownersOnlyHint")}
                        </p>
                      )}
                    </div>
                  )}
                  {managedUnits &&
                    // The same rule as in the database
                    (!editingItem ||
                      isGroupAdmin ||
                      editingItem.owner_id === myUserId) && (
                      <DifferentAmounts
                        key={editingItem?.id || "new"}
                        units={managedUnits}
                        regularAmount={formCategory}
                        value={formAmounts}
                        onChange={setFormAmounts}
                        previous={paymentsToCopyFrom()}
                        followingCount={
                          editingItem
                            ? followingInstallments(editingItem).length
                            : 0
                        }
                        applyToFollowing={applyToFollowing}
                        onApplyToFollowing={setApplyToFollowing}
                      />
                    )}
                  <div>
                    <label className="text-xs font-bold text-slate-600">
                      {t("itemModal.paymentLink")}
                    </label>
                    <input
                      type="text"
                      placeholder="https://payboxapp.page.link/..."
                      value={formExtra}
                      onChange={(e) => setFormExtra(e.target.value)}
                      className="w-full border p-2.5 rounded-xl text-sm mt-1 text-start"
                      dir="ltr"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-slate-600">
                      {t("itemModal.dueDate")}
                    </label>
                    <input
                      type="date"
                      value={formExpiresAt}
                      onChange={(e) => setFormExpiresAt(e.target.value)}
                      className="w-full border p-2 rounded-xl text-xs mt-1"
                    />
                  </div>

                  {!editingItem && (
                    <div className="bg-indigo-50/70 p-3 rounded-xl border border-indigo-200 space-y-2.5">
                      <label className="flex items-center justify-between gap-2 cursor-pointer">
                        <div className="space-y-0.5">
                          <span className="text-xs font-bold text-indigo-950 block">
                            {t("itemModal.recurring")}
                          </span>
                          <span className="text-[11px] text-indigo-700 block">
                            {t("itemModal.recurringHint")}
                          </span>
                        </div>
                        <input
                          type="checkbox"
                          checked={isRecurringCollection}
                          onChange={(e) =>
                            setIsRecurringCollection(e.target.checked)
                          }
                          className="w-4 h-4 accent-indigo-600 rounded shrink-0"
                        />
                      </label>

                      {isRecurringCollection && (
                        <div className="space-y-2 pt-1 border-t border-indigo-200/80">
                          <div className="flex items-center justify-between gap-2">
                            <label className="text-xs font-bold text-slate-700">
                              {t("itemModal.monthsCount")}
                            </label>
                            <input
                              type="number"
                              min="2"
                              max="24"
                              value={recurringMonthsCount}
                              onChange={(e) =>
                                setRecurringMonthsCount(e.target.value)
                              }
                              className="w-24 border bg-white px-2.5 py-1.5 rounded-lg text-xs font-bold text-center"
                            />
                          </div>

                          <div className="flex gap-1.5 flex-wrap">
                            {[
                              { label: t("itemModal.months10"), months: 10 },
                              { label: t("itemModal.months6"), months: 6 },
                              { label: t("itemModal.months3"), months: 3 },
                            ].map((preset) => (
                              <button
                                key={preset.months}
                                type="button"
                                onClick={() =>
                                  setRecurringMonthsCount(String(preset.months))
                                }
                                className={`text-[11px] px-2.5 py-1 rounded-lg border transition ${
                                  Number(recurringMonthsCount) === preset.months
                                    ? "bg-indigo-600 text-white border-indigo-600 font-bold"
                                    : "bg-white text-slate-600 border-slate-200 hover:bg-slate-100"
                                }`}
                              >
                                {preset.label}
                              </button>
                            ))}
                          </div>

                          <div className="space-y-1.5 pt-1">
                            <span className="text-xs font-bold text-slate-700 block">
                              {t("itemModal.billingDay")}
                            </span>
                            <div className="flex gap-1.5 flex-wrap">
                              {[1, 10, 15].map((day) => (
                                <button
                                  key={day}
                                  type="button"
                                  onClick={() =>
                                    setRecurringBillingDay(String(day))
                                  }
                                  className={`text-[11px] px-2.5 py-1 rounded-lg border transition ${
                                    Number(recurringBillingDay) === day
                                      ? "bg-indigo-600 text-white border-indigo-600 font-bold"
                                      : "bg-white text-slate-600 border-slate-200 hover:bg-slate-100"
                                  }`}
                                >
                                  {t("itemModal.dayOfMonth", { day })}
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </>
              ) : activeTab === "polls" ? (
                <div>
                  <label className="text-xs font-bold text-slate-600">
                    {t("itemModal.pollOptions")}
                  </label>
                  <textarea
                    required
                    value={pollOptionsText}
                    onChange={(e) => setPollOptionsText(e.target.value)}
                    className="w-full border p-2.5 rounded-xl text-sm mt-1"
                    rows={4}
                  />
                </div>
              ) : activeTab === "events" ? (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[11px] font-bold text-slate-600">
                        {t("itemModal.startDate")}
                      </label>
                      <input
                        type="date"
                        required
                        value={formCategory}
                        onChange={(e) => {
                          const val = e.target.value;
                          setFormCategory(val);
                          if (!formEndDate || formEndDate < val) {
                            setFormEndDate(val);
                          }
                          if (!editingItem) setFormExpiresAt(val);
                        }}
                        className="w-full border p-2 rounded-xl text-xs mt-1"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-slate-600">
                        {t("itemModal.endDate")}
                      </label>
                      <input
                        type="date"
                        min={formCategory}
                        value={formEndDate}
                        onChange={(e) => {
                          setFormEndDate(e.target.value);
                          if (!editingItem) setFormExpiresAt(e.target.value);
                        }}
                        className="w-full border p-2 rounded-xl text-xs mt-1"
                      />
                    </div>
                  </div>

                  {(!formEndDate || formEndDate === formCategory) && (
                    <div>
                      <label className="text-[11px] font-bold text-slate-600">
                        {t("itemModal.startTime")}
                      </label>
                      <input
                        type="time"
                        required
                        value={formEventTime}
                        onChange={(e) => setFormEventTime(e.target.value)}
                        className="w-full border p-2 rounded-xl text-xs mt-1"
                      />
                    </div>
                  )}

                  <input
                    type="text"
                    placeholder={t("itemModal.location")}
                    value={formExtra}
                    onChange={(e) => setFormExtra(e.target.value)}
                    className="w-full border p-2.5 rounded-xl text-sm"
                  />
                  <textarea
                    placeholder={t("itemModal.eventDetails")}
                    value={formDesc}
                    onChange={(e) => setFormDesc(e.target.value)}
                    className="w-full border p-2.5 rounded-xl text-sm"
                    rows={2}
                  />

                  <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-2">
                    <label className="text-xs font-bold text-slate-700">
                      {t("itemModal.checklist")}
                    </label>
                    <div className="space-y-1.5 max-h-32 overflow-y-auto">
                      {formChecklist.map((chk) => (
                        <div
                          key={chk.id}
                          className="flex justify-between items-center text-xs bg-white p-2 rounded-lg border"
                        >
                          <span>{chk.item}</span>
                          <button
                            type="button"
                            onClick={() =>
                              setFormChecklist(
                                formChecklist.filter((c) => c.id !== chk.id),
                              )
                            }
                            className="text-rose-500 hover:text-rose-700"
                          >
                            <X size={14} />
                          </button>
                        </div>
                      ))}
                    </div>
                    <div className="flex gap-1.5 pt-1">
                      <input
                        type="text"
                        placeholder={t("itemModal.checklistPlaceholder")}
                        value={newChecklistInput}
                        onChange={(e) => setNewChecklistInput(e.target.value)}
                        className="flex-1 border bg-white px-2 py-1.5 rounded-lg text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!newChecklistInput.trim()) return;
                          setFormChecklist([
                            ...formChecklist,
                            {
                              id: Date.now(),
                              item: newChecklistInput.trim(),
                              assignedTo: null,
                            },
                          ]);
                          setNewChecklistInput("");
                        }}
                        className="bg-indigo-600 text-white px-3 py-1.5 rounded-lg text-xs font-bold"
                      >
                        {t("itemModal.add")}
                      </button>
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <input
                    type="text"
                    list={
                      activeTab === "exchange" && activeGroup?.type === "family"
                        ? "exchange-category-suggestions"
                        : undefined
                    }
                    placeholder={
                      activeTab === "announcements"
                        ? labels.announcementsRolePlaceholder
                        : activeTab === "supplies"
                          ? t("itemModal.supplyCategory")
                          : activeTab === "exchange"
                            ? labels.exchangeCatPlaceholder
                            : activeTab === "contacts"
                              ? labels.contactsRolePlaceholder
                              : t("itemModal.category")
                    }
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value)}
                    className="w-full border p-2.5 rounded-xl text-sm"
                    autoComplete="off"
                  />
                  {activeTab === "exchange" &&
                    activeGroup?.type === "family" && (
                      <datalist id="exchange-category-suggestions">
                        {Array.from(
                          new Set([
                            ...[
                              "כללי",
                              "חלב וביצים",
                              "פירות וירקות",
                              "מזווה",
                              "בשר ודגים",
                              "ניקיון ופארם",
                            ].map((cat) => displayStored(cat, t)),
                            ...exchangeItems
                              .map((it) => displayStored(it.category, t))
                              .filter(Boolean),
                          ]),
                        ).map((cat) => (
                          <option key={cat} value={cat} />
                        ))}
                      </datalist>
                    )}
                  {(activeTab === "recommendations" ||
                    activeTab === "contacts") && (
                    <input
                      type="text"
                      required={activeTab === "contacts"}
                      placeholder={
                        activeTab === "contacts"
                          ? t("itemModal.phone")
                          : t("itemModal.phoneOrLocation")
                      }
                      value={formExtra}
                      onChange={(e) => setFormExtra(e.target.value)}
                      className="w-full border p-2.5 rounded-xl text-sm"
                    />
                  )}
                  <textarea
                    placeholder={
                      activeTab === "exchange"
                        ? labels.exchangeDescPlaceholder
                        : activeTab === "supplies"
                          ? t("itemModal.supplyNote")
                          : t("itemModal.description")
                    }
                    value={formDesc}
                    onChange={(e) => setFormDesc(e.target.value)}
                    className="w-full border p-2.5 rounded-xl text-sm"
                    rows={2}
                  />
                </>
              )}

              {[
                "announcements",
                "exchange",
                "supplies",
                "events",
                "polls",
                "recommendations",
              ].includes(activeTab) && (
                <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-2">
                  <label className="text-xs font-bold text-slate-700 flex items-center gap-1">
                    <Clock size={13} className="text-indigo-600" />{" "}
                    {t("itemModal.expiry")}
                  </label>
                  <div className="flex gap-1.5 flex-wrap">
                    {[
                      { label: t("itemModal.days3"), days: 3 },
                      { label: t("itemModal.week"), days: 7 },
                      { label: t("itemModal.month"), days: 30 },
                      { label: t("itemModal.noExpiry"), days: null },
                    ].map((opt) => {
                      const isSelected =
                        opt.days === null
                          ? !formExpiresAt
                          : formExpiresAt === getFutureDateString(opt.days);

                      return (
                        <button
                          key={opt.label}
                          type="button"
                          onClick={() => setQuickExpiryDays(opt.days)}
                          className={`text-[11px] border px-2.5 py-1 rounded-lg transition ${
                            isSelected
                              ? "bg-indigo-50 border-indigo-500 text-indigo-700 font-bold shadow-xs"
                              : "bg-white border-slate-200 text-slate-600 hover:bg-slate-100"
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                  <input
                    type="date"
                    value={formExpiresAt}
                    onChange={(e) => setFormExpiresAt(e.target.value)}
                    className="w-full border bg-white p-1.5 rounded-lg text-xs"
                  />
                </div>
              )}

              <div className="flex gap-2 pt-2">
                <button
                  type="submit"
                  disabled={isSaving}
                  className="flex-1 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white py-2 rounded-xl text-sm font-bold transition flex items-center justify-center gap-2"
                >
                  {isSaving ? t("common.saving") : t("common.save")}
                </button>
                <button
                  type="button"
                  onClick={() => setShowItemModal(false)}
                  className="px-4 py-2 bg-slate-100 text-slate-600 rounded-xl text-sm"
                >
                  {t("common.cancel")}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Group Modal */}
        {showGroupModal && (
          <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50">
            <form
              onSubmit={(e) => once("group", handleSaveGroup, e)}
              className="bg-white w-full max-w-sm p-5 rounded-2xl space-y-3 shadow-2xl max-h-[85vh] overflow-y-auto"
            >
              <div className="flex justify-between items-center border-b pb-2">
                <h3 className="font-bold text-slate-800 text-lg">
                  {editingGroup
                    ? t("groupModal.editTitle")
                    : t("groupModal.newTitle")}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowGroupModal(false)}
                  className="text-slate-400 hover:text-slate-600 p-1"
                >
                  <X size={18} />
                </button>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-600">
                  {t("groupModal.name")}
                </label>
                <input
                  type="text"
                  required
                  placeholder={t("groupModal.namePlaceholder")}
                  value={groupName}
                  onChange={(e) => setGroupName(e.target.value)}
                  className="w-full border p-2.5 rounded-xl text-sm mt-1"
                />
              </div>

              {editingGroup && (
                <div>
                  <span className="text-xs font-bold text-slate-600">
                    {t("inviteCode.title")}
                  </span>
                  <div className="flex items-center justify-between gap-2 border border-slate-200 bg-slate-50 p-2.5 rounded-xl text-sm mt-1">
                    <span dir="ltr" className="font-mono font-bold">
                      {editingGroup.invite_code}
                    </span>
                    <button
                      type="button"
                      disabled={isBusy("code")}
                      onClick={() => once("code", handleReplaceCode)}
                      className="text-xs font-bold text-indigo-600 underline disabled:opacity-50"
                    >
                      {t("inviteCode.replace")}
                    </button>
                  </div>
                </div>
              )}

              <div>
                <label className="text-xs font-bold text-slate-600">
                  {t("groupModal.type")}
                </label>
                <select
                  value={groupType}
                  onChange={(e) => handleGroupTypeChange(e.target.value)}
                  className="w-full border p-2.5 rounded-xl text-sm bg-white mt-1"
                >
                  <option value="building">
                    {t("groupModal.typeBuilding")}
                  </option>
                  <option value="kindergarten">
                    {t("groupModal.typeKindergarten")}
                  </option>
                  <option value="family">{t("groupModal.typeFamily")}</option>
                  <option value="general">{t("groupModal.typeGeneral")}</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-600">
                  {t("groupModal.subtitle")}
                </label>
                <input
                  type="text"
                  placeholder={t("groupModal.subtitlePlaceholder")}
                  value={groupSubtitle}
                  onChange={(e) => setGroupSubtitle(e.target.value)}
                  className="w-full border p-2.5 rounded-xl text-sm mt-1"
                />
              </div>

              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-3">
                {ALL_TABS_CONFIG.filter(
                  (tab) =>
                    !groupEnabledTabs.includes(tab.id) &&
                    (tab.id !== "attendance" || groupType === "kindergarten"),
                ).length > 0 && (
                  <div className="pb-2.5 border-b border-slate-200">
                    <span className="text-[11px] font-bold text-indigo-700 block mb-1.5">
                      {t("groupModal.addTabs")}
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {ALL_TABS_CONFIG.filter(
                        (tab) =>
                          !groupEnabledTabs.includes(tab.id) &&
                          (tab.id !== "attendance" ||
                            groupType === "kindergarten"),
                      ).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() =>
                            setGroupEnabledTabs([...groupEnabledTabs, tab.id])
                          }
                          className="text-[11px] bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 px-2.5 py-1.5 rounded-xl font-bold flex items-center gap-1 transition"
                        >
                          <Plus size={12} /> {tab.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <label className="text-xs font-bold text-slate-700 block">
                  {t("groupModal.tabOrder", {
                    count: groupEnabledTabs.length,
                  })}
                </label>

                <div className="space-y-1.5 max-h-48 overflow-y-auto">
                  {groupEnabledTabs.map((tabId, index) => {
                    const tabObj = ALL_TABS_CONFIG.find(
                      (item) => item.id === tabId,
                    );
                    if (!tabObj) return null;
                    const TabIcon = tabObj.icon;
                    const isAdminOnly = groupAdminOnlyTabs.includes(tabObj.id);

                    return (
                      <div
                        key={tabObj.id}
                        className="flex items-center justify-between text-xs text-slate-700 bg-white p-2 rounded-xl border border-slate-200 shadow-sm gap-1.5"
                      >
                        <span className="font-bold flex items-center gap-1.5 min-w-0 truncate">
                          <TabIcon
                            size={14}
                            className="text-indigo-600 shrink-0"
                          />{" "}
                          <span className="truncate">{tabObj.label}</span>
                        </span>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              setGroupAdminOnlyTabs((prev) =>
                                prev.includes(tabObj.id)
                                  ? prev.filter((id) => id !== tabObj.id)
                                  : [...prev, tabObj.id],
                              )
                            }
                            className={`px-1.5 py-1 rounded-lg transition text-[10px] font-bold border ${
                              isAdminOnly
                                ? "bg-amber-100 text-amber-800 border-amber-300"
                                : "bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200"
                            }`}
                            title={
                              isAdminOnly
                                ? t("groupModal.managersOnlyHint")
                                : t("groupModal.everyoneHint")
                            }
                          >
                            {isAdminOnly
                              ? t("groupModal.managers")
                              : t("groupModal.everyone")}
                          </button>

                          <button
                            type="button"
                            disabled={index === 0}
                            onClick={() => {
                              const newTabs = [...groupEnabledTabs];
                              const temp = newTabs[index];
                              newTabs[index] = newTabs[index - 1];
                              newTabs[index - 1] = temp;
                              setGroupEnabledTabs(newTabs);
                            }}
                            className="p-1.5 bg-slate-100 hover:bg-slate-200 rounded-lg disabled:opacity-30 transition font-bold"
                          >
                            ▲
                          </button>
                          <button
                            type="button"
                            disabled={index === groupEnabledTabs.length - 1}
                            onClick={() => {
                              const newTabs = [...groupEnabledTabs];
                              const temp = newTabs[index];
                              newTabs[index] = newTabs[index + 1];
                              newTabs[index + 1] = temp;
                              setGroupEnabledTabs(newTabs);
                            }}
                            className="p-1.5 bg-slate-100 hover:bg-slate-200 rounded-lg disabled:opacity-30 transition font-bold"
                          >
                            ▼
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (groupEnabledTabs.length === 1) {
                                alert(t("errors.lastTab"));
                                return;
                              }
                              setGroupEnabledTabs(
                                groupEnabledTabs.filter(
                                  (id) => id !== tabObj.id,
                                ),
                              );
                              setGroupAdminOnlyTabs((prev) =>
                                prev.filter((id) => id !== tabObj.id),
                              );
                            }}
                            className="text-rose-500 hover:text-rose-700 p-1.5 hover:bg-rose-50 rounded-lg transition"
                          >
                            <X size={14} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="submit"
                  disabled={isBusy("group")}
                  className="flex-1 bg-indigo-600 text-white py-2.5 rounded-xl text-sm font-bold disabled:opacity-60"
                >
                  {isBusy("group")
                    ? t("common.saving")
                    : t("common.saveChanges")}
                </button>
                <button
                  type="button"
                  onClick={() => setShowGroupModal(false)}
                  className="px-4 py-2.5 bg-slate-100 text-slate-600 rounded-xl text-sm"
                >
                  {t("common.cancel")}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Bottom Navigation */}
        {activeGroup && (
          <nav className="fixed bottom-0 w-full max-w-md bg-white border-t border-slate-200 flex overflow-x-auto [scrollbar-width:none] py-2 px-0.5 z-20">
            {ALL_TABS_CONFIG.filter((tab) =>
              activeGroupEnabledTabs.includes(tab.id),
            ).map((tab) => {
              const Icon =
                tab.id === "exchange" && activeGroup.type === "family"
                  ? ShoppingCart
                  : tab.id === "polls" && activeGroup.type === "family"
                    ? Utensils
                    : tab.icon;

              const badgeCount = getTabBadgeCount(tab.id);
              const active = activeTab === tab.id;
              const dynamicLabel =
                tab.id === "announcements"
                  ? labels.announcementsNav
                  : tab.id === "exchange"
                    ? labels.exchangeNav
                    : tab.id === "supplies"
                      ? t("tabs.supplies")
                      : tab.id === "events"
                        ? t("tabs.events")
                        : tab.id === "polls"
                          ? labels.pollsNav
                          : tab.id === "collections"
                            ? t("tabs.collections")
                            : tab.id === "recommendations"
                              ? t("tabs.recommendations")
                              : tab.id === "tasks"
                                ? t("tabs.tasks")
                                : tab.id === "rotations"
                                  ? t("tabs.rotations")
                                  : tab.id === "maintenance"
                                    ? t("tabs.maintenance")
                                    : tab.id === "attendance"
                                      ? t("tabs.attendance")
                                      : t("tabs.contacts");

              return (
                <button
                  key={tab.id}
                  ref={active ? scrollTabIntoView : undefined}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex flex-col items-center flex-1 shrink-0 basis-auto whitespace-nowrap py-1 px-1 rounded-xl transition relative ${
                    active
                      ? "text-indigo-600 font-bold"
                      : "text-slate-400 hover:text-slate-600"
                  }`}
                >
                  <div className="relative">
                    <Icon size={17} />
                    {badgeCount > 0 && (
                      <span className="absolute -top-1.5 -right-2 bg-rose-500 text-white text-[9px] font-bold min-w-4 h-4 px-1 rounded-full flex items-center justify-center shadow-sm">
                        {badgeCount}
                      </span>
                    )}
                  </div>
                  <span className="text-[9px] mt-1">{dynamicLabel}</span>
                </button>
              );
            })}
          </nav>
        )}

        <WeeklySummaryModal
          isOpen={showWeeklySummaryModal}
          onClose={() => setShowWeeklySummaryModal(false)}
          activeGroup={activeGroup}
          events={events}
          tasks={tasks}
          announcements={announcements}
          formatHebrewDate={formatHebrewDate}
        />
      </div>
    </div>
  );
}

export default function App() {
  return (
    <LanguageProvider>
      <AppContent />
    </LanguageProvider>
  );
}
