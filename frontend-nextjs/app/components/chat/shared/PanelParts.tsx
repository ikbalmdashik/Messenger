"use client";

import React, { useState } from "react";

import { useRouter } from "next/navigation";

import { Box, Flex, Text } from "@radix-ui/themes";

import { ChevronDown } from "lucide-react";

import { SettingsItem } from "../../settings/ui";

/*
 * Building blocks shared by the chat's right-hand
 * panels (direct-chat profile and group info).
 */

/**
 * Collapsible details section ("dropdown").
 */
export const Section = ({
  icon,
  title,
  defaultOpen = false,
  open: controlledOpen,
  onOpenChange,
  action,
  flush = false,
  children,
}: {
  icon: React.ReactNode;
  title: React.ReactNode;
  /** Children are Settings rows: no padding, row dividers. */
  flush?: boolean;
  defaultOpen?: boolean;
  /** Optional controlled state. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Shown at the right of the header when open. */
  action?: React.ReactNode;
  children: React.ReactNode;
}) => {
  const [innerOpen, setInnerOpen] = useState(defaultOpen);

  const open = controlledOpen ?? innerOpen;

  const setOpen = (update: (current: boolean) => boolean) => {
    const next = update(open);
    setInnerOpen(next);
    onOpenChange?.(next);
  };

  return (
    // A Settings card: header row, then the content under a divider.
    <div className="settings-group">
      <Flex align="center" pr={action && open ? "2" : "0"}>
        <button
          type="button"
          onClick={() => setOpen((current) => !current)}
          aria-expanded={open}
          className="flex min-h-[44px] w-full cursor-pointer items-center gap-2.5 px-3.5 py-2 text-left transition-colors hover:bg-[var(--gray-a3)]"
        >
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--accent-a3)] text-[var(--accent-11)] [&>svg]:h-[13px] [&>svg]:w-[13px]">
            {icon}
          </span>
          <Text size="2" weight="medium" className="flex-1">
            {title}
          </Text>
          <ChevronDown
            size={16}
            className={`text-[var(--gray-9)] transition-transform duration-200 ${
              open ? "rotate-180" : ""
            }`}
          />
        </button>

        {action && open && <Box className="shrink-0">{action}</Box>}
      </Flex>

      {open &&
        (flush ? (
          // Rows go edge to edge, with their own dividers.
          <div className="settings-rows">{children}</div>
        ) : (
          <Box px="3.5" pb="3" pt="3">
            {children}
          </Box>
        ))}
    </div>
  );
};

/**
 * A panel action ("Block", "Delete chat", "Add people") as a
 * Settings row: round icon, label, red when it's destructive.
 * Put several inside one SettingsGroup. When it's disabled,
 * `title` (the reason) shows under the label.
 */
export const HighlightAction = ({
  icon,
  label,
  danger = false,
  disabled = false,
  title,
  onClick,
  href,
}: {
  title?: string;
  icon: React.ReactNode;
  label: string;
  danger?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  /** In-app link (keeps the chat page, no full reload). */
  href?: string;
}) => {
  const router = useRouter();

  return (
    <SettingsItem
      icon={icon}
      label={label}
      hint={disabled && title ? title : undefined}
      danger={danger}
      disabled={disabled}
      chevron={Boolean(href)}
      onClick={href ? () => router.push(href) : onClick}
    />
  );
};
