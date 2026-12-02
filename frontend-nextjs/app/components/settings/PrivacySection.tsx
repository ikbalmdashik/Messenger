"use client";

import React, { useCallback, useEffect, useState } from "react";

import axios from "axios";
import { toast } from "sonner";

import { Avatar } from "@radix-ui/themes";

import Switch from "../shared/Switch";

import {
  CheckCheck,
  Circle,
  Clock,
  GraduationCap,
  MapPin,
  PenLine,
  Eye,
  EyeOff,
  Phone,
  RotateCcw,
  Settings2,
  Users,
} from "lucide-react";

import API_ENDPOINTS, {
  ActivityKey,
  ActivityOverride,
  ActivityPerson,
  MyProfile,
  ProfileVisibility,
  UserActivityPrivacy,
  UserPrivacy,
} from "@/app/routes/api";
import { getErrorMessage } from "@/app/lib/apiError";
import {
  initialsOf,
  PRIVACY_SECTIONS,
  visibilityLabel,
} from "@/app/lib/profile";
import { changed, ConfirmOptions } from "../shared/useConfirm";

import {
  ACTIVITY_CHOICES,
  VISIBILITY_CHOICES,
} from "./options";
import {
  ChoiceList,
  ChoiceOption,
  OptionValue,
  SettingsGroup,
  SettingsItem,
  readSettingsState,
  SettingsPage,
  useSubPage,
} from "./ui";

/* ---------- Per-person exceptions ---------- */

type PersonChoice = "default" | "show" | "hide";

const toChoice = (value: boolean | null): PersonChoice =>
  value === null ? "default" : value ? "show" : "hide";

const fromChoice = (value: PersonChoice) =>
  value === "default" ? null : value === "show";

/**
 * What my global setting means for one person.
 * "Direct chats only" counts as shown (the server
 * applies the exact rule).
 */
const defaultShows = (settings: UserActivityPrivacy, key: ActivityKey) => {
  const value = settings[key];

  return typeof value === "boolean" ? value : value !== "NOBODY";
};

const personChoices = (
  name: string,
  shows: boolean,
): ChoiceOption<PersonChoice>[] => [
  {
    value: "default",
    label: `Use my setting (${shows ? "show" : "hide"})`,
    hint: "Follows your activity settings",
    icon: <Settings2 size={15} />,
  },
  {
    value: "show",
    label: "Show",
    hint: `${name} can always see it`,
    icon: <Eye size={15} />,
  },
  {
    value: "hide",
    label: "Hide",
    hint: `${name} never sees it`,
    icon: <EyeOff size={15} />,
  },
];

const PERSON_ROWS: {
  key: ActivityKey;
  label: string;
  icon: React.ReactNode;
  question: (name: string) => string;
}[] = [
  {
    key: "onlineStatus",
    label: "Online status",
    icon: <Circle size={16} />,
    question: (name) => `Can ${name} see when you're online?`,
  },
  {
    key: "lastSeen",
    label: "Last seen",
    icon: <Clock size={16} />,
    question: (name) => `Can ${name} see your last seen?`,
  },
  {
    key: "readReceipts",
    label: "Read receipts",
    icon: <CheckCheck size={16} />,
    question: (name) => `Can ${name} see when you've read?`,
  },
  {
    key: "typingIndicator",
    label: "Typing indicator",
    icon: <PenLine size={16} />,
    question: (name) => `Can ${name} see when you're typing?`,
  },
];

const PROFILE_ICONS: Record<keyof UserPrivacy, React.ReactNode> = {
  contact: <Phone size={16} />,
  education: <GraduationCap size={16} />,
  location: <MapPin size={16} />,
};

const SHORT_LABELS: Record<ActivityKey, string> = {
  onlineStatus: "online",
  lastSeen: "last seen",
  readReceipts: "read receipts",
  typingIndicator: "typing",
};

