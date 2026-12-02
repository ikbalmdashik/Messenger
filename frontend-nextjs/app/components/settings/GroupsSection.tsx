"use client";

import React, { useCallback, useEffect, useState } from "react";

import axios from "axios";
import { toast } from "sonner";

import { Badge, Flex } from "@radix-ui/themes";

import {
  MessageSquare,
  Pencil,
  RotateCcw,
  UserPlus,
  Users,
} from "lucide-react";

import API_ENDPOINTS, {
  GroupInviteLevel,
  GroupPermissions,
  MyGroupSummary,
  MyProfile,
  PermissionLevel,
  UserGroupSettings,
} from "@/app/routes/api";
import { getErrorMessage } from "@/app/lib/apiError";

import {
  choiceLabel,
  INVITE_CHOICES,
  LEVEL_CHOICES,
} from "./options";
import {
  ChoiceList,
  OptionValue,
  SettingsGroup,
  SettingsItem,
  SettingsPage,
  useSubPage,
} from "./ui";
import { changed, ChangeItem, ConfirmOptions } from "../shared/useConfirm";

const levelLabel = (level: PermissionLevel) =>
  choiceLabel(LEVEL_CHOICES, level);

const permissionChanges = (
  from: GroupPermissions,
  to: GroupPermissions,
): ChangeItem[] =>
  PERMISSION_ROWS.flatMap((row) =>
    changed(row.label, levelLabel(from[row.key]), levelLabel(to[row.key])),
  );

const PERMISSION_ROWS: {
  key: keyof GroupPermissions;
  label: string;
  /** "Who can … ?" */
  verb: string;
  icon: React.ReactNode;
}[] = [
  {
    key: "sendMessages",
    label: "Send messages",
    verb: "send messages",
    icon: <MessageSquare size={16} />,
  },
  {
    key: "addMembers",
    label: "Add members",
    verb: "add members",
    icon: <UserPlus size={16} />,
  },
  {
    key: "editInfo",
    label: "Edit group info",
    verb: "edit the name & description",
    icon: <Pencil size={16} />,
  },
];

const inviteLabel = (value: GroupInviteLevel) =>
  choiceLabel(INVITE_CHOICES, value);

interface GroupsSectionProps {
  profile: MyProfile;
  onProfileChange: (profile: MyProfile) => void;
  protect: (options: ConfirmOptions) => Promise<string | null>;
}

