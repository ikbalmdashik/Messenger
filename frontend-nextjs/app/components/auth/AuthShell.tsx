"use client";

import React from "react";

import { Box, Flex, Text } from "@radix-ui/themes";
import {
  AlertCircle,
  CheckCircle2,
  MessageCircle,
  type LucideIcon,
} from "lucide-react";

import {
  DialogIconBadge,
  DialogTone,
  inferDialogIcon,
} from "../shared/DialogParts";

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

/** Inline success / error line inside an auth card. */
export const AuthNotice = ({
  type,
  children,
}: {
  type: "success" | "error";
  children: React.ReactNode;
}) => (
  <Box
    mb="4"
    className={`rounded-2xl border p-3 ${
      type === "success"
        ? "border-green-200 bg-green-50 text-green-700 dark:border-green-900 dark:bg-green-950/30 dark:text-green-400"
        : "border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-400"
    }`}
  >
    <Flex align="start" gap="2">
      {type === "success" ? (
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
      ) : (
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
      )}
      <Text size="2">{children}</Text>
    </Flex>
  </Box>
);

export default AuthShell;
