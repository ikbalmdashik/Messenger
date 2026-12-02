"use client";

import React, { useEffect, useState } from "react";

import axios from "axios";
import { toast } from "sonner";

import { Text } from "@radix-ui/themes";
import {
  Check,
  CheckCheck,
  Circle,
  Clock,
  Eye,
  EyeClosed,
  EyeOff,
  PenLine,
  RotateCcw,
} from "lucide-react";

import API_ENDPOINTS, {
  ActivityKey,
  ActivityOverride,
  ActivityPersonResponse,
  UserActivityPrivacy,
} from "@/app/routes/api";
import { getErrorMessage } from "@/app/lib/apiError";
import { AppModal } from "../../shared/AppModal";
import { SettingsGroup, SettingsItem } from "../../settings/ui";

const ROWS: { key: ActivityKey; label: string }[] = [
  { key: "onlineStatus", label: "See when I'm online" },
  { key: "lastSeen", label: "See my last seen" },
  { key: "readReceipts", label: "See when I've read" },
  { key: "typingIndicator", label: "See when I'm typing" },
];

/** Same icons as Settings → Privacy → Activity status. */
const ROW_ICONS: Record<ActivityKey, React.ReactNode> = {
  onlineStatus: <Circle size={16} />,
  lastSeen: <Clock size={16} />,
  readReceipts: <CheckCheck size={16} />,
  typingIndicator: <PenLine size={16} />,
};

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
  /** The item whose choices are open in the modal. */
  const [editing, setEditing] = useState<ActivityKey | null>(null);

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
      <Text size="1" color="gray" className="block px-3.5 py-2.5">
        Loading…
      </Text>
    );
  }

  const customised = ROWS.some((row) => override[row.key] !== null);

  /** "Default (show)" / "Show" / "Hide". */
  const describe = (key: ActivityKey) => {
    const value = toValue(override[key]);
    return value === "default"
      ? `Default (${defaultShows(defaults, key) ? "show" : "hide"})`
      : value === "show"
        ? "Show"
        : "Hide";
  };

  const opened = ROWS.find((row) => row.key === editing) ?? null;

  // Rows straight in the section card, with dividers.
  return (
    <>
      <Text size="1" color="gray" className="block px-3.5 py-2.5">
        What {name} can see. &ldquo;Default&rdquo; follows Settings → Privacy.
      </Text>

      {ROWS.map((row) => (
        <SettingsItem
          key={row.key}
          icon={ROW_ICONS[row.key]}
          label={row.label}
          value={describe(row.key)}
          disabled={saving}
          onClick={() => setEditing(row.key)}
        />
      ))}

      {customised && (
        <SettingsItem
          icon={<RotateCcw size={16} />}
          label="Use my defaults"
          chevron={false}
          disabled={saving}
          onClick={() => void save({ ...EMPTY })}
        />
      )}

      {/* The choices for one item, in the app's modal. */}
      {opened && (
        <AppModal
          icon={EyeClosed}
          title={opened.label}
          description={`For ${name}. "Default" follows Settings → Privacy.`}
          onClose={() => setEditing(null)}
        >
          <SettingsGroup>
            {(
              [
                {
                  value: "default",
                  label: `Default (${defaultShows(defaults, opened.key) ? "show" : "hide"})`,
                  icon: <RotateCcw size={16} />,
                },
                { value: "show", label: "Show", icon: <Eye size={16} /> },
                { value: "hide", label: "Hide", icon: <EyeOff size={16} /> },
              ] as const
            ).map((choice) => (
              <SettingsItem
                key={choice.value}
                icon={choice.icon}
                label={choice.label}
                disabled={saving}
                onClick={() => {
                  setEditing(null);
                  if (choice.value !== toValue(override[opened.key])) {
                    void save({ [opened.key]: fromValue(choice.value) });
                  }
                }}
                trailing={
                  choice.value === toValue(override[opened.key]) ? (
                    <Check size={18} className="shrink-0 text-[var(--accent-11)]" />
                  ) : (
                    <span className="w-[18px] shrink-0" />
                  )
                }
              />
            ))}
          </SettingsGroup>
        </AppModal>
      )}
    </>
  );
};

export default PersonActivityPrivacy;
