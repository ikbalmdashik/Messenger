"use client";

import React, { useCallback, useEffect, useState } from "react";

import axios from "axios";
import { toast } from "sonner";

import { Avatar, Badge, Code, Flex, Text } from "@radix-ui/themes";
import {
  ArrowLeftRight,
  Copy,
  LogIn,
  Send,
  Trash2,
  UserPlus,
  X,
} from "lucide-react";

import API_ENDPOINTS, {
  ChatProfileSummary,
  TransferCode,
} from "@/app/routes/api";
import Routes from "@/app/routes/routes";
import { getErrorMessage } from "@/app/lib/apiError";
import { initialsOf } from "@/app/lib/profile";
import { broadcastAuth } from "@/app/lib/session";
import { ConfirmOptions } from "../shared/useConfirm";
import CreateProfileDialog from "./CreateProfileDialog";
import ClaimProfileDialog from "./ClaimProfileDialog";

import {
  Muted,
  SettingsGroup,
  SettingsItem,
  SettingsPage,
  useSubPage,
} from "./ui";

const MAX_PROFILES = 10;

const profilePage = (profile: ChatProfileSummary) => `profile-${profile.userId}`;

interface ChatProfilesSectionProps {
  protect: (options: ConfirmOptions) => Promise<string | null>;
  /** Password / OTP check alone (details added after creating). */
  verify: () => Promise<string | null>;
}

/** Full load so the chat connects as the chosen profile. */
const reloadAsActiveProfile = () => {
  broadcastAuth("ACCOUNT_SWITCHED");
  window.location.assign(Routes.Chat);
};

/**
 * Chat profiles of this mail account (opened from
 * Account): every profile, then add one. A profile's
 * page switches to it or moves it to another account.
 */
