"use client";

import React, { useCallback, useEffect, useState } from "react";

import axios from "axios";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { Avatar, Flex } from "@radix-ui/themes";

import { ShieldCheck, UserRound } from "lucide-react";

import API_ENDPOINTS, { BlockedUser } from "@/app/routes/api";
import { getErrorMessage } from "@/app/lib/apiError";
import { initialsOf } from "@/app/lib/profile";

import {
  Muted,
  SettingsGroup,
  SettingsItem,
  SettingsPage,
  useSubPage,
} from "./ui";

const BlockedSection: React.FC = () => {
  const router = useRouter();
  const { page, open, close } = useSubPage();

  const [blocked, setBlocked] = useState<BlockedUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      setLoading(true);

      const response = await axios.post<BlockedUser[]>(
        API_ENDPOINTS.BlockedUsers,
        {},
        { withCredentials: true },
      );

      setBlocked(Array.isArray(response.data) ? response.data : []);
    } catch (error) {
      toast.error(getErrorMessage(error, "Couldn't load blocked people."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const unblock = async (user: BlockedUser) => {
    try {
      setBusyId(user.userId);

      await axios.post(
        API_ENDPOINTS.UnblockUser,
        { userId: user.userId },
        { withCredentials: true },
      );

      setBlocked((previous) =>
        previous.filter((item) => item.userId !== user.userId),
      );

      toast.success(`${user.fullName} was unblocked.`);
      close();
    } catch (error) {
      toast.error(getErrorMessage(error, "Couldn't unblock."));
    } finally {
      setBusyId(null);
    }
  };

  const opened = blocked.find((user) => `blocked-${user.userId}` === page);

  if (opened) {
    return (
      <SettingsPage title={opened.fullName} onBack={close}>
        <SettingsGroup title="Details">
          <SettingsItem label="Username" value={`@${opened.publicId}`} />
          <SettingsItem
            label="Blocked since"
            value={new Date(opened.blockedAt).toLocaleDateString()}
          />
          <SettingsItem
            icon={<UserRound size={16} />}
            label="View profile"
            onClick={() =>
              router.push(`/${encodeURIComponent(opened.publicId)}`)
            }
          />
        </SettingsGroup>

        <SettingsGroup
          title={`Unblock ${opened.fullName}?`}
          footer="You'll be able to message each other again."
        >
          <SettingsItem
            icon={<ShieldCheck size={16} />}
            label="Unblock"
            chevron={false}
            loading={busyId === opened.userId}
            onClick={() => void unblock(opened)}
          />
        </SettingsGroup>
      </SettingsPage>
    );
  }

  return (
    <Flex direction="column" gap="5">
      {loading ? (
        <Muted>Loading…</Muted>
      ) : (
        <SettingsGroup
          title="Blocked people"
          footer="Blocked people can't message you, add you to groups or see your private details. Block someone from their chat or profile."
        >
          {blocked.length === 0 ? (
            <SettingsItem label="You haven't blocked anyone" />
          ) : (
            blocked.map((user) => (
              <SettingsItem
                key={user.userId}
                icon={
                  <Avatar
                    size="1"
                    radius="full"
                    fallback={initialsOf(user.fullName)}
                  />
                }
                label={user.fullName}
                hint={`@${user.publicId}`}
                onClick={() => open(`blocked-${user.userId}`)}
              />
            ))
          )}
        </SettingsGroup>
      )}
    </Flex>
  );
};

export default BlockedSection;
