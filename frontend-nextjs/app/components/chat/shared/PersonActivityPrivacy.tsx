"use client";

import React, { useEffect, useState } from "react";

import axios from "axios";
import { toast } from "sonner";

import { Box, Button, Flex, Select, Text } from "@radix-ui/themes";

import API_ENDPOINTS, {
  ActivityKey,
  ActivityOverride,
  ActivityPersonResponse,
  UserActivityPrivacy,
} from "@/app/routes/api";
import { getErrorMessage } from "@/app/lib/apiError";

const ROWS: { key: ActivityKey; label: string }[] = [
  { key: "onlineStatus", label: "See when I'm online" },
  { key: "lastSeen", label: "See my last seen" },
  { key: "readReceipts", label: "See when I've read" },
  { key: "typingIndicator", label: "See when I'm typing" },
];

const EMPTY: ActivityOverride = {
  onlineStatus: null,
  lastSeen: null,
  readReceipts: null,
  typingIndicator: null,
};

/**
 * What my default means for this person. "Direct
 * chats only" counts as shown here, since these
 * controls are opened from a 1:1 chat or a list of
 * people I chose; the server checks it for real.
 */
const defaultShows = (defaults: UserActivityPrivacy, key: ActivityKey) => {
  const value = defaults[key];

  return typeof value === "boolean" ? value : value !== "NOBODY";
};

const toValue = (value: boolean | null) =>
  value === null ? "default" : value ? "show" : "hide";

const fromValue = (value: string) =>
  value === "default" ? null : value === "show";

interface PersonActivityPrivacyProps {
  userId: number;
  name: string;
  /** Called after each save with the new exceptions. */
  onChange?: (override: ActivityOverride) => void;
}

/**
 * My activity privacy for one person: each item
 * follows my default or is shown / hidden for them.
 */
const PersonActivityPrivacy: React.FC<PersonActivityPrivacyProps> = ({
  userId,
  name,
  onChange,
}) => {
  const [override, setOverride] = useState<ActivityOverride>(EMPTY);
  const [defaults, setDefaults] = useState<UserActivityPrivacy | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;

    setOverride(EMPTY);
    setDefaults(null);

    axios
      .post<ActivityPersonResponse>(
        API_ENDPOINTS.ActivityPerson,
        { userId },
        { withCredentials: true },
      )
      .then((response) => {
        if (!cancelled) {
          setOverride(response.data.override);
          setDefaults(response.data.defaults);
        }
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [userId]);

  const save = async (patch: Partial<ActivityOverride>) => {
    const previous = override;

    setOverride({ ...override, ...patch });
    setSaving(true);

    try {
      const response = await axios.post<ActivityOverride>(
        API_ENDPOINTS.UpdateActivityPerson,
        { userId, ...patch },
        { withCredentials: true },
      );

      setOverride(response.data);
      onChange?.(response.data);
    } catch (error) {
      setOverride(previous);
      toast.error(getErrorMessage(error, "Couldn't save."));
    } finally {
      setSaving(false);
    }
  };

  if (!defaults) {
    return (
      <Text size="1" color="gray">
        Loading…
      </Text>
    );
  }

  const customised = ROWS.some((row) => override[row.key] !== null);

  return (
    <Flex direction="column" gap="2">
      <Text size="1" color="gray">
        What {name} can see. &ldquo;Default&rdquo; follows Settings → Privacy.
      </Text>

      {ROWS.map((row) => (
        <Flex key={row.key} align="center" justify="between" gap="2">
          <Text size="2" className="min-w-0 truncate">
            {row.label}
          </Text>

          <Box className="shrink-0">
            <Select.Root
              size="1"
              value={toValue(override[row.key])}
              disabled={saving}
              onValueChange={(value) =>
                void save({ [row.key]: fromValue(value) })
              }
            >
              <Select.Trigger className="w-32" />
              <Select.Content>
                <Select.Item value="default">
                  Default ({defaultShows(defaults, row.key) ? "show" : "hide"})
                </Select.Item>
                <Select.Item value="show">Show</Select.Item>
                <Select.Item value="hide">Hide</Select.Item>
              </Select.Content>
            </Select.Root>
          </Box>
        </Flex>
      ))}

      {customised && (
        <Flex justify="end">
          <Button
            size="1"
            variant="ghost"
            color="gray"
            disabled={saving}
            onClick={() => void save({ ...EMPTY })}
          >
            Use my defaults
          </Button>
        </Flex>
      )}
    </Flex>
  );
};

export default PersonActivityPrivacy;
