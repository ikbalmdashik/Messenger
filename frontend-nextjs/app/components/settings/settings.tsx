"use client";

import React, { useCallback, useEffect, useState } from "react";

import axios from "axios";
import { useRouter } from "next/navigation";

import {
  Avatar,
  Box,
  Flex,
  Heading,
  IconButton,
  Text,
} from "@radix-ui/themes";

import {
  ArrowLeft,
  Ban,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  UsersRound,
  MonitorSmartphone,
  ShieldAlert,
  UserRound,
  Users,
} from "lucide-react";

import API_ENDPOINTS, {
  GetUserByTokenResponse,
  MyProfile,
} from "@/app/routes/api";
import { toast } from "sonner";
import { getErrorMessage } from "@/app/lib/apiError";
import { logoutAndRedirect } from "@/app/lib/session";
import Routes from "@/app/routes/routes";

import FullScreenSpinner from "../spinner";
import AuthRequired from "../shared/AuthRequired";

import useVerification from "./useVerification";
import useConfirm, { ConfirmOptions } from "../shared/useConfirm";
import useSessionEvents from "@/app/lib/useSessionEvents";
import ProfileSection from "./ProfileSection";
import PrivacySection from "./PrivacySection";
import GroupsSection from "./GroupsSection";
import SessionsSection from "./SessionsSection";
import BlockedSection from "./BlockedSection";
import IgnoredSection from "./IgnoredSection";
import MailAccountSection from "./MailAccountSection";
import ChatProfilesSection from "./ChatProfilesSection";
import {
  pushSettingsState,
  readSettingsState,
  replaceSettingsState,
  SettingsGroup,
  SettingsItem,
} from "./ui";
import {
  SETTINGS_OPEN_ITEM_KEY,
  SETTINGS_OPEN_TAB_KEY,
} from "@/app/lib/settingsLink";
import { initialsOf } from "@/app/lib/profile";
import { cameFromAnotherPage } from "@/app/lib/appNav";
import AccountSection from "./AccountSection";

/*
 * Left list:
 *   Account   Profile · Sign in & security
 *   Privacy & security   Privacy · Devices
 *   Chats     Chat profiles · Groups · Blocked · Ignored
 *   Session   Log out & delete
 */
const TABS = [
  {
    id: "profile",
    label: "Profile",
    hint: "Name, username, contact, address, education",
    icon: UserRound,
    group: "account",
  },
  {
    id: "mailAccount",
    label: "Sign in & security",
    hint: "Sign-in email and password",
    icon: KeyRound,
    group: "account",
  },
  {
    id: "privacy",
    label: "Privacy",
    hint: "Online status, read receipts, who sees what",
    icon: Eye,
    group: "security",
  },
  {
    id: "sessions",
    label: "Devices",
    hint: "Where you're logged in",
    icon: MonitorSmartphone,
    group: "security",
  },
  {
    id: "profiles",
    label: "Chat profiles",
    hint: "Switch, add or move profiles",
    icon: UsersRound,
    group: "chats",
  },
  {
    id: "groups",
    label: "Groups",
    hint: "Invites and group permissions",
    icon: Users,
    group: "chats",
  },
  {
    id: "blocked",
    label: "Blocked",
    hint: "People who can't contact you",
    icon: Ban,
    group: "chats",
  },
  {
    id: "ignored",
    label: "Ignored",
    hint: "Held-back messages",
    icon: EyeOff,
    group: "chats",
  },
  {
    id: "account",
    label: "Log out & delete",
    hint: "Log out, deactivate or reset profile",
    icon: ShieldAlert,
    group: "session",
  },
] as const;

type TabId = (typeof TABS)[number]["id"];

/** Sections that work without a chat profile (account level). */
const NO_PROFILE_TABS: readonly TabId[] = [
  "mailAccount",
  "sessions",
  "profiles",
  "account",
];

