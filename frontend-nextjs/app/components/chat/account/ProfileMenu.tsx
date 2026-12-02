"use client";

import React, { useCallback, useEffect, useState } from "react";

import axios from "axios";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import {
  Avatar,
  Badge,
  Popover,
  Flex,
  IconButton,
  Text,
} from "@radix-ui/themes";

import {
  ArrowLeftRight,
  LogOut,
  Settings,
  UserPlus,
  Users,
} from "lucide-react";

import API_ENDPOINTS, {
  ChatProfileSummary,
  MailAccount,
} from "@/app/routes/api";
import Routes from "@/app/routes/routes";
import { getErrorMessage } from "@/app/lib/apiError";
import { initialsOf } from "@/app/lib/profile";
import { broadcastAuth, logoutAndRedirect } from "@/app/lib/session";
import useConfirm from "@/app/components/shared/useConfirm";
import useSessionEvents from "@/app/lib/useSessionEvents";
import {
  SettingsGroup,
  SettingsItem,
} from "@/app/components/settings/ui";
import { AppModal } from "@/app/components/shared/AppModal";
import CreateProfileDialog from "@/app/components/settings/CreateProfileDialog";
import ClaimProfileDialog from "@/app/components/settings/ClaimProfileDialog";
import useVerification from "@/app/components/settings/useVerification";

/** Same limit as the server (per mail account). */
const MAX_PROFILES = 10;

interface ProfileMenuProps {
  onNewGroup: () => void;
}

/**
 * The sidebar's profile button: the chat profile in
 * use, settings, switching chat profile (in a dialog)
 * and logging out.
 */
