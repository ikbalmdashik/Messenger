"use client";

import React, { useState } from "react";

import axios from "axios";
import { toast } from "sonner";

import { ArrowLeftRight, KeyRound, UserPlus } from "lucide-react";

import API_ENDPOINTS from "@/app/routes/api";
import Routes from "@/app/routes/routes";
import { getErrorMessage } from "@/app/lib/apiError";
import { broadcastAuth } from "@/app/lib/session";

import {
  FieldError,
  SettingsDialog,
  SettingsGroup,
  SettingsInputItem,
  SettingsItem,
} from "./ui";

/** Where the code comes from, in the other account. */
const HOW_TO = [
  "Sign in to the other account",
  "Settings → Chat profiles → the profile",
  "Move to another account, then copy the code",
];

/**
 * Bring an existing chat profile from another mail
 * account into this one with its one-time code. The
 * profile opens here, so the app reloads as it.
 * Used in Settings → Chat profiles and Switch profile.
 */
const ClaimProfileDialog = ({
  title = "Add with a code",
  onClose,
}: {
  title?: string;
  onClose: () => void;
}) => {
  const [code, setCode] = useState("");
  /** Errors show once Add profile is pressed. */
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);

  const cleaned = code.replace(/[\s-]/g, "");
  const error = !cleaned
    ? "Code is required"
    : cleaned.length !== 8
      ? "Code must be 8 characters"
      : null;

  const submit = async () => {
    setSubmitted(true);
    if (error) return;

    try {
      setBusy(true);

      const { data } = await axios.post<{ profile: { fullName: string } }>(
        API_ENDPOINTS.ClaimTransfer,
        { code },
        { withCredentials: true },
      );

      toast.success(`${data.profile.fullName} is now in this account.`);
      broadcastAuth("ACCOUNT_SWITCHED");
      // Full load: chat sockets connect as the added profile.
      window.location.assign(Routes.Chat);
    } catch (err) {
      toast.error(getErrorMessage(err, "Couldn't use that code."));
      setBusy(false);
    }
  };

  return (
    <SettingsDialog
      icon={ArrowLeftRight}
      title={title}
      description="Move a chat profile, with its chats and groups, from another account into this one."
      onClose={onClose}
    >
      <SettingsGroup title="How to get the code">
        {HOW_TO.map((step, index) => (
          <SettingsItem
            key={step}
            icon={<span className="text-xs font-semibold">{index + 1}</span>}
            label={step}
          />
        ))}
      </SettingsGroup>

      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        {/* Input and action in one Settings card, like a sub-menu. */}
        <SettingsGroup title="Code">
          <SettingsInputItem
            icon={<KeyRound size={16} />}
            autoFocus
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            maxLength={12}
            placeholder="Enter code, e.g. ABCD2345"
            aria-label="Code"
            value={code}
            invalid={submitted && Boolean(error)}
            onChange={(event) => setCode(event.target.value.toUpperCase())}
          />
          {/* Shown once something is typed. */}
          {cleaned && (
            <SettingsItem
              icon={<UserPlus size={16} />}
              label="Add profile"
              chevron={false}
              loading={busy}
              onClick={() => void submit()}
            />
          )}
        </SettingsGroup>
        <FieldError message={submitted ? error : null} />
      </form>
    </SettingsDialog>
  );
};

export default ClaimProfileDialog;
