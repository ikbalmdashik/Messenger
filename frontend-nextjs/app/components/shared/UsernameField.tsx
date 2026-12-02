"use client";

import { useEffect, useRef, useState } from "react";

import axios from "axios";

import { Flex, Spinner, Text, TextField } from "@radix-ui/themes";
import { AtSign, Check, X } from "lucide-react";

import API_ENDPOINTS, { UsernameCheck } from "@/app/routes/api";

export type UsernameStatus = "idle" | "checking" | "available" | "invalid";

/** Same rule as the server: 3–30 of a-z 0-9 . _ , starting with a-z/0-9. */
const PATTERN = /^[a-z0-9][a-z0-9._]{2,29}$/;

/**
 * Live "available?" check for a username (debounced).
 * `current` is the user's own username, which always
 * counts as fine.
 */
export const useUsernameCheck = (
  value: string,
  current: string | null = null,
  onStatusChange?: (status: UsernameStatus) => void,
) => {
  const [status, setStatus] = useState<UsernameStatus>("idle");
  const [message, setMessage] = useState<string | null>(null);
  const requestRef = useRef(0);

  const report = (next: UsernameStatus, text: string | null) => {
    setStatus(next);
    setMessage(text);
    onStatusChange?.(next);
  };

  useEffect(() => {
    const username = value.trim().toLowerCase();
    const request = ++requestRef.current;

    if (!username) {
      report("idle", null);
      return;
    }

    if (current && username === current.toLowerCase()) {
      report("available", "This is your current username.");
      return;
    }

    if (!PATTERN.test(username)) {
      report(
        "invalid",
        'Use 3–30 lowercase letters, numbers, "." or "_", starting with a letter or number.',
      );
      return;
    }

    report("checking", null);

    const timer = setTimeout(() => {
      axios
        .post<UsernameCheck>(
          API_ENDPOINTS.CheckUsername,
          { username },
          { withCredentials: true },
        )
        .then(({ data }) => {
          if (request !== requestRef.current) return;

          report(
            data.available ? "available" : "invalid",
            data.available ? `@${username} is available.` : data.message,
          );
        })
        .catch(() => {
          if (request === requestRef.current) report("idle", null);
        });
    }, 350);

    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, current]);

  return { status, message };
};

/** ✓ / ✗ / spinner for a username's check status. */
export const UsernameStatusIcon = ({ status }: { status: UsernameStatus }) =>
  status === "checking" ? (
    <Spinner size="1" />
  ) : status === "available" ? (
    <Check size={16} className="text-green-600" />
  ) : status === "invalid" ? (
    <X size={16} className="text-red-500" />
  ) : null;

/** Lowercase, no spaces: what a username input accepts. */
export const cleanUsernameInput = (value: string) =>
  value.toLowerCase().replace(/\s+/g, "");

/**
 * Username input with a live "available?" check
 * (debounced). `current` is the user's own username,
 * which always counts as fine.
 */
const UsernameField = ({
  value,
  onChange,
  onStatusChange,
  current = null,
  autoFocus = false,
}: {
  value: string;
  onChange: (value: string) => void;
  onStatusChange?: (status: UsernameStatus) => void;
  current?: string | null;
  autoFocus?: boolean;
}) => {
  const { status, message } = useUsernameCheck(value, current, onStatusChange);

  return (
    <Flex direction="column" gap="1">
      <TextField.Root
        size="3"
        autoFocus={autoFocus}
        autoCapitalize="none"
        autoComplete="username"
        spellCheck={false}
        maxLength={30}
        placeholder="username"
        value={value}
        onChange={(event) => onChange(cleanUsernameInput(event.target.value))}
      >
        <TextField.Slot>
          <AtSign size={16} />
        </TextField.Slot>
        <TextField.Slot side="right">
          <UsernameStatusIcon status={status} />
        </TextField.Slot>
      </TextField.Root>

      {message && (
        <Text size="1" color={status === "invalid" ? "red" : "green"}>
          {message}
        </Text>
      )}
    </Flex>
  );
};

export default UsernameField;
