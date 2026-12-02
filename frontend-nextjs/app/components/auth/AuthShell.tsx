"use client";

import React from "react";

import { Box, Flex, Text } from "@radix-ui/themes";
import { MessageCircle, type LucideIcon } from "lucide-react";

import {
  DialogIconBadge,
  DialogTone,
  inferDialogIcon,
} from "../shared/DialogParts";
import { SettingsNotice } from "../settings/ui";

/**
 * Frame for the signed-out pages (login, set password,
 * create chat profile, email links): logo + card.
 */
const AuthShell = ({
  title,
  description,
  icon,
  tone = "accent",
  children,
}: {
  title: string;
  description?: React.ReactNode;
  /** Badge above the title; picked from the title when omitted. */
  icon?: LucideIcon;
  tone?: DialogTone;
  children: React.ReactNode;
}) => (
  <Flex align="center" justify="center" className="min-h-[100dvh] p-4">
    <Box className="w-full max-w-md">
      <Flex align="center" justify="center" gap="3" mb="6">
        <MessageCircle className="h-8 w-8 text-sidebar-primary" />
        <Text
          size="8"
          weight="bold"
          className="text-sidebar-primary"
        >
          Messenger
        </Text>
      </Flex>

      {/* Same card as the app's other full-page states. */}
      <div className="profile-card px-6 py-8">
        <Flex direction="column" align="center" gap="2" className="text-center">
          <DialogIconBadge
            icon={icon ?? inferDialogIcon(title)}
            tone={tone}
          />

          <Text as="div" size="6" weight="medium" className="text-balance">
            {title}
          </Text>

          {description && (
            <Text as="p" size="2" color="gray" className="text-pretty">
              {description}
            </Text>
          )}
        </Flex>

        <Box mt="5" className="text-left">
          {children}
        </Box>
      </div>
    </Box>
  </Flex>
);

/** Success / error message inside an auth card (Settings look). */
export const AuthNotice = ({
  type,
  children,
}: {
  type: "success" | "error";
  children: React.ReactNode;
}) => (
  <SettingsNotice type={type} className="mb-4">
    {children}
  </SettingsNotice>
);

export default AuthShell;
