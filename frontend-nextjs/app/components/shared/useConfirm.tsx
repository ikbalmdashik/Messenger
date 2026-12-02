"use client";

import React, { useCallback, useRef, useState } from "react";

import { AlertDialog, Box } from "@radix-ui/themes";

import { ArrowRight, TriangleAlert, type LucideIcon } from "lucide-react";

import { SettingsItem } from "../settings/ui";
import {
  DialogHeader,
  DialogTone,
  inferDialogIcon,
} from "./DialogParts";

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
}> = ({ changes, action }) => (
  // Same rows and dividers as the Settings cards, on the
  // input-field background so it sits well in a dialog.
  <div className="settings-group change-list max-h-72 overflow-y-auto text-left">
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

  /** The confirm action as a Settings row. */
  const confirmRow = (
    <SettingsItem
      icon={options?.danger ? <TriangleAlert size={16} /> : <ArrowRight size={16} />}
      label={options?.confirmLabel ?? "Confirm"}
      danger={options?.danger}
      chevron={false}
      onClick={() => settle(true)}
    />
  );

  const confirmDialog = (
    <AlertDialog.Root
      open={options !== null}
      onOpenChange={(open) => {
        if (!open) {
          settle(false);
        }
      }}
    >
      <AlertDialog.Content maxWidth="440px">
        <DialogHeader
          icon={
            options?.icon ??
            inferDialogIcon(
              `${options?.title ?? ""} ${options?.confirmLabel ?? ""}`,
              options?.danger,
            )
          }
          tone={options?.tone ?? (options?.danger ? "danger" : "accent")}
          title={options?.title}
          description={options?.description}
        />

        {/* Settings look: what changes / happens, then the
            action, all as rows in one card. */}
        <Box mt="5" className="text-left">
          {options?.changes && options.changes.length > 0 ? (
            <ChangeList changes={options.changes} action={confirmRow} />
          ) : (
            <div className="settings-group change-list">
              {options?.consequences?.map((item, index) => (
                <div
                  key={index}
                  className="flex items-start gap-2.5 px-3.5 py-2.5 text-sm text-[var(--gray-12)]"
                  style={{ "--divider-inset": "0.875rem" } as React.CSSProperties}
                >
                  <span
                    aria-hidden
                    className={`mt-[7px] size-1.5 shrink-0 rounded-full ${
                      options?.danger ? "bg-[var(--red-9)]" : "bg-[var(--accent-9)]"
                    }`}
                  />
                  <span className="min-w-0 flex-1 text-pretty">{item}</span>
                </div>
              ))}
              {confirmRow}
            </div>
          )}
        </Box>
      </AlertDialog.Content>
    </AlertDialog.Root>
  );

  return { confirm, confirmDialog };
};

export default useConfirm;
