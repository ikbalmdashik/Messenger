"use client";

import React, { useState } from "react";

import { toast } from "sonner";

import { Flex, Heading, Text } from "@radix-ui/themes";
import {
  ArrowLeftRight,
  LogOut,
  Settings,
  UserRoundPlus,
} from "lucide-react";

import Routes from "@/app/routes/routes";
import { getErrorMessage } from "@/app/lib/apiError";
import { logoutAndRedirect } from "@/app/lib/session";
import useConfirm from "@/app/components/shared/useConfirm";
import { DialogIconBadge } from "@/app/components/shared/DialogParts";
import CreateProfileDialog from "@/app/components/settings/CreateProfileDialog";
import ClaimProfileDialog from "@/app/components/settings/ClaimProfileDialog";
import useVerification from "@/app/components/settings/useVerification";
import { SettingsGroup, SettingsItem } from "@/app/components/settings/ui";

/**
 * Chat page for a signed-in mail account with no chat
 * profile yet: create one, bring one from another
 * account, or use Settings / log out meanwhile.
 */
const NoProfileScreen = ({ email }: { email: string }) => {
  const [dialog, setDialog] = useState<"create" | "claim" | null>(null);

  // For the details step after creating (each save asks).
  const { verify, verificationModal } = useVerification(email);
  const { confirm, confirmDialog } = useConfirm();

  const logout = async () => {
    const ok = await confirm({
      title: "Log out?",
      description: "You'll be logged out on this browser.",
      confirmLabel: "Log out",
      danger: true,
    });

    if (!ok) return;

    try {
      await logoutAndRedirect();
    } catch (error) {
      toast.error(getErrorMessage(error, "Logout failed."));
    }
  };

  return (
    <Flex
      align="center"
      justify="center"
      className="min-h-[100dvh] bg-background px-4 py-10"
    >
      <div className="profile-card flex w-full max-w-md flex-col items-center gap-1.5 px-6 py-8 text-center">
        <DialogIconBadge icon={UserRoundPlus} />

        <Heading size="5">Create your chat profile</Heading>
        <Text size="2" color="gray" className="text-pretty">
          <strong>{email}</strong> has no chat profile yet. A profile is how
          people see you in chats. Create one, or bring one from another
          account.
        </Text>

        {/* Same grouped lists as the Settings sub-menus. */}
        <div className="mt-5 flex w-full flex-col gap-4 text-left">
          <SettingsGroup title="Get started">
            <SettingsItem
              icon={<UserRoundPlus size={16} />}
              label="Create new profile"
              onClick={() => setDialog("create")}
            />
            <SettingsItem
              icon={<ArrowLeftRight size={16} />}
              label="Add existing account"
              onClick={() => setDialog("claim")}
            />
          </SettingsGroup>

          <SettingsGroup title="Account">
            <SettingsItem
              icon={<Settings size={16} />}
              label="Settings"
              href={Routes.Settings}
            />
            <SettingsItem
              icon={<LogOut size={16} />}
              label="Log out"
              danger
              chevron={false}
              onClick={() => void logout()}
            />
          </SettingsGroup>
        </div>
      </div>

      {dialog === "create" && (
        <CreateProfileDialog
          firstProfile
          verify={verify}
          onClose={() => setDialog(null)}
        />
      )}

      {dialog === "claim" && (
        <ClaimProfileDialog
          title="Add existing account"
          onClose={() => setDialog(null)}
        />
      )}

      {confirmDialog}
      {verificationModal}
    </Flex>
  );
};

export default NoProfileScreen;