/** "Log out & delete" when there's no chat profile: just log out. */
const LogoutOnlySection = ({
  confirm,
}: {
  confirm: (options: ConfirmOptions) => Promise<boolean>;
}) => {
  const [busy, setBusy] = useState(false);

  const logout = async () => {
    const ok = await confirm({
      title: "Log out?",
      description: "You'll be logged out on this browser.",
      confirmLabel: "Log out",
      danger: true,
    });

    if (!ok) return;

    try {
      setBusy(true);
      await logoutAndRedirect();
    } catch (error) {
      toast.error(getErrorMessage(error, "Logout failed."));
      setBusy(false);
    }
  };

  return (
    <SettingsGroup
      title="Session"
      footer="Create or add a chat profile to deactivate, reset or delete one."
    >
      <SettingsItem
        icon={<LogOut size={16} />}
        label="Log out"
        danger
        chevron={false}
        loading={busy}
        onClick={() => void logout()}
      />
    </SettingsGroup>
  );
};

const NAV_GROUPS = [
  { id: "account", title: "Account" },
  { id: "security", title: "Privacy & security" },
  { id: "chats", title: "Chats" },
  { id: "session", title: "Session" },
] as const;

const DESKTOP_QUERY = "(min-width: 768px)";

const isTab = (value: unknown): value is TabId =>
  TABS.some((tab) => tab.id === value);


/**
 * Section asked for by a link (SettingsLink) or an
 * old ?tab= URL. The query string is removed so
 * the address bar stays clean.
 */
/** Page / dialog asked for inside that section, if any. */
const takeRequestedItem = (): string | null => {
  try {
    const item = sessionStorage.getItem(SETTINGS_OPEN_ITEM_KEY);
    sessionStorage.removeItem(SETTINGS_OPEN_ITEM_KEY);
    return item;
  } catch {
    return null;
  }
};

/** The page a dialog opens over: "edit-phone" → "phone". */
const parentOfItem = (item: string) =>
  item === "add-social"
    ? "socials"
    : item === "add-education"
      ? "education"
      : item.startsWith("edit-") || item.startsWith("delete-")
        ? item.slice(item.indexOf("-") + 1)
        : null;

const takeRequestedTab = (): TabId | null => {
  let requested: string | null = null;

  try {
    requested = sessionStorage.getItem(SETTINGS_OPEN_TAB_KEY);
    sessionStorage.removeItem(SETTINGS_OPEN_TAB_KEY);
  } catch {
    // Storage blocked.
  }

  const query = new URLSearchParams(window.location.search);
  requested = requested ?? query.get("tab");

  if (window.location.search) {
    replaceSettingsState({});
  }

  return isTab(requested) ? requested : null;
};