const GroupsSection: React.FC<GroupsSectionProps> = ({
  profile,
  onProfileChange,
  protect,
}) => {
  const { page, open, close } = useSubPage();
  const [saving, setSaving] = useState(false);

  const settings = profile.groupSettings;

  /* ----------------------------------------------------------
     My groups
  ---------------------------------------------------------- */

  const [groups, setGroups] = useState<MyGroupSummary[]>([]);
  const [loadingGroups, setLoadingGroups] = useState(true);

  const loadGroups = useCallback(async () => {
    try {
      const response = await axios.post<MyGroupSummary[]>(
        API_ENDPOINTS.MyGroups,
        {},
        { withCredentials: true },
      );

      setGroups(Array.isArray(response.data) ? response.data : []);
    } catch (error) {
      toast.error(getErrorMessage(error, "Couldn't load your groups."));
    } finally {
      setLoadingGroups(false);
    }
  }, []);

  useEffect(() => {
    void loadGroups();
  }, [loadGroups]);

  /** Confirm + verify, run, then go back a page. */
  const run = async (
    options: ConfirmOptions,
    request: (verificationToken: string) => Promise<void>,
    failure: string,
  ) => {
    const verificationToken = await protect({
      confirmLabel: "Continue",
      ...options,
    });

    if (!verificationToken) {
      return;
    }

    try {
      setSaving(true);
      await request(verificationToken);
      toast.success("Saved.");
      close();
    } catch (error) {
      toast.error(getErrorMessage(error, failure));
    } finally {
      setSaving(false);
    }
  };

  /* ----------------------------------------------------------
     Defaults (one setting at a time)
  ---------------------------------------------------------- */

  const saveDefaults = (next: UserGroupSettings) =>
    run(
      {
        title: "Save group settings?",
        description: "Defaults apply to groups you create from now on.",
        changes: [
          ...changed(
            "Who can add me to groups",
            inviteLabel(settings.whoCanAddMe),
            inviteLabel(next.whoCanAddMe),
          ),
          ...permissionChanges(settings.defaults, next.defaults).map(
            (change) => ({ ...change, label: `New groups · ${change.label}` }),
          ),
        ],
      },
      async (verificationToken) => {
        const response = await axios.post<UserGroupSettings>(
          API_ENDPOINTS.UpdateGroupSettings,
          {
            verificationToken,
            defaults: next.defaults,
            whoCanAddMe: next.whoCanAddMe,
          },
          { withCredentials: true },
        );

        onProfileChange({ ...profile, groupSettings: response.data });
        void loadGroups();
      },
      "Couldn't save group settings.",
    );

  /* ----------------------------------------------------------
     One group's permissions
  ---------------------------------------------------------- */

  const saveGroup = (group: MyGroupSummary, permissions: GroupPermissions) =>
    run(
      {
        title: `Change permissions in "${group.name}"?`,
        description: "Every member will see the new settings.",
        changes: permissionChanges(group.permissions, permissions),
      },
      async (verificationToken) => {
        await axios.post(
          API_ENDPOINTS.UpdateGroupPermissions,
          { conversationId: group.conversationId, permissions, verificationToken },
          { withCredentials: true },
        );

        await loadGroups();
      },
      "Couldn't update the group.",
    );

  const applyDefaults = (group: MyGroupSummary) =>
    run(
      {
        title: `Use your defaults in "${group.name}"?`,
        description: "Every member will see the new settings.",
        changes: permissionChanges(group.permissions, settings.defaults),
      },
      async (verificationToken) => {
        await axios.post(
          API_ENDPOINTS.ApplyGroupDefaults,
          { conversationId: group.conversationId, verificationToken },
          { withCredentials: true },
        );

        await loadGroups();
      },
      "Couldn't update the group.",
    );

  /* ----------------------------------------------------------
     SUB-PAGES
  ---------------------------------------------------------- */

  if (page === "whoCanAddMe") {
    return (
      <SettingsPage
        title="Group invites"
        onBack={close}
      >
        <ChoiceList
          title="Who can add you to groups?"
          footer="Blocked people can never add you. Changes ask you to verify it's you."
          options={INVITE_CHOICES}
          value={settings.whoCanAddMe}
          disabled={saving}
          onSelect={(value) =>
            void saveDefaults({ ...settings, whoCanAddMe: value })
          }
        />
      </SettingsPage>
    );
  }

  const defaultRow = PERMISSION_ROWS.find(
    (row) => `default-${row.key}` === page,
  );

  if (defaultRow) {
    return (
      <SettingsPage
        title={defaultRow.label}
        onBack={close}
      >
        <ChoiceList
          title={`In groups you create, who can ${defaultRow.verb}?`}
          footer="Applies to groups you create from now on. Changes ask you to verify it's you."
          options={LEVEL_CHOICES}
          value={settings.defaults[defaultRow.key]}
          disabled={saving}
          onSelect={(value) =>
            void saveDefaults({
              ...settings,
              defaults: { ...settings.defaults, [defaultRow.key]: value },
            })
          }
        />
      </SettingsPage>
    );
  }

  // "group-12" or "group-12-sendMessages"
  const match = page?.match(/^group-(\d+)(?:-(\w+))?$/);
  const group = match
    ? groups.find((item) => item.conversationId === Number(match[1]))
    : undefined;

  if (group) {
    const isAdmin = group.myRole === "ADMIN";
    const row = PERMISSION_ROWS.find((item) => item.key === match?.[2]);

    if (row && isAdmin) {
      return (
        <SettingsPage
          title={row.label}
          onBack={close}
        >
          <ChoiceList
            title={`In "${group.name}", who can ${row.verb}?`}
            footer="Every member sees the change. Asks you to verify it's you."
            options={LEVEL_CHOICES}
            value={group.permissions[row.key]}
            disabled={saving}
            onSelect={(value) =>
              void saveGroup(group, { ...group.permissions, [row.key]: value })
            }
          />
        </SettingsPage>
      );
    }

    return (
      <SettingsPage
        title={group.name}
        onBack={close}
      >
        <SettingsGroup
          title={`${group.memberCount} members${isAdmin ? " · You're an admin" : ""} — who can…`}
          footer={
            isAdmin
              ? "Changes ask you to verify it's you. Every member sees them."
              : "Only admins can change this group's settings."
          }
        >
          {PERMISSION_ROWS.map((item) => (
            <SettingsItem
              key={item.key}
              icon={item.icon}
              label={item.label}
              value={
                <OptionValue
                  options={LEVEL_CHOICES}
                  value={group.permissions[item.key]}
                />
              }
              onClick={
                isAdmin
                  ? () => open(`group-${group.conversationId}-${item.key}`)
                  : undefined
              }
            />
          ))}
        </SettingsGroup>

        {isAdmin && (
          <SettingsGroup footer="Applies your default permissions to this group.">
            <SettingsItem
              icon={<RotateCcw size={16} />}
              label="Use my defaults"
              value={group.usesDefaults ? "In use" : undefined}
              chevron={false}
              disabled={group.usesDefaults || saving}
              onClick={() => void applyDefaults(group)}
            />
          </SettingsGroup>
        )}
      </SettingsPage>
    );
  }

  /* ----------------------------------------------------------
     MAIN LIST
  ---------------------------------------------------------- */

  return (
    <Flex direction="column" gap="5">
      <SettingsGroup title="Invites" footer="Blocked people can never add you.">
        <SettingsItem
          icon={<UserPlus size={16} />}
          label="Who can add me to groups"
          value={
            <OptionValue options={INVITE_CHOICES} value={settings.whoCanAddMe} />
          }
          onClick={() => open("whoCanAddMe")}
        />
      </SettingsGroup>

      <SettingsGroup
        title="In groups I create, who can…"
        footer="Applied to new groups you create. Changes ask you to verify it's you."
      >
        {PERMISSION_ROWS.map((row) => (
          <SettingsItem
            key={row.key}
            icon={row.icon}
            label={row.label}
            value={
              <OptionValue
                options={LEVEL_CHOICES}
                value={settings.defaults[row.key]}
              />
            }
            onClick={() => open(`default-${row.key}`)}
          />
        ))}
      </SettingsGroup>

      <SettingsGroup title="My groups">
        {loadingGroups ? (
          <SettingsItem label="Loading…" />
        ) : groups.length === 0 ? (
          <SettingsItem label="You're not in any groups yet" />
        ) : (
          groups.map((item) => (
            <SettingsItem
              key={item.conversationId}
              icon={<Users size={16} />}
              label={item.name}
              hint={`${item.memberCount} members${
                item.myRole === "ADMIN" ? " · Admin" : ""
              }`}
              value={
                <Badge variant="soft" color={item.usesDefaults ? "gray" : "blue"}>
                  {item.usesDefaults ? "Default" : "Custom"}
                </Badge>
              }
              onClick={() => open(`group-${item.conversationId}`)}
            />
          ))
        )}
      </SettingsGroup>
    </Flex>
  );
};

export default GroupsSection;
