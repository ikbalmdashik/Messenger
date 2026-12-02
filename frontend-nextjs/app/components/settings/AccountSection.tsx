"use client";

import React, { useState } from "react";

import axios from "axios";
import { toast } from "sonner";

import { Badge, Flex } from "@radix-ui/themes";

import {
  CircleDot,
  EyeOff,
  IdCard,
  LogOut,
  MessageSquareOff,
  MessagesSquare,
  MonitorX,
  Power,
  PowerOff,
  RotateCcw,
  ShieldCheck,
  UserRound,
  Users,
} from "lucide-react";

import API_ENDPOINTS, { MyProfile } from "@/app/routes/api";
import { getErrorMessage } from "@/app/lib/apiError";
import { logoutAndRedirect, signedOutRedirect } from "@/app/lib/session";

import { ConfirmOptions } from "../shared/useConfirm";
import {
  SettingsGroup,
  SettingsItem,
  SettingsPage,
  useSubPage,
} from "./ui";

interface AccountSectionProps {
  profile: MyProfile;
  onProfileChange: (profile: MyProfile) => void;
  protect: (options: ConfirmOptions) => Promise<string | null>;
  /** Plain yes/no, no password check. */
  confirm: (options: ConfirmOptions) => Promise<boolean>;
}

type Busy =
  | "logout"
  | "logoutAll"
  | "reset"
  | "activation"
  | null;