const ChatProfilesSection: React.FC<ChatProfilesSectionProps> = ({ protect, verify }) => {
  const { page, open, close } = useSubPage();

  const [profiles, setProfiles] = useState<ChatProfileSummary[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [transfer, setTransfer] = useState<TransferCode | null>(null);

  const load = useCallback(async () => {
    try {
      const response = await axios.post<ChatProfileSummary[]>(
        API_ENDPOINTS.Profiles,
        {},
        { withCredentials: true },
      );

      setProfiles(Array.isArray(response.data) ? response.data : []);
    } catch (error) {
      toast.error(getErrorMessage(error, "Couldn't load your chat profiles."));
      setProfiles([]);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const switchTo = async (profile: ChatProfileSummary) => {
    try {
      setBusy(true);

      await axios.post(
        API_ENDPOINTS.SwitchProfile,
        { userId: profile.userId },
        { withCredentials: true },
      );

      reloadAsActiveProfile();
    } catch (error) {
      toast.error(getErrorMessage(error, "Couldn't switch profile."));
      setBusy(false);
    }
  };

  const startTransfer = async (profile: ChatProfileSummary) => {
    const verificationToken = await protect({
      title: `Move ${profile.fullName} to another account?`,
      consequences: [
        "You'll get a one-time code, valid for 15 minutes.",
        "Sign in to the other account and enter it under Settings → Chat profiles → Add with a code.",
        "Its chats, groups and settings move with it. Nothing moves until the code is used.",
      ],
      confirmLabel: "Get code",
    });

    if (!verificationToken) return;

    try {
      setBusy(true);

      const { data } = await axios.post<TransferCode>(
        API_ENDPOINTS.StartTransfer,
        { userId: profile.userId, verificationToken },
        { withCredentials: true },
      );

      setTransfer(data);
    } catch (error) {
      toast.error(getErrorMessage(error, "Couldn't create a code."));
    } finally {
      setBusy(false);
    }
  };

  const deleteProfile = async (profile: ChatProfileSummary) => {
    const verificationToken = await protect({
      title: `Delete ${profile.fullName} permanently?`,
      consequences: [
        `${profile.fullName} (@${profile.publicId}) will be deleted.`,
        "Its messages and group memberships are removed.",
        "Your mail account and its other chat profiles stay.",
        "This can't be undone.",
        ...(profile.isActive
          ? [
              "Want a break instead? Deactivate it under Log out & delete → Profile status.",
            ]
          : []),
      ],
      confirmLabel: "Continue",
      danger: true,
    });

    if (!verificationToken) return;

    try {
      setBusy(true);

      await axios.post(
        API_ENDPOINTS.DeleteMyAccount,
        { userId: profile.userId, verificationToken },
        { withCredentials: true },
      );

      toast.success(`${profile.fullName} was deleted.`);

      if (profile.isActive) {
        // Opens another profile, or "create a chat profile".
        reloadAsActiveProfile();
        return;
      }

      // Back to the list: this profile's pages are gone.
      setProfiles((current) =>
        (current ?? []).filter((item) => item.userId !== profile.userId),
      );
      close();
      setBusy(false);
    } catch (error) {
      toast.error(getErrorMessage(error, "Couldn't delete the chat profile."));
      setBusy(false);
    }
  };

  const cancelTransfer = async () => {
    if (!transfer) return;

    try {
      await axios.post(
        API_ENDPOINTS.CancelTransfer,
        { userId: transfer.profile.userId },
        { withCredentials: true },
      );
    } finally {
      setTransfer(null);
    }
  };


  if (!profiles) {
    return <Muted>Loading…</Muted>;
  }

  /* ---------- One profile ---------- */

  const opened = profiles.find((profile) => profilePage(profile) === page);

  if (opened) {
    const codeForThis =
      transfer && transfer.profile.userId === opened.userId ? transfer : null;

    return (
      <SettingsPage title={opened.fullName} onBack={close}>
        <SettingsGroup title="Details">
          <SettingsItem label="Username" value={`@${opened.publicId}`} />
          <SettingsItem
            label="Status"
            value={
              opened.isActive ? (
                <Badge color="green" variant="soft">In use here</Badge>
              ) : opened.isDeactivated ? (
                <Badge color="amber" variant="soft">Deactivated</Badge>
              ) : (
                "Available"
              )
            }
          />
        </SettingsGroup>

        {!opened.isActive && (
          <SettingsGroup>
            <SettingsItem
              icon={<LogIn size={16} />}
              label="Switch to this profile"
              chevron={false}
              loading={busy}
              onClick={() => void switchTo(opened)}
            />
          </SettingsGroup>
        )}

        {codeForThis ? (
          <SettingsGroup
            title="Move to another account"
            footer={`Sign in to the other account and enter this code under Settings → Chat profiles → Add with a code. Valid until ${new Date(codeForThis.expiresAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}.`}
          >
            <Flex align="center" justify="between" gap="3" p="3">
              <Code size="6" variant="ghost" className="tracking-[0.3em]">
                {codeForThis.code}
              </Code>
              <Flex gap="2">
                <button
                  type="button"
                  aria-label="Copy code"
                  className="rounded-md p-2 hover:bg-[var(--gray-a3)]"
                  onClick={() =>
                    navigator.clipboard
                      .writeText(codeForThis.code)
                      .then(() => toast.success("Code copied."))
                      .catch(() => toast.error("Couldn't copy."))
                  }
                >
                  <Copy size={16} />
                </button>
                <button
                  type="button"
                  aria-label="Cancel code"
                  className="rounded-md p-2 text-[var(--red-11)] hover:bg-[var(--red-a3)]"
                  onClick={() => void cancelTransfer()}
                >
                  <X size={16} />
                </button>
              </Flex>
            </Flex>
          </SettingsGroup>
        ) : (
          <SettingsGroup
            title="Move to another account"
            footer="Hands this profile, with its chats and groups, to another mail account. You'll verify it's you and get a one-time code."
          >
            <SettingsItem
              icon={<Send size={16} />}
              label="Move to another account"
              chevron={false}
              loading={busy}
              onClick={() => void startTransfer(opened)}
            />
          </SettingsGroup>
        )}

        <SettingsGroup title="Delete">
          <SettingsItem
            icon={<Trash2 size={16} />}
            label="Delete chat profile"
            danger
            chevron={false}
            loading={busy}
            disabled={busy}
            onClick={() => void deleteProfile(opened)}
          />
        </SettingsGroup>
      </SettingsPage>
    );
  }

  /* ---------- List: every profile, then add ---------- */

  const atLimit = profiles.length >= MAX_PROFILES;

  return (
    <Flex direction="column" gap="5">
      <SettingsGroup title="Your chat profiles">
        {profiles.length === 0 && (
          <SettingsItem
            icon={<UserPlus size={16} />}
            label="No chat profiles yet"
            hint="Create one below, or bring one with a code"
          />
        )}
        {profiles.map((profile) => (
          <SettingsItem
            key={profile.userId}
            icon={
              <Avatar size="1" radius="full" fallback={initialsOf(profile.fullName)} />
            }
            label={profile.fullName}
            value={
              <Flex align="center" gap="2">
                {profile.isActive && (
                  <Badge color="green" variant="soft">In use</Badge>
                )}
                <span>@{profile.publicId}</span>
              </Flex>
            }
            onClick={() => open(profilePage(profile))}
          />
        ))}
      </SettingsGroup>

      <SettingsGroup title="Add chat profile">
        <SettingsItem
          icon={<UserPlus size={16} />}
          label="Create a new profile"
          disabled={atLimit}
          onClick={() => open("create")}
        />
        <SettingsItem
          icon={<ArrowLeftRight size={16} />}
          label="Add with a code"
          disabled={atLimit}
          onClick={() => open("claim")}
        />
      </SettingsGroup>

      {atLimit && (
        <Text size="1" color="gray" className="px-3.5">
          An account can have up to {MAX_PROFILES} chat profiles.
        </Text>
      )}

      {page === "claim" && <ClaimProfileDialog onClose={close} />}
      {page === "create" && (
        <CreateProfileDialog
          onClose={close}
          verify={verify}
          firstProfile={profiles.length === 0}
        />
      )}
    </Flex>
  );
};

export default ChatProfilesSection;
