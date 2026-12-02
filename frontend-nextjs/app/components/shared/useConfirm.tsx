"use client";

import React, { useCallback, useRef, useState } from "react";


import { ArrowRight, TriangleAlert, type LucideIcon } from "lucide-react";

import { DialogTone, inferDialogIcon } from "./DialogParts";
import {
  AppModal,
  ModalAction,
  ModalActionRows,
  ModalList,
} from "./AppModal";

/**
 * One changed value shown as "Label: before → after".
 */
export interface ChangeItem {
  label: string;
  from: string;
  to: string;
}

export interface ConfirmOptions {
  title: string;
  description?: React.ReactNode;

  /** Field-by-field changes (edits). */
  changes?: ChangeItem[];

  /** What will happen (destructive actions). */
  consequences?: string[];

  confirmLabel?: string;
  danger?: boolean;

  /** Header icon; picked from the title/label when omitted. */
  icon?: LucideIcon;

  /** Icon badge color; "danger" when `danger`, else accent. */
  tone?: DialogTone;
}

const EMPTY = "Not set";

const show = (value: string) => (value.trim() ? value : EMPTY);

/**
 * Build a ChangeItem only when the value changed.
 */
export const changed = (
  label: string,
  from: string | number | null | undefined,
  to: string | number | null | undefined,
): ChangeItem[] => {
  const before = show(String(from ?? ""));
  const after = show(String(to ?? ""));

  return before === after ? [] : [{ label, from: before, to: after }];
};

/**
 * "Label: before → after" rows, one per change.
 */
export const ChangeList: React.FC<{
  changes: ChangeItem[];
  /** A row after the changes, in the same card (e.g. "Next"). */
  action?: React.ReactNode;
  /** An explanation row before the changes, in the same card. */
  intro?: React.ReactNode;
}> = ({ changes, action, intro }) => (
  // Same rows and dividers as the Settings cards, on the
  // input-field background so it sits well in a dialog.
  <div className="settings-group change-list max-h-72 overflow-y-auto text-left">
    {intro && (
      <div
        className="px-3.5 py-2.5 text-sm leading-snug text-pretty text-[var(--gray-11)]"
        style={{ "--divider-inset": "0.875rem" } as React.CSSProperties}
      >
        {intro}
      </div>
    )}
    {changes.map((change, index) => (
      <div
        key={`${change.label}-${index}`}
        // Like a Settings row: label left, the change right.
        className="flex min-h-[40px] items-center justify-between gap-3 px-3.5 py-2"
      >
        <span className="shrink-0 text-sm text-[var(--gray-12)]">
          {change.label}
        </span>

        <span className="flex min-w-0 flex-wrap items-center justify-end gap-x-2 gap-y-0.5 text-right text-sm">
          <span
            className={`min-w-0 break-words text-[var(--gray-9)] ${
              change.from === EMPTY ? "italic" : "line-through"
            }`}
          >
            {change.from}
          </span>
          <ArrowRight size={14} className="shrink-0 text-[var(--accent-11)]" />
          <span
            className={`min-w-0 break-words font-medium ${
              change.to === EMPTY
                ? "italic text-[var(--gray-10)]"
                : "text-[var(--gray-12)]"
            }`}
          >
            {change.to}
          </span>
        </span>
      </div>
    ))}
    {action}
  </div>
);

/**
 * Promise-based confirmation dialog.
 *
 *   const { confirm, confirmDialog } = useConfirm();
 *   if (!(await confirm({ title, changes }))) return;
 *   ...
 *   return <>{confirmDialog}</>;
 */
export const useConfirm = () => {
  const [options, setOptions] = useState<ConfirmOptions | null>(null);

  const resolverRef = useRef<((ok: boolean) => void) | null>(null);

  const settle = useCallback((ok: boolean) => {
    resolverRef.current?.(ok);
    resolverRef.current = null;
    setOptions(null);
  }, []);

  const confirm = useCallback((next: ConfirmOptions) => {
    resolverRef.current?.(false);

    setOptions(next);

    return new Promise<boolean>((resolve) => {
      resolverRef.current = resolve;
    });
  }, []);

  /** The confirm action, as the modal's row. */
  const confirmAction: ModalAction = {
    label: options?.confirmLabel ?? "Confirm",
    icon: options?.danger ? <TriangleAlert size={16} /> : <ArrowRight size={16} />,
    danger: options?.danger,
    onClick: () => settle(true),
  };

  // Built on the app's one modal: change AppModal, change all.
  const confirmDialog = (
    <AppModal
      open={options !== null}
      onOpenChange={(open) => {
        if (!open) settle(false);
      }}
      icon={
        options?.icon ??
        inferDialogIcon(
          `${options?.title ?? ""} ${options?.confirmLabel ?? ""}`,
          options?.danger,
        )
      }
      tone={options?.tone ?? (options?.danger ? "danger" : "accent")}
      title={options?.title}
      // The description goes into the card below, like "Delete chat".
    >
      {options?.changes && options.changes.length > 0 ? (
        // What changes, then the action, in one card.
        <ChangeList
          intro={options.description}
          changes={options.changes}
          action={<ModalActionRows actions={[confirmAction]} />}
        />
      ) : (
        // What happens, then the action, in one card.
        <ModalList
          items={[
            ...(options?.description ? [options.description] : []),
            ...(options?.consequences ?? []),
          ]}
          tone={options?.danger ? "danger" : "accent"}
          actions={[confirmAction]}
        />
      )}
    </AppModal>
  );

  return { confirm, confirmDialog };
};

export default useConfirm;
