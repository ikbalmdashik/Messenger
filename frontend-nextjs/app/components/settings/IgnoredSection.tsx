"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";

import axios from "axios";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { Avatar, Text } from "@radix-ui/themes";

import { Eye, UserRound } from "lucide-react";

import API_ENDPOINTS, {
  IgnoredMessage,
  IgnoredUser,
  IgnoreStatus,
} from "@/app/routes/api";
import { getErrorMessage } from "@/app/lib/apiError";
import { initialsOf } from "@/app/lib/profile";

import {
  Muted,
  SettingsGroup,
  SettingsItem,
  SettingsPage,
  useSubPage,
} from "./ui";

const formatTime = (value: string) =>
  new Date(value).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });

/**
 * People I ignore, and the messages they sent that
 * were held back from me. Only I can see these; the
 * sender's messages stay "Sent".
 */
const IgnoredSection: React.FC = () => {
  const [ignored, setIgnored] = useState<IgnoredUser[]>([]);
  const [messages, setMessages] = useState<IgnoredMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const router = useRouter();
  const { page, open, close } = useSubPage();

  const load = useCallback(async () => {
    try {
      setLoading(true);

      const [users, held] = await Promise.all([
        axios.post<IgnoredUser[]>(
          API_ENDPOINTS.IgnoredUsers,
          {},
          { withCredentials: true },
        ),
        axios.post<IgnoredMessage[]>(
          API_ENDPOINTS.IgnoredMessages,
          {},
          { withCredentials: true },
        ),
      ]);

      setIgnored(Array.isArray(users.data) ? users.data : []);
      setMessages(Array.isArray(held.data) ? held.data : []);
    } catch (error) {
      toast.error(getErrorMessage(error, "Couldn't load ignored messages."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  /** Newest first per sender (the API already sorts). */
  const messagesBySender = useMemo(() => {
    const map = new Map<number, IgnoredMessage[]>();

    for (const message of messages) {
      const list = map.get(message.senderId) ?? [];
      list.push(message);
      map.set(message.senderId, list);
    }

    return map;
  }, [messages]);

  const unignore = async (user: IgnoredUser) => {
    try {
      setBusyId(user.userId);

      const response = await axios.post<IgnoreStatus>(
        API_ENDPOINTS.UnignoreUser,
        { userId: user.userId },
        { withCredentials: true },
      );

      setIgnored((previous) =>
        previous.filter((item) => item.userId !== user.userId),
      );
      setMessages((previous) =>
        previous.filter((item) => item.senderId !== user.userId),
      );

      const released = response.data?.released ?? 0;

      close();

      toast.success(
        released > 0
          ? `Stopped ignoring ${user.fullName}. ${released} message(s) moved to your chat.`
          : `Stopped ignoring ${user.fullName}.`,
      );
    } catch (error) {
      toast.error(getErrorMessage(error, "Couldn't stop ignoring."));
    } finally {
      setBusyId(null);
    }
  };

  const opened = ignored.find((user) => `ignored-${user.userId}` === page);

  if (opened) {
    const held = messagesBySender.get(opened.userId) ?? [];

    return (
      <SettingsPage
        title={opened.fullName}
        description={`Ignored since ${formatTime(opened.ignoredAt)}. They still see their messages as “Sent”.`}
        onBack={close}
      >
        <SettingsGroup title={`Messages (${held.length})`}>
          {held.length === 0 ? (
            <SettingsItem label="No messages from them" />
          ) : (
            held.map((message) => (
              <div key={message.messageId} className="px-4 py-3">
                <Text
                  size="2"
                  as="p"
                  className="whitespace-pre-wrap break-words"
                  color={message.isDeleted ? "gray" : undefined}
                >
                  {message.isDeleted ? "Message deleted" : message.message}
                </Text>
                <Text size="1" color="gray">
                  {formatTime(message.createdAt)}
                  {message.editedAt && !message.isDeleted ? " · edited" : ""}
                </Text>
              </div>
            ))
          )}
        </SettingsGroup>

        <SettingsGroup>
          <SettingsItem
            icon={<UserRound size={16} />}
            label="View profile"
            onClick={() =>
              router.push(`/${encodeURIComponent(opened.publicId)}`)
            }
          />
        </SettingsGroup>

        <SettingsGroup
          title={`Stop ignoring ${opened.fullName}?`}
          footer="Their messages move into your chat as unread, and new ones are delivered as usual."
        >
          <SettingsItem
            icon={<Eye size={16} />}
            label="Stop ignoring"
            chevron={false}
            loading={busyId === opened.userId}
            onClick={() => void unignore(opened)}
          />
        </SettingsGroup>
      </SettingsPage>
    );
  }

  if (loading) {
    return <Muted>Loading…</Muted>;
  }

  return (
    <SettingsGroup
      title="Ignored people"
      footer="People you ignore can still message you, but it's held back: no notification, no unread count, and it stays “Sent” for them. Ignore someone from their chat's profile panel."
    >
      {ignored.length === 0 ? (
        <SettingsItem label="You aren't ignoring anyone" />
      ) : (
        ignored.map((user) => {
          const count = messagesBySender.get(user.userId)?.length ?? 0;

          return (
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
              value={
                count === 0
                  ? "No messages"
                  : `${count} message${count === 1 ? "" : "s"}`
              }
              onClick={() => open(`ignored-${user.userId}`)}
            />
          );
        })
      )}
    </SettingsGroup>
  );
};

export default IgnoredSection;