const ProfileMenu: React.FC<ProfileMenuProps> = ({ onNewGroup }) => {
  const [profiles, setProfiles] = useState<ChatProfileSummary[]>([]);
  const [busyUserId, setBusyUserId] = useState<number | null>(null);
  const [switchOpen, setSwitchOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const router = useRouter();

  /** Close the menu, then act (so a dialog it opens gets focus). */
  const choose = (action: () => void) => {
    setMenuOpen(false);
    setTimeout(action, 0);
  };
  /** Shown at the top of the Switch profile modal. */
  const [switchError, setSwitchError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [claimOpen, setClaimOpen] = useState(false);
  /** Sign-in email, for the password check before creating. */
  const [accountEmail, setAccountEmail] = useState<string | null>(null);

  const { verify, verificationModal } = useVerification(accountEmail);

  const loadAccountEmail = useCallback(() => {
    axios
      .post<MailAccount>(API_ENDPOINTS.Account, {}, { withCredentials: true })
      .then(({ data }) => setAccountEmail(data.email))
      .catch(() => undefined);
  }, []);

  const { confirm, confirmDialog } = useConfirm();

  const load = useCallback(async () => {
    try {
      const response = await axios.post<ChatProfileSummary[]>(
        API_ENDPOINTS.Profiles,
        {},
        { withCredentials: true },
      );

      setProfiles(Array.isArray(response.data) ? response.data : []);
    } catch (error) {
      console.log("Failed to load chat profiles:", error);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  /*
   * Live: logged out in another tab or device ->
   * reload (the page shows "Authentication required").
   */
  useSessionEvents({
    onSessionsChanged: () => void load(),
  });

  const active = profiles.find((profile) => profile.isActive) ?? null;

  const switchTo = async (profile: ChatProfileSummary) => {
    try {
      setBusyUserId(profile.userId);
      setSwitchError(null);

      await axios.post(
        API_ENDPOINTS.SwitchProfile,
        { userId: profile.userId },
        { withCredentials: true },
      );

      broadcastAuth("ACCOUNT_SWITCHED");
      // Full load: chat sockets connect as this profile.
      window.location.assign(Routes.Chat);
    } catch (error) {
      setSwitchError(getErrorMessage(error, "Couldn't switch profile."));
      setBusyUserId(null);
      void load();
    }
  };

  const logout = async () => {
    const ok = await confirm({
      title: "Log out?",
      description:
        profiles.length > 1
          ? "You'll be logged out of your account and all its chat profiles on this browser."
          : "You'll be logged out on this browser.",
      confirmLabel: "Log out",
      danger: true,
    });

    if (!ok) {
      return;
    }

    try {
      await logoutAndRedirect();
    } catch (error) {
      toast.error(getErrorMessage(error, "Logout failed."));
    }
  };

  return (
    <>
    <Popover.Root
      open={menuOpen}
      onOpenChange={(open) => {
        setMenuOpen(open);
        if (open) void load();
      }}
    >
      <Popover.Trigger>
        <IconButton
          variant="ghost"
          radius="full"
          size="3"
          aria-label="Profile and account options"
          className="cursor-pointer"
        >
          <Avatar
            size="2"
            radius="full"
            color="sky"
            variant="soft"
            fallback={initialsOf(active?.fullName)}
          />
        </IconButton>
      </Popover.Trigger>

      {/* Same look as Settings: grouped cards of rows. */}
      <Popover.Content
        align="end"
        sideOffset={6}
        className="profile-menu"
        style={{ width: 340, maxWidth: "calc(100vw - 24px)", padding: 8 }}
      >
        <Flex direction="column" gap="3" className="pt-1">
          {/* WHO AM I */}
          {active && (
            <SettingsGroup title="Profile">
              <SettingsItem
                icon={
                  <Avatar
                    size="2"
                    radius="full"
                    color="sky"
                    variant="soft"
                    fallback={initialsOf(active.fullName)}
                  />
                }
                iconSize="md"
                label={active.fullName}
                // Username on the right; tap the row for the profile.
                value={`@${active.publicId}`}
                onClick={() =>
                  choose(() =>
                    router.push(`/${encodeURIComponent(active.publicId)}`),
                  )
                }
              />
            </SettingsGroup>
          )}

          <SettingsGroup title="General">
            <SettingsItem
              icon={<Settings size={16} />}
              label="Settings"
              onClick={() => choose(() => router.push(Routes.Settings))}
            />
            <SettingsItem
              icon={<Users size={16} />}
              label="New group"
              onClick={() => choose(onNewGroup)}
            />
          </SettingsGroup>

          <SettingsGroup title="Chat profiles">
            <SettingsItem
              icon={<ArrowLeftRight size={16} />}
              label="Switch profile"
              onClick={() =>
                choose(() => {
                  void load();
                  loadAccountEmail();
                  setSwitchError(null);
                  setSwitchOpen(true);
                })
              }
            />
          </SettingsGroup>

          <SettingsGroup title="Session">
            <SettingsItem
              icon={<LogOut size={16} />}
              label="Log out"
              danger
              chevron={false}
              onClick={() => choose(() => void logout())}
            />
          </SettingsGroup>
        </Flex>
      </Popover.Content>
    </Popover.Root>

    {confirmDialog}

    {switchOpen && (
      <AppModal
        icon={ArrowLeftRight}
        title="Switch profile"
        error={switchError}
        description="Chat profiles of this account. Pick one to use it here."
        onClose={() => setSwitchOpen(false)}
      >
        {/* One grouped list, like a Settings sub-menu; in use first. */}
        <SettingsGroup title="Your chat profiles">
          {[...profiles]
            .sort((x, y) => Number(y.isActive) - Number(x.isActive))
            .map((profile) => (
              <SettingsItem
                key={profile.userId}
                icon={
                  <Avatar
                    size="2"
                    radius="full"
                    color="sky"
                    variant="soft"
                    fallback={initialsOf(profile.fullName)}
                  />
                }
                iconSize="md"
                label={profile.fullName}
                hint={profile.isDeactivated ? "Deactivated" : undefined}
                loading={busyUserId === profile.userId}
                disabled={busyUserId !== null}
                value={`@${profile.publicId}`}
                trailing={
                  profile.isActive ? (
                    <Flex align="center" gap="2" className="min-w-0">
                      <Text size="2" color="gray" className="truncate">
                        @{profile.publicId}
                      </Text>
                      <Badge color="green" variant="soft" radius="full">
                        In use
                      </Badge>
                    </Flex>
                  ) : undefined
                }
                onClick={
                  profile.isActive ? undefined : () => void switchTo(profile)
                }
              />
            ))}
        </SettingsGroup>

        <SettingsGroup
          title="Add a profile"
          footer={
            profiles.length >= MAX_PROFILES
              ? `An account can have up to ${MAX_PROFILES} chat profiles.`
              : undefined
          }
        >
          <SettingsItem
            icon={<UserPlus size={16} />}
            label="Create new profile"
            disabled={busyUserId !== null || profiles.length >= MAX_PROFILES}
            // Opens on top; closing it returns to this list.
            onClick={() => setCreateOpen(true)}
          />
          <SettingsItem
            icon={<ArrowLeftRight size={16} />}
            label="Add existing account"
            disabled={busyUserId !== null || profiles.length >= MAX_PROFILES}
            onClick={() => setClaimOpen(true)}
          />
        </SettingsGroup>
      </AppModal>
    )}

    {createOpen && (
      <CreateProfileDialog onClose={() => setCreateOpen(false)} verify={verify} />
    )}

    {claimOpen && (
      <ClaimProfileDialog
        title="Add existing account"
        onClose={() => setClaimOpen(false)}
      />
    )}

    {verificationModal}
    </>
  );
};

export default ProfileMenu;