/** "Shows online · Hides typing" */
const summarize = (override: ActivityOverride) => {
  const shown: string[] = [];
  const hidden: string[] = [];

  for (const key of Object.keys(SHORT_LABELS) as ActivityKey[]) {
    if (override[key] === true) shown.push(SHORT_LABELS[key]);
    if (override[key] === false) hidden.push(SHORT_LABELS[key]);
  }

  return [
    shown.length ? `Shows ${shown.join(", ")}` : null,
    hidden.length ? `Hides ${hidden.join(", ")}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
};

interface PrivacySectionProps {
  profile: MyProfile;
  onProfileChange: (profile: MyProfile) => void;
  protect: (options: ConfirmOptions) => Promise<string | null>;
}

const PrivacySection: React.FC<PrivacySectionProps> = ({
  profile,
  onProfileChange,
  protect,
}) => {
  const { page, open, close } = useSubPage();
  const [saving, setSaving] = useState(false);

  /* ----------------------------------------------------------
     ACTIVITY (saves right away, no verification)
  ---------------------------------------------------------- */

  const activity = profile.activityPrivacy;

  const updateActivity = async <K extends keyof UserActivityPrivacy>(
    key: K,
    value: UserActivityPrivacy[K],
    then?: () => void,
  ) => {
    // Optimistic: flip it now, roll back on error.
    onProfileChange({
      ...profile,
      activityPrivacy: { ...activity, [key]: value },
    });

    try {
      setSaving(true);

      const response = await axios.post<UserActivityPrivacy>(
        API_ENDPOINTS.UpdateActivityPrivacy,
        { [key]: value },
        { withCredentials: true },
      );

      onProfileChange({ ...profile, activityPrivacy: response.data });
      then?.();
    } catch (error) {
      onProfileChange({ ...profile, activityPrivacy: activity });
      toast.error(getErrorMessage(error, "Couldn't save."));
    } finally {
      setSaving(false);
    }
  };

  /* People with their own activity settings. */
  const [people, setPeople] = useState<ActivityPerson[]>([]);

  const loadPeople = useCallback(async () => {
    try {
      const response = await axios.post<ActivityPerson[]>(
        API_ENDPOINTS.ActivityPeople,
        {},
        { withCredentials: true },
      );

      setPeople(Array.isArray(response.data) ? response.data : []);
    } catch {
      setPeople([]);
    }
  }, []);

  useEffect(() => {
    void loadPeople();
  }, [loadPeople]);

  const personChanged = (userId: number, override: ActivityOverride) => {
    const empty = Object.values(override).every((value) => value === null);

    setPeople((previous) =>
      empty
        ? previous.filter((person) => person.userId !== userId)
        : previous.map((person) =>
            person.userId === userId ? { ...person, ...override } : person,
          ),
    );

    if (empty) {
      close();
    }
  };

  const updatePerson = async (
    userId: number,
    patch: Partial<ActivityOverride>,
  ) => {
    try {
      setSaving(true);

      const response = await axios.post<ActivityOverride>(
        API_ENDPOINTS.UpdateActivityPerson,
        { userId, ...patch },
        { withCredentials: true },
      );

      personChanged(userId, response.data);

      // Back from the choice to the person's page.
      if (readSettingsState().settingsItem?.split("-").length === 3) {
        close();
      }
    } catch (error) {
      toast.error(getErrorMessage(error, "Couldn't save."));
    } finally {
      setSaving(false);
    }
  };

  /* ----------------------------------------------------------
     PROFILE DETAILS (verify it's you)
  ---------------------------------------------------------- */

  const updateProfilePrivacy = async (
    key: keyof UserPrivacy,
    value: ProfileVisibility,
  ) => {
    const section = PRIVACY_SECTIONS.find((item) => item.key === key);

    const verificationToken = await protect({
      title: "Change who can see your details?",
      changes: changed(
        section?.label ?? key,
        visibilityLabel(profile.privacy[key]),
        visibilityLabel(value),
      ),
      confirmLabel: "Continue",
    });

    if (!verificationToken) {
      return;
    }

    try {
      setSaving(true);

      const response = await axios.post<MyProfile>(
        API_ENDPOINTS.UpdateMyProfile,
        { verificationToken, privacy: { ...profile.privacy, [key]: value } },
        { withCredentials: true },
      );

      onProfileChange(response.data);
      toast.success("Saved.");
      close();
    } catch (error) {
      toast.error(getErrorMessage(error, "Couldn't save."));
    } finally {
      setSaving(false);
    }
  };

  /* ----------------------------------------------------------
     SUB-PAGES
  ---------------------------------------------------------- */

  if (page === "online" || page === "lastSeen") {
    const key = page === "online" ? "onlineStatus" : "lastSeen";

    return (
      <SettingsPage
        title={page === "online" ? "Online status" : "Last seen"}
        onBack={close}
      >
        <ChoiceList
          title={
            page === "online"
              ? "Who can see when you're online?"
              : "Who can see your last seen?"
          }
          footer={
            page === "online"
              ? "People who can't see it see you as offline. Blocked people never see it."
              : "Blocked people never see it. For exceptions, use Custom for people."
          }
          options={ACTIVITY_CHOICES}
          value={activity[key]}
          disabled={saving}
          onSelect={(value) => void updateActivity(key, value)}
        />
      </SettingsPage>
    );
  }

  if (page === "people") {
    return (
      <SettingsPage
        title="Custom for people"
        onBack={close}
      >
        <SettingsGroup
          title="Who has their own settings?"
          footer="These override your activity settings for that person. Add someone from their chat: profile panel → “My activity status for them”."
        >
          {people.length === 0 ? (
            <SettingsItem label="No one yet" />
          ) : (
            people.map((person) => (
              <SettingsItem
                key={person.userId}
                icon={
                  <Avatar
                    size="1"
                    radius="full"
                    fallback={initialsOf(person.fullName)}
                  />
                }
                label={person.fullName}
                hint={summarize(person)}
                onClick={() => open(`person-${person.userId}`)}
              />
            ))
          )}
        </SettingsGroup>
      </SettingsPage>
    );
  }

  // "person-7" or "person-7-onlineStatus"
  const personMatch = page?.match(/^person-(\d+)(?:-(\w+))?$/);
  const person = personMatch
    ? people.find((item) => item.userId === Number(personMatch[1]))
    : undefined;

  if (person) {
    const row = PERSON_ROWS.find((item) => item.key === personMatch?.[2]);

    if (row) {
      const choices = personChoices(person.fullName, defaultShows(activity, row.key));

      return (
        <SettingsPage title={row.label} onBack={close}>
          <ChoiceList
            title={row.question(person.fullName)}
            footer="“Use my setting” follows your choice above, so it changes when you change that."
            options={choices}
            value={toChoice(person[row.key])}
            disabled={saving}
            onSelect={(value) =>
              void updatePerson(person.userId, { [row.key]: fromChoice(value) })
            }
          />
        </SettingsPage>
      );
    }

    const customised = PERSON_ROWS.some((item) => person[item.key] !== null);

    return (
      <SettingsPage title={person.fullName} onBack={close}>
        <SettingsGroup title={`What can ${person.fullName} see?`}>
          {PERSON_ROWS.map((item) => (
            <SettingsItem
              key={item.key}
              icon={item.icon}
              label={item.label}
              value={
                <OptionValue
                  options={personChoices(
                    person.fullName,
                    defaultShows(activity, item.key),
                  )}
                  value={toChoice(person[item.key])}
                />
              }
              onClick={() => open(`person-${person.userId}-${item.key}`)}
            />
          ))}
        </SettingsGroup>

        {customised && (
          <SettingsGroup footer="They'll see whatever your activity settings allow.">
            <SettingsItem
              icon={<RotateCcw size={16} />}
              label="Use my settings for everything"
              chevron={false}
              disabled={saving}
              onClick={() =>
                void updatePerson(person.userId, {
                  onlineStatus: null,
                  lastSeen: null,
                  readReceipts: null,
                  typingIndicator: null,
                })
              }
            />
          </SettingsGroup>
        )}
      </SettingsPage>
    );
  }

  const profileKey = PRIVACY_SECTIONS.find((section) => section.key === page);

  if (profileKey) {
    return (
      <SettingsPage
        title={profileKey.label}
        onBack={close}
      >
        <ChoiceList
          title={`Who can see your ${profileKey.label.toLowerCase()}?`}
          footer={`${profileKey.hint}. Changes ask you to verify it's you.`}
          options={VISIBILITY_CHOICES}
          value={profile.privacy[profileKey.key]}
          disabled={saving}
          onSelect={(value) => void updateProfilePrivacy(profileKey.key, value)}
        />
      </SettingsPage>
    );
  }

  /* ----------------------------------------------------------
     MAIN LIST
  ---------------------------------------------------------- */

  return (
    <div className="flex flex-col gap-5">
      <SettingsGroup
        title="Activity status"
        footer="Read receipts off: messages you read stay “Delivered”. Typing indicator off: others don't see “typing…”. Changes save right away."
      >
        <SettingsItem
          icon={<Circle size={16} />}
          label="Online status"
          value={
            <OptionValue
              options={ACTIVITY_CHOICES}
              value={activity.onlineStatus}
            />
          }
          onClick={() => open("online")}
        />
        <SettingsItem
          icon={<Clock size={16} />}
          label="Last seen"
          value={
            <OptionValue options={ACTIVITY_CHOICES} value={activity.lastSeen} />
          }
          onClick={() => open("lastSeen")}
        />
        <SettingsItem
          icon={<CheckCheck size={16} />}
          label="Read receipts"
          trailing={
            <Switch
              checked={activity.readReceipts}
              disabled={saving}
              onCheckedChange={(checked) =>
                void updateActivity("readReceipts", checked)
              }
            />
          }
        />
        <SettingsItem
          icon={<PenLine size={16} />}
          label="Typing indicator"
          trailing={
            <Switch
              checked={activity.typingIndicator}
              disabled={saving}
              onCheckedChange={(checked) =>
                void updateActivity("typingIndicator", checked)
              }
            />
          }
        />
        <SettingsItem
          icon={<Users size={16} />}
          label="Custom for people"
          value={
            people.length === 0
              ? "None"
              : `${people.length} ${people.length === 1 ? "person" : "people"}`
          }
          onClick={() => open("people")}
        />
      </SettingsGroup>

      <SettingsGroup
        title="Who can see my details"
        footer="Street address and postal code are never shown to anyone. Changes ask you to verify it's you."
      >
        {PRIVACY_SECTIONS.map((section) => (
          <SettingsItem
            key={section.key}
            icon={PROFILE_ICONS[section.key]}
            label={section.label}
            value={
              <OptionValue
                options={VISIBILITY_CHOICES}
                value={profile.privacy[section.key]}
              />
            }
            onClick={() => open(section.key)}
          />
        ))}
      </SettingsGroup>
    </div>
  );
};

export default PrivacySection;