const AccountSection: React.FC<AccountSectionProps> = ({
  profile,
  onProfileChange,
  protect,
  confirm,
}) => {
  const [busy, setBusy] = useState<Busy>(null);
  const { page, open, close } = useSubPage();

  /**
   * Confirm + verify, then run a sensitive request.
   */
  const run = async (
    action: Exclude<Busy, null>,
    options: ConfirmOptions,
    request: (verificationToken: string) => Promise<void>,
    failure: string,
  ) => {
    const verificationToken = await protect(options);

    if (!verificationToken) {
      return;
    }

    try {
      setBusy(action);
      await request(verificationToken);
    } catch (error) {
      toast.error(getErrorMessage(error, failure));
    } finally {
      setBusy(null);
    }
  };

  const logout = async () => {
    const ok = await confirm({
      title: "Log out?",
      description: `You'll be logged out of ${profile.fullName} (${profile.email}) on this browser.`,
      confirmLabel: "Log out",
      danger: true,
    });

    if (!ok) {
      return;
    }

    try {
      setBusy("logout");
      await logoutAndRedirect();
    } catch (error) {
      toast.error(getErrorMessage(error, "Logout failed."));
      setBusy(null);
    }
  };

  const resetAccount = () =>
    run(
      "reset",
      {
        title: "Reset your account?",
        description: "Your name, email, phone and password are kept.",
        consequences: [
          "You leave every group. Where you're the only admin, the longest-standing member becomes admin.",
          "All your chats are deleted for you. Other people keep their copies.",
          "Contact details, address and education are cleared.",
          "Everyone you blocked is unblocked.",
          "Privacy and group settings go back to their defaults.",
        ],
        confirmLabel: "Continue",
        danger: true,
      },
      async (verificationToken) => {
        await axios.post(
          API_ENDPOINTS.ResetAccount,
          { verificationToken },
          { withCredentials: true },
        );

        const response = await axios.post<MyProfile>(
          API_ENDPOINTS.MyProfile,
          {},
          { withCredentials: true },
        );

        onProfileChange(response.data);
        toast.success("Your account was reset.");
        close();
      },
      "Couldn't reset your account.",
    );

  const toggleActivation = () =>
    profile.isDeactivated
      ? run(
          "activation",
          {
            title: "Activate your profile?",
            changes: [
              { label: "Profile status", from: "Deactivated", to: "Active" },
            ],
            consequences: [
              "Your profile appears in search and on profile pages again.",
              "You can send and receive messages again.",
            ],
            confirmLabel: "Continue",
          },
          async (verificationToken) => {
            await axios.post(
              API_ENDPOINTS.ReactivateMyAccount,
              { verificationToken },
              { withCredentials: true },
            );

            onProfileChange({ ...profile, isDeactivated: false });
            toast.success("Your profile is active again.");
            close();
          },
          "Couldn't activate your profile.",
        )
      : run(
          "activation",
          {
            title: "Deactivate your profile?",
            changes: [
              { label: "Profile status", from: "Active", to: "Deactivated" },
            ],
            consequences: [
              "Your profile is hidden from search and profile pages.",
              "Nobody can message you, and you can't send messages.",
              "You're signed out on every device.",
              "Log in and choose Activate to come back.",
            ],
            confirmLabel: "Continue",
            danger: true,
          },
          async (verificationToken) => {
            await axios.post(
              API_ENDPOINTS.DeactivateMyAccount,
              { verificationToken },
              { withCredentials: true },
            );

            toast.success("Your profile is deactivated.");
            signedOutRedirect();
          },
          "Couldn't deactivate your profile.",
        );

  /** Sign out everywhere, this browser last. */
  const logoutEverywhere = () =>
    run(
      "logoutAll",
      {
        title: "Log out of all devices?",
        consequences: [
          "Every device signed in to this account is signed out, including this one.",
          "You'll need to log in again everywhere.",
        ],
        confirmLabel: "Continue",
        danger: true,
      },
      async (verificationToken) => {
        await axios.post(
          API_ENDPOINTS.RevokeOtherSessions,
          { verificationToken },
          { withCredentials: true },
        );

        await logoutAndRedirect();
      },
      "Couldn't log out of all devices.",
    );

  const status = profile.isDeactivated ? "Deactivated" : "Active";

  /* ----------------------------------------------------------
     SUB-PAGES
  ---------------------------------------------------------- */

  if (page === "logout") {
    return (
      <SettingsPage title="Log out" onBack={close}>
        <SettingsGroup
          title="Where do you want to log out?"
          footer={`Signed in as ${profile.email}. "All devices" signs out every session, including this one, and asks you to verify. Other accounts saved on this browser stay signed in.`}
        >
          <SettingsItem
            icon={<LogOut size={16} />}
            label="This device"
            chevron={false}
            loading={busy === "logout"}
            disabled={busy !== null}
            onClick={logout}
          />
          <SettingsItem
            icon={<MonitorX size={16} />}
            label="All devices"
            danger
            chevron={false}
            loading={busy === "logoutAll"}
            disabled={busy !== null}
            onClick={logoutEverywhere}
          />
        </SettingsGroup>
      </SettingsPage>
    );
  }

  if (page === "status") {
    return (
      <SettingsPage title="Profile status" onBack={close}>
        <SettingsGroup title="Your profile right now">
          <SettingsItem
            icon={<CircleDot size={16} />}
            label="Status"
            value={
              <Badge color={profile.isDeactivated ? "amber" : "green"} variant="soft">
                {status}
              </Badge>
            }
          />
        </SettingsGroup>

        {profile.isDeactivated ? (
          <SettingsGroup
            title="Come back?"
            footer="Your profile shows in search and on profile pages again, and messaging works again. Asks you to verify."
          >
            <SettingsItem
              icon={<Power size={16} />}
              label="Activate profile"
              chevron={false}
              loading={busy === "activation"}
              disabled={busy !== null}
              onClick={toggleActivation}
            />
          </SettingsGroup>
        ) : (
          <>
            <SettingsGroup title="What happens if you deactivate?">
              <SettingsItem
                icon={<EyeOff size={16} />}
                label="Hidden from search and profiles"
              />
              <SettingsItem
                icon={<MessageSquareOff size={16} />}
                label="Messaging paused both ways"
              />
              <SettingsItem
                icon={<LogOut size={16} />}
                label="Signed out everywhere"
              />
            </SettingsGroup>

            <SettingsGroup footer="Log in and choose Activate to come back. Nothing is deleted. Asks you to verify.">
              <SettingsItem
                icon={<PowerOff size={16} />}
                label="Deactivate profile"
                danger
                chevron={false}
                loading={busy === "activation"}
                disabled={busy !== null}
                onClick={toggleActivation}
              />
            </SettingsGroup>
          </>
        )}
      </SettingsPage>
    );
  }

  if (page === "reset") {
    return (
      <SettingsPage title="Reset account" onBack={close}>
        <SettingsGroup title="What's reset?">
          <SettingsItem icon={<Users size={16} />} label="You leave every group" />
          <SettingsItem
            icon={<MessagesSquare size={16} />}
            label="Chats are deleted for you"
          />
          <SettingsItem
            icon={<IdCard size={16} />}
            label="Contact, address and education cleared"
          />
          <SettingsItem
            icon={<ShieldCheck size={16} />}
            label="Blocks and settings back to defaults"
          />
        </SettingsGroup>

        <SettingsGroup title="What's kept?">
          <SettingsItem
            icon={<UserRound size={16} />}
            label="Name, username, email, phone, password"
          />
        </SettingsGroup>

        <SettingsGroup footer="Others keep their copies of your chats. Where you're the only admin, another member becomes admin. This can't be undone. Shows a summary, then asks you to verify.">
          <SettingsItem
            icon={<RotateCcw size={16} />}
            label="Reset account"
            danger
            chevron={false}
            loading={busy === "reset"}
            disabled={busy !== null}
            onClick={() => void resetAccount()}
          />
        </SettingsGroup>
      </SettingsPage>
    );
  }

  /* ----------------------------------------------------------
     MAIN LIST
  ---------------------------------------------------------- */

  return (
    <Flex direction="column" gap="5">
      <SettingsGroup title="Session">
        <SettingsItem
          icon={<LogOut size={16} />}
          label="Log out"
          onClick={() => open("logout")}
        />
      </SettingsGroup>

      <SettingsGroup title="Profile">
        <SettingsItem
          icon={profile.isDeactivated ? <PowerOff size={16} /> : <Power size={16} />}
          label="Profile status"
          value={
            <Badge color={profile.isDeactivated ? "amber" : "green"} variant="soft">
              {status}
            </Badge>
          }
          onClick={() => open("status")}
        />
      </SettingsGroup>

      <SettingsGroup
        title="Danger zone"
        footer="Each action shows what will change, then asks you to verify it's you."
      >
        <SettingsItem
          icon={<RotateCcw size={16} />}
          label="Reset account"
          danger
          onClick={() => open("reset")}
        />
      </SettingsGroup>
    </Flex>
  );
};

export default AccountSection;
