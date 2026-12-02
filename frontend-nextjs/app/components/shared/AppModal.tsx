"use client";

/*
 * ONE MODAL FOR THE WHOLE APP
 *
 * Every dialog is built from these pieces, so changing
 * them here changes every modal:
 *
 *   <AppModal icon title description notice onBack …>
 *     <ModalList items={[…]} />                 instructions / consequences
 *     <ChangeList changes={[…]} />               before → after
 *     <SettingsGroup> fields as rows </…>       forms
 *     <ModalActions actions={[…]} />             the buttons, as rows
 *   </AppModal>
 *
 * Layout (top to bottom): back arrow and close (×),
 * icon badge, title, a notice ("Wrong password",
 * "Code sent to …"), then the blocks: the description
 * as an info card first, then the content.
 */

import React from "react";

import { Dialog, Flex, IconButton } from "@radix-ui/themes";
import {
  ArrowLeft,
  ArrowRight,
  Info,
  Pencil,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react";

import { DialogHeader, DialogTone } from "./DialogParts";
import { ChangeList } from "./useConfirm";
import {
  type ReviewFlow,
  SettingsGroup,
  SettingsItem,
  SettingsNotice,
} from "../settings/ui";

/* ------------------------------------------------------------
   TYPES
------------------------------------------------------------ */

/** A button of a modal, drawn as a Settings row. */
export interface ModalAction {
  label: string;
  onClick: () => void;
  /** Round icon at the start; an arrow when left out. */
  icon?: React.ReactNode;
  /** Small text under the label. */
  hint?: string;
  /** Text on the right (e.g. "Change"). */
  value?: React.ReactNode;
  danger?: boolean;
  loading?: boolean;
  disabled?: boolean;
  /** Leave the row out. */
  hidden?: boolean;
  /** Show a › (it opens something). Default: no. */
  chevron?: boolean;
}

/** The message at the top: an error, or a success with an optional value. */
export interface ModalNotice {
  type: "error" | "success";
  message: React.ReactNode;
  /** Right side of the row, e.g. the email a code went to. */
  value?: React.ReactNode;
}

/* ------------------------------------------------------------
   THE MODAL
------------------------------------------------------------ */

export const AppModal = ({
  open = true,
  onOpenChange,
  onClose,
  icon = Pencil,
  tone = "accent",
  title,
  description,
  plainDescription = true,
  notice,
  error,
  flow,
  onBack,
  backDisabled = false,
  closeDisabled = false,
  dismissOnOutsideClick = false,
  width = 448,
  children,
}: {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Called when the modal closes (×, Escape, Back button of the browser…). */
  onClose?: () => void;
  /** Badge icon; a pencil when left out (edit dialogs). */
  icon?: LucideIcon;
  tone?: DialogTone;
  title: React.ReactNode;
  description?: React.ReactNode;
  /**
   * Default: plain text under the title (no card behind it).
   * false: an info card above the content instead.
   */
  plainDescription?: boolean;
  /** A general message at the top; null hides it. */
  notice?: ModalNotice | null;
  /** Shortcut for an error notice ("Couldn't save"). */
  error?: string | null;
  /**
   * Edit → review → verify: while `flow.step` is set, the
   * content is replaced by what changes and "Next: verify
   * it's you" (Back returns to the fields, draft kept).
   */
  flow?: ReviewFlow;
  /** Shows a back arrow (top-left) for a step inside the modal. */
  onBack?: () => void;
  backDisabled?: boolean;
  /** E.g. while saving: the × and Escape do nothing. */
  closeDisabled?: boolean;
  /** Off by default, so typed input isn't lost by a stray click. */
  dismissOnOutsideClick?: boolean;
  width?: number;
  children?: React.ReactNode;
}) => {
  const reviewing = Boolean(flow?.step);
  const shownDescription = reviewing
    ? "Check what's changing. Next, you'll verify it's you."
    : description;
  const generalError = flow?.error ?? error;
  const shownNotice: ModalNotice | null =
    notice ?? (generalError ? { type: "error", message: generalError } : null);
  const back = reviewing ? flow?.back : onBack;
  const hasDescription = Boolean(shownDescription) && !plainDescription;

  const content = flow ? (
    <>
      {/* Fields stay mounted while reviewing, so Back keeps the draft. */}
      <div className={reviewing ? "hidden" : "contents"}>{children}</div>

      {reviewing && flow.step && (
        <ChangeList
          changes={flow.step.changes}
          action={
            <ModalActionRows
              actions={[
                {
                  label: "Next: verify it's you",
                  icon: <ShieldCheck size={16} />,
                  loading: flow.busy,
                  onClick: () => void flow.confirm(),
                },
              ]}
            />
          }
        />
      )}
    </>
  ) : (
    children
  );

  return (
  <Dialog.Root
    open={open}
    onOpenChange={(next) => {
      if (!next && closeDisabled) return;
      onOpenChange?.(next);
      if (!next) onClose?.();
    }}
  >
    <Dialog.Content
      maxWidth={`${width}px`}
      className="overflow-hidden"
      onInteractOutside={
        dismissOnOutsideClick ? undefined : (event) => event.preventDefault()
      }
    >
      {back && (
        <IconButton
          type="button"
          variant="ghost"
          color="gray"
          size="1"
          aria-label="Back"
          className="dialog-close m-0"
          style={{ left: "1rem", right: "auto" }}
          disabled={backDisabled || flow?.busy}
          onClick={back}
        >
          <ArrowLeft size={16} />
        </IconButton>
      )}

      <Flex direction="column" align="center" className="pt-2 text-center">
        <DialogHeader
          kind="dialog"
          icon={icon}
          tone={tone}
          title={title}
          // Plain: text under the title. Otherwise a block below.
          description={plainDescription ? shownDescription : undefined}
          closeDisabled={closeDisabled}
        />

        {shownNotice && (
          <SettingsNotice
            type={shownNotice.type}
            value={shownNotice.value}
            className="mt-4 w-full"
          >
            {shownNotice.message}
          </SettingsNotice>
        )}

        {(hasDescription || content) && (
          <Flex
            direction="column"
            gap="3"
            width="100%"
            mt="5"
            className="text-left"
          >
            {hasDescription && <ModalInfo>{shownDescription}</ModalInfo>}
            {content}
          </Flex>
        )}
      </Flex>
    </Dialog.Content>
  </Dialog.Root>
  );
};

/* ------------------------------------------------------------
   BLOCKS
------------------------------------------------------------ */

/** A modal's explanation, as a card with an info icon. */
export const ModalInfo = ({ children }: { children: React.ReactNode }) => (
  <div className="settings-group change-list">
    <div className="flex items-start gap-2.5 px-3.5 py-2.5">
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--accent-a3)] text-[var(--accent-11)] [&>svg]:h-[13px] [&>svg]:w-[13px]">
        <Info />
      </span>
      <span className="min-w-0 flex-1 pt-0.5 text-sm leading-snug text-pretty text-[var(--gray-11)]">
        {children}
      </span>
    </div>
  </div>
);