const SettingsComponent: React.FC = () => {
  const router = useRouter();

  /** null: the Settings home list (phone layout). */
  const [tab, setTab] = useState<TabId | null>(null);
  const [isDesktop, setIsDesktop] = useState(false);
  const [sectionVersion, setSectionVersion] = useState(0);
  const [profile, setProfile] = useState<MyProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(true);

  /** Signed in, but the account has no chat profile yet. */
  const [noProfileEmail, setNoProfileEmail] = useState<string | null>(null);

  const { verify, verificationModal } = useVerification(
    profile?.email ?? noProfileEmail,
  );
  const { confirm, confirmDialog } = useConfirm();

  /*
   * Live: logged out elsewhere -> login page; a login
   * or logout on this account -> refresh the list.
   */
  const [sessionsVersion, setSessionsVersion] = useState(0);

  useSessionEvents({
    onSessionsChanged: () => setSessionsVersion((value) => value + 1),
    // Drop the account data right away, so it isn't
    // shown again if the user comes back with Back.
    onRevoked: () => {
      setProfile(null);
      setIsAuthenticated(false);
    },
  });

  /**
   * Every protected change: show what will change,
   * then verify with password / OTP. Resolves with
   * the one-time token, or null if cancelled.
   */
  const protect = useCallback(
    async (options: ConfirmOptions) => {
      if (!(await confirm(options))) {
        return null;
      }

      return verify();
    },
    [confirm, verify],
  );

  /*
   * Open section: from a link, else restored from
   * history (reload / back). Kept in history.state,
   * never in the URL.
   */
  useEffect(() => {
    // First screen of this visit: remember where we
    // came from so the back arrow can return there.
    if (readSettingsState().settingsDepth === undefined) {
      replaceSettingsState({
        settingsDepth: 0,
        settingsFromApp: cameFromAnotherPage(window.location.pathname),
      });
    }

    const requested = takeRequestedTab();

    if (requested) {
      replaceSettingsState({ settingsTab: requested, settingsItem: null });
      setTab(requested);

      // Open a page / dialog in it as real steps, so
      // closing it goes back to its page, then the list.
      const item = takeRequestedItem();

      if (item) {
        const parent = parentOfItem(item);
        if (parent) pushSettingsState({ settingsItem: parent });
        pushSettingsState({ settingsItem: item });
      }
    } else {
      const restored = readSettingsState().settingsTab;
      setTab(isTab(restored) ? restored : null);
    }

    const handlePop = (event: PopStateEvent) => {
      const state = (event.state ?? {}) as { settingsTab?: unknown };
      setTab(isTab(state.settingsTab) ? state.settingsTab : null);
    };

    const media = window.matchMedia(DESKTOP_QUERY);
    const handleMedia = () => setIsDesktop(media.matches);

    handleMedia();
    media.addEventListener("change", handleMedia);
    window.addEventListener("popstate", handlePop);

    return () => {
      media.removeEventListener("change", handleMedia);
      window.removeEventListener("popstate", handlePop);
    };
  }, []);

  const selectTab = (next: TabId) => {
    if (next === tab && !readSettingsState().settingsItem) {
      return;
    }

    // Each screen is a step: Back returns to the
    // previous one (phone and desktop).
    pushSettingsState({
      settingsTab: next,
      settingsItem: null,
    });

    setTab(next);
    // Remount: the section opens on its list.
    setSectionVersion((value) => value + 1);
    window.scrollTo({ top: 0 });
  };

  /** Phone: back to the Settings home list. */
  const goHome = () => {
    const depth = readSettingsState().settingsDepth ?? 0;

    if (depth > 0) {
      // Step back through the screens opened since.
      window.history.go(-depth);
      return;
    }

    replaceSettingsState({ settingsTab: null, settingsItem: null });
    setTab(null);
    window.scrollTo({ top: 0 });
  };

  /**
   * Leave Settings: back to the page we came from
   * (e.g. the open chat), else to the chat list.
   */
  const leaveSettings = () => {
    const { settingsDepth = 0, settingsFromApp } = readSettingsState();

    if (settingsFromApp) {
      window.history.go(-(settingsDepth + 1));
      return;
    }

    router.push(Routes.Chat);
  };

  const load = useCallback(async () => {
    try {
      const response = await axios.post<MyProfile>(
        API_ENDPOINTS.MyProfile,
        {},
        { withCredentials: true },
      );

      setProfile(response.data);
      setNoProfileEmail(null);
      setIsAuthenticated(true);
    } catch {
      setProfile(null);

      // Signed in without a chat profile? Then the
      // account-level sections still work.
      const me = await axios
        .post<GetUserByTokenResponse>(
          API_ENDPOINTS.GetUserByToken,
          {},
          { withCredentials: true },
        )
        .then((response) => response.data)
        .catch(() => null);

      if (me?.accountId && me.needsProfile) {
        setNoProfileEmail(me.email);
        setIsAuthenticated(true);
      } else {
        // Same as the chat page: no session, no data.
        setIsAuthenticated(false);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) {
    return <FullScreenSpinner />;
  }

  if (!isAuthenticated || (!profile && noProfileEmail === null)) {
    return <AuthRequired what="settings" />;
  }

  // Without a chat profile only the account-level sections work.
  const visibleTabs = profile
    ? TABS
    : TABS.filter((item) => NO_PROFILE_TABS.includes(item.id));

  const sectionProps = profile && {
    profile,
    onProfileChange: setProfile,
    protect,
  };

  const shownTab: TabId =
    tab && visibleTabs.some((item) => item.id === tab)
      ? tab
      : profile
        ? "profile"
        : "profiles";
  const current = TABS.find((item) => item.id === shownTab)!;
  const onPhoneSection = !isDesktop && tab !== null;

  const renderSection = (id: TabId) => {
    switch (id) {
      case "profile":
        return (
          <ProfileSection {...sectionProps!} verify={verify} openTab={selectTab} />
        );
      case "mailAccount":
        return <MailAccountSection verify={verify} />;
      case "profiles":
        return <ChatProfilesSection protect={protect} verify={verify} />;
      case "privacy":
        return <PrivacySection {...sectionProps!} />;
      case "groups":
        return <GroupsSection {...sectionProps!} />;
      case "sessions":
        return (
          <SessionsSection protect={protect} refreshKey={sessionsVersion} />
        );
      case "blocked":
        return <BlockedSection />;
      case "ignored":
        return <IgnoredSection />;
      case "account":
        return sectionProps ? (
          <AccountSection {...sectionProps} confirm={confirm} />
        ) : (
          <LogoutOnlySection confirm={confirm} />
        );
    }
  };

  return (
    <Flex direction="column" className="min-h-[100dvh] bg-background">
      {/* HEADER */}

      <Flex
        align="center"
        gap="2"
        px={{ initial: "3", md: "5" }}
        className="sticky top-0 z-20 h-14 shrink-0 border-b border-border bg-background/80 backdrop-blur-md"
      >
        {onPhoneSection ? (
          <IconButton
            variant="ghost"
            color="gray"
            radius="full"
            aria-label="Back to settings"
            onClick={goHome}
          >
            <ArrowLeft size={18} />
          </IconButton>
        ) : (
          <IconButton
            variant="ghost"
            color="gray"
            radius="full"
            aria-label="Back"
            onClick={leaveSettings}
          >
            <ArrowLeft size={18} />
          </IconButton>
        )}

        <Heading size="4" className="truncate">
          {onPhoneSection ? current.label : "Settings"}
        </Heading>

        <Text size="2" color="gray" className="ml-auto hidden truncate md:block">
          {profile ? `${profile.fullName} · @${profile.publicId}` : noProfileEmail}
        </Text>
      </Flex>

      {/* One card on desktop: list | divider | section */}
      <Flex className="settings-shell mx-auto w-full max-w-5xl flex-1">
        {/* HOME LIST: full screen on phones, sidebar on desktop */}

        <nav
          aria-label="Settings sections"
          className={`${
            tab === null ? "block" : "hidden"
          } w-full shrink-0 px-3 py-7 md:block md:w-80 md:border-r md:border-border md:px-4 md:py-8`}
        >
          <Flex direction="column" gap="6">
            {NAV_GROUPS.filter((group) =>
              visibleTabs.some((item) => item.group === group.id),
            ).map((group) => (
              <SettingsGroup key={group.id} title={group.title} plain>
                {visibleTabs.filter((item) => item.group === group.id).map((item) => {
                  const Icon = item.icon;

                  // Profile shows who you are: your avatar and @username.
                  const isProfile = item.id === "profile" && profile !== null;
                  // No profile: this section only logs out.
                  const logoutOnly = item.id === "account" && !profile;

                  return (
                    <SettingsItem
                      key={item.id}
                      icon={
                        isProfile ? (
                          <Avatar
                            size="2"
                            radius="full"
                            color="sky"
                            variant="soft"
                            fallback={initialsOf(profile?.fullName)}
                          />
                        ) : (
                          <Icon size={16} />
                        )
                      }
                      label={
                        isProfile
                          ? profile.fullName
                          : logoutOnly
                            ? "Log out"
                            : item.label
                      }
                      hint={
                        isProfile
                          ? `@${profile.publicId} · Profile info`
                          : logoutOnly
                            ? "Log out on this browser"
                            : item.hint
                      }
                      iconSize="md"
                      active={
                        isDesktop &&
                        shownTab === item.id
                      }
                      onClick={() => selectTab(item.id)}
                    />
                  );
                })}
              </SettingsGroup>
            ))}
          </Flex>
        </nav>

        {/* SECTION */}

        <Box
          className={`${
            tab === null ? "hidden" : "block"
          } min-w-0 flex-1 px-3 py-5 md:block md:px-8 md:py-7`}
        >
          <Box className="mx-auto max-w-2xl">
            {/* key: a fresh section starts on its list */}
            <React.Fragment key={`${shownTab}-${sectionVersion}`}>
              {renderSection(shownTab)}
            </React.Fragment>
          </Box>
        </Box>
      </Flex>

      {confirmDialog}
      {verificationModal}
    </Flex>
  );
};

export default SettingsComponent;
