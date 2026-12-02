"use client";

import React from "react";

import { AlertDialog, Dialog, Flex, IconButton } from "@radix-ui/themes";

import {
  ArrowRightLeft,
  AtSign,
  Ban,
  CircleHelp,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  type LucideIcon,
  Mail,
  PencilLine,
  Power,
  PowerOff,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Timer,
  Trash2,
  TriangleAlert,
  UserMinus,
  UserPlus,
  UserRoundCheck,
  X,
} from "lucide-react";

export type DialogTone = "danger" | "warning" | "accent" | "success";

const TONE_STYLES: Record<DialogTone, React.CSSProperties> = {
  danger: {
    color: "var(--destructive)",
    backgroundColor: "color-mix(in oklch, var(--destructive) 12%, transparent)",
  },
  warning: {
    color: "var(--amber-11)",
    backgroundColor: "var(--amber-a3)",
  },
  accent: {
    color: "var(--sidebar-primary)",
    backgroundColor: "color-mix(in oklch, var(--sidebar-primary) 16%, transparent)",
  },
  success: {
    color: "var(--green-11)",
    backgroundColor: "var(--green-a3)",
  },
};

/**
 * Pick an icon from a confirmation's wording, so every
 * confirm() call gets a fitting icon without passing one.
 * Order matters: more specific phrases come first.
 */
const ICON_RULES: [RegExp, LucideIcon][] = [
  [/\b(log ?out|sign ?out)\b/i, LogOut],
  [/\bunblock\b/i, ShieldCheck],
  [/\bblock\b/i, Ban],
  [/\bstop ignoring\b/i, Eye],
  [/\bignore\b/i, EyeOff],
  [/\bsuspen/i, Timer],
  [/\bdelete\b/i, Trash2],
  [/\bremove\b/i, UserMinus],
  [/\badd\b/i, UserPlus],
  [/\badmin\b/i, UserRoundCheck],
  [/\bdeactivate\b/i, PowerOff],
  [/\bactivate\b/i, Power],
  [/\breset\b/i, RotateCcw],
  [/\bmove\b/i, ArrowRightLeft],
  [/\bemail\b/i, Mail],
  [/\bpassword\b/i, KeyRound],
  [/\busername\b/i, AtSign],
  [/\b(see|privacy|visib)/i, Eye],
  [/\b(permission|defaults|settings)\b/i, SlidersHorizontal],
  [/\b(change|update|save|edit)\b/i, PencilLine],
];

export const inferDialogIcon = (
  text: string,
  danger?: boolean,
): LucideIcon => {
  const match = ICON_RULES.find(([pattern]) => pattern.test(text));

  if (match) {
    return match[1];
  }

  return danger ? TriangleAlert : CircleHelp;
};

interface DialogHeaderProps {
  icon: LucideIcon;
  tone?: DialogTone;
  title: React.ReactNode;
  description?: React.ReactNode;

  /** Which Radix primitive provides Title/Description. */
  kind?: "alert" | "dialog";

  /** Show the top-right X (acts as Cancel). Default true. */
  closable?: boolean;

  /** Disable the X, e.g. while the action is running. */
  closeDisabled?: boolean;
}

/**
 * Top-right X that closes the dialog like Cancel.
 */
export const DialogCloseButton: React.FC<{
  kind?: "alert" | "dialog";
  disabled?: boolean;
}> = ({ kind = "alert", disabled = false }) => {
  const Close = kind === "alert" ? AlertDialog.Cancel : Dialog.Close;

  return (
    <Close>
      <IconButton
        type="button"
        variant="ghost"
        color="gray"
        aria-label="Close"
        disabled={disabled}
        size="1"
        className="dialog-close m-0"
      >
        <X size={16} />
      </IconButton>
    </Close>
  );
};

/**
 * Round tinted badge holding an icon (dialogs, auth cards).
 */
export const DialogIconBadge: React.FC<{
  icon: LucideIcon;
  tone?: DialogTone;
}> = ({ icon: Icon, tone = "accent" }) => (
  <span
    aria-hidden
    className="mb-2 flex size-16 shrink-0 items-center justify-center rounded-full"
    style={TONE_STYLES[tone]}
  >
    <Icon size={32} strokeWidth={1.75} />
  </span>
);

/**
 * Centered dialog header: icon badge, then title, then subtitle.
 */
export const DialogHeader: React.FC<DialogHeaderProps> = ({
  icon: Icon,
  tone = "accent",
  title,
  description,
  kind = "alert",
  closable = true,
  closeDisabled = false,
}) => {
  const Parts = kind === "alert" ? AlertDialog : Dialog;

  return (
    <Flex direction="column" align="center" className="gap-1.5 text-center">
      {closable && <DialogCloseButton kind={kind} disabled={closeDisabled} />}

      <DialogIconBadge icon={Icon} tone={tone} />

      <Parts.Title size="5" weight="medium" mb="0" className="text-balance">
        {title}
      </Parts.Title>

      {description ? (
        <Parts.Description
          size="2"
          color="gray"
          className="text-pretty"
        >
          {description}
        </Parts.Description>
      ) : (
        // Radix warns without a description; keep one for screen readers.
        <Parts.Description className="sr-only">{title}</Parts.Description>
      )}
    </Flex>
  );
};

/**
 * Footer row: equal-width buttons, same height and spacing in
 * every dialog. With `stack` (3+ actions) they go full-width
 * in a column, primary action on top.
 */
export const DialogActions: React.FC<{
  children: React.ReactNode;
  stack?: boolean;
}> = ({ children, stack = false }) => (
  <div
    className={
      stack
        ? "dialog-actions mt-6 flex flex-col gap-2"
        : "dialog-actions mt-6 grid auto-cols-fr grid-flow-col gap-2"
    }
  >
    {children}
  </div>
);