/** Action rows without their own card (to put inside another card). */
export const ModalActionRows = ({ actions }: { actions: ModalAction[] }) => (
  <>
    {actions
      .filter((action) => !action.hidden)
      .map((action) => (
        <SettingsItem
          key={action.label}
          icon={action.icon ?? <ArrowRight size={16} />}
          label={action.label}
          hint={action.hint}
          value={action.value}
          danger={action.danger}
          loading={action.loading}
          disabled={action.disabled}
          chevron={action.chevron ?? false}
          onClick={action.onClick}
        />
      ))}
  </>
);

/**
 * The modal's buttons: rows in one card. With `info`, the
 * explanation comes first in the same card, like "Delete
 * chat": what happens, then the button.
 */
export const ModalActions = ({
  actions,
  title,
  info,
}: {
  actions: ModalAction[];
  /** Small uppercase title above the card. */
  title?: string;
  /** Explanation line(s) at the top of the same card. */
  info?: React.ReactNode | React.ReactNode[];
}) => {
  if (!actions.some((action) => !action.hidden)) return null;

  const lines = info === undefined || info === null || info === ""
    ? []
    : Array.isArray(info)
      ? info
      : [info];

  return lines.length > 0 ? (
    <ModalList items={lines} title={title} actions={actions} />
  ) : (
    <SettingsGroup title={title}>
      <ModalActionRows actions={actions} />
    </SettingsGroup>
  );
};

/**
 * Instructions, steps or consequences as rows with a dot
 * (or a number), in one card; `actions` join the same card,
 * like "Delete chat".
 */
export const ModalList = ({
  items,
  title,
  numbered = false,
  tone = "accent",
  actions,
}: {
  items: React.ReactNode[];
  title?: string;
  /** 1, 2, 3 instead of dots (for steps). */
  numbered?: boolean;
  tone?: "accent" | "danger";
  actions?: ModalAction[];
}) => (
  <div>
    {/* Like "Delete chat": the lines, then the buttons, in one card. */}
    {title && (
      <div className="mb-3 px-3.5 text-[11px] font-medium uppercase tracking-wide text-[var(--gray-11)]">
        {title}
      </div>
    )}
    <div className="settings-group change-list">
      {items.map((item, index) => (
        <div
          key={index}
          className="flex items-start gap-2.5 px-3.5 py-2.5 text-sm text-[var(--gray-12)]"
          style={{ "--divider-inset": "0.875rem" } as React.CSSProperties}
        >
          {numbered ? (
            <span
              aria-hidden
              className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--accent-a3)] text-[11px] font-semibold text-[var(--accent-11)]"
            >
              {index + 1}
            </span>
          ) : (
            <span
              aria-hidden
              className={`mt-[7px] size-1.5 shrink-0 rounded-full ${
                tone === "danger" ? "bg-[var(--red-9)]" : "bg-[var(--accent-9)]"
              }`}
            />
          )}
          <span className="min-w-0 flex-1 text-pretty">{item}</span>
        </div>
      ))}
      {actions && <ModalActionRows actions={actions} />}
    </div>
  </div>
);
