"use client";

import React, { useEffect, useState } from "react";

import { Check, Clock, Infinity as InfinityIcon, TimerOff } from "lucide-react";

import { SUSPENSION_OPTIONS } from "@/app/lib/suspension";

import { AppModal, ModalActions } from "../../shared/AppModal";
import { SettingsGroup, SettingsItem } from "../../settings/ui";

interface SuspendDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;

  /** Who is being suspended, e.g. "Alex" or "3 members". */
  targetLabel: string;

  /** Extra line under the title. */
  description?: React.ReactNode;

  busy?: boolean;

  /** minutes: null = until lifted. */
  onConfirm: (minutes: number | null) => void;
}

/**
 * Pick how long someone can't send messages.
 */
const SuspendDialog: React.FC<SuspendDialogProps> = ({
  open,
  onOpenChange,
  targetLabel,
  description,
  busy = false,
  onConfirm,
}) => {
  // Index into SUSPENSION_OPTIONS; default 1 hour.
  const [choice, setChoice] = useState(1);

  useEffect(() => {
    if (open) {
      setChoice(1);
    }
  }, [open]);

  const selected = SUSPENSION_OPTIONS[choice];

  // Built on the app's one modal: change AppModal, change all.
  return (
    <AppModal
      open={open}
      onOpenChange={onOpenChange}
      closeDisabled={busy}
      icon={TimerOff}
      tone="warning"
      title={<>Suspend {targetLabel}?</>}
    >
      <SettingsGroup title="Duration">
        {SUSPENSION_OPTIONS.map((option, index) => (
          <SettingsItem
            key={option.label}
            icon={
              option.minutes === null ? (
                <InfinityIcon size={16} />
              ) : (
                <Clock size={16} />
              )
            }
            label={option.label}
            onClick={() => setChoice(index)}
            trailing={
              index === choice ? (
                <Check size={18} className="shrink-0 text-[var(--accent-11)]" />
              ) : (
                <span className="w-[18px] shrink-0" />
              )
            }
          />
        ))}
      </SettingsGroup>

      <ModalActions
        info={description ??
          "They can still read the chat but can't send messages until the suspension ends or you lift it."}
        actions={[
          {
            label: `Suspend${selected.minutes === null ? "" : ` for ${selected.label}`}`,
            icon: <TimerOff size={16} />,
            danger: true,
            loading: busy,
            onClick: () => onConfirm(selected.minutes),
          },
        ]}
      />
    </AppModal>
  );
};

export default SuspendDialog;
