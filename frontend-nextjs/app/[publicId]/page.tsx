"use client";

import axios from "axios";
import SettingsLink from "@/app/lib/settingsLink";
import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";

import {
  Avatar,
  Badge,
  Box,
  Button,
  Flex,
  Heading,
  IconButton,
  Skeleton,
  Text,
} from "@radix-ui/themes";
import { toast } from "sonner";

import {
  BadgeCheck,
  ContactRound,
  ExternalLink,
  Eye,
  Globe,
  GraduationCap,
  Link2,
  Lock,
  Mail,
  MapPin,
  MessageCircle,
  Pencil,
  Phone,
  ArrowLeft,
  House,
  UserX,
} from "lucide-react";

import API_ENDPOINTS, {
  GetUserByPublicIdResponse,
} from "../routes/api";
import Routes from "../routes/routes";
import {
  getErrorMessage,
  PENDING_CONVERSATION_KEY,
} from "../lib/apiError";
import {
  formatLocation,
  formatYears,
  initialsOf,
  prettyUrl,
  visibilityLabel,
} from "../lib/profile";
import useSessionEvents from "@/app/lib/useSessionEvents";
import useConfirm from "../components/shared/useConfirm";
import AuthShell from "../components/auth/AuthShell";
import { SettingsGroup, SettingsItem } from "../components/settings/ui";

/* ============================================================
   SMALL PIECES
============================================================ */

/** Href for a link saved without a scheme (e.g. "facebook.com/you"). */
const toHref = (url: string) => (/^https?:\/\//i.test(url) ? url : `https://${url}`);

/* ============================================================
   PAGE
============================================================ */

export default function PublicProfile() {
  const params = useParams<{ publicId: string }>();
  const publicId = decodeURIComponent(params.publicId ?? "");
  const router = useRouter();

  const [user, setUser] = useState<GetUserByPublicIdResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [viewerId, setViewerId] = useState<number | null>(null);
  const [messageLoading, setMessageLoading] = useState(false);
  const [messageError, setMessageError] = useState("");

  const loadViewer = useCallback(() => {
    axios
      .post(API_ENDPOINTS.GetUserByToken, {}, { withCredentials: true })
      .then((response) => {
        const id = Number(response.data?.userId);
        setViewerId(Number.isFinite(id) ? id : null);
      })
      .catch(() => setViewerId(null));
  }, []);

  useEffect(() => {
    loadViewer();
  }, [loadViewer]);

  /**
   * quiet: refresh in place (no "Loading…" flash),
   * e.g. after the viewer was signed out.
   */
  const loadProfile = useCallback(
    async (quiet = false) => {
      if (!publicId) {
        return;
      }

      try {
        if (!quiet) setLoading(true);
        setError("");

        const response = await axios.post<GetUserByPublicIdResponse | null>(
          API_ENDPOINTS.GetUserByPublicId,
          { publicId },
          { withCredentials: true },
        );

        if (!response.data) {
          setError("This profile doesn't exist.");
        }

        setUser(response.data);
      } catch (err) {
        console.error("Error fetching user:", err);
        setError("Unable to load this profile.");
      } finally {
        setLoading(false);
      }
    },
    [publicId],
  );

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  /*
   * Live: the viewer's session was signed out (another
   * tab or device). The server now treats this page as
   * anonymous, so reload it as the public view: private
   * sections, owner tools and Message/Block go away.
   */
  useSessionEvents({
    onRevoked: () => {
      setViewerId(null);
      setMessageError("");
      void loadProfile(true);
    },
  });

  const goBack = () =>
    window.history.length > 1 ? router.back() : router.push(Routes.Chat);

  const [blockBusy, setBlockBusy] = useState(false);

  const { confirm, confirmDialog } = useConfirm();

  const toggleBlock = async (block: boolean) => {
    if (!user) {
      return;
    }

    const ok = await confirm(
      block
        ? {
            title: `Block ${user.fullName}?`,
            consequences: [
              "Neither of you can message the other.",
              "They can't add you to groups or see your private details.",
              "You can unblock any time from Settings → Blocked.",
            ],
            confirmLabel: "Block",
            danger: true,
          }
        : {
            title: `Unblock ${user.fullName}?`,
            consequences: ["You can message each other again."],
            confirmLabel: "Unblock",
          },
    );

    if (!ok) {
      return;
    }

    try {
      setBlockBusy(true);
      setMessageError("");

      const response = await axios.post<{
        blockedByMe: boolean;
        blockedMe: boolean;
      }>(
        block ? API_ENDPOINTS.BlockUser : API_ENDPOINTS.UnblockUser,
        { userId: user.userId },
        { withCredentials: true },
      );

      setUser({ ...user, ...response.data });
    } catch (err) {
      setMessageError(
        getErrorMessage(err, block ? "Couldn't block." : "Couldn't unblock."),
      );
    } finally {
      setBlockBusy(false);
    }
  };

  const handleMessage = async () => {
    if (!user) {
      return;
    }

    if (viewerId === null) {
      router.push(Routes.Login);
      return;
    }

    try {
      setMessageLoading(true);
      setMessageError("");

      const response = await axios.post(
        API_ENDPOINTS.CreateConversation,
        { userId: user.userId },
        { withCredentials: true },
      );

      const conversationId = Number(response.data?.conversationId);

      if (Number.isFinite(conversationId)) {
        try {
          sessionStorage.setItem(
            PENDING_CONVERSATION_KEY,
            String(conversationId),
          );
        } catch {
          // Storage unavailable: chat just opens normally.
        }
      }

      router.push(Routes.Chat);
    } catch (err) {
      setMessageError(getErrorMessage(err, "Couldn't start a conversation."));
    } finally {
      setMessageLoading(false);
    }
  };

  /* ----------------------------------------------------------
     Loading / not found
  ---------------------------------------------------------- */

  if (loading) {
    return (
      <Box className="profile-page">
        <div className="profile-cover" />
        <Flex direction="column" gap="3" className="profile-head">
          <Skeleton className="profile-avatar-skeleton" />
          <Skeleton width="200px" height="28px" />
          <Skeleton width="120px" height="16px" />
        </Flex>
      </Box>
    );
  }

  if (error || !user) {
    // Same card and rows as the sign-in and 404 pages.
    return (
      <AuthShell
        title="User not found"
        icon={UserX}
        description={error || "This profile may no longer be available."}
      >
        <SettingsGroup title="Where to?">
          <SettingsItem
            icon={<ArrowLeft size={16} />}
            label="Go back"
            chevron={false}
            onClick={goBack}
          />
          <SettingsItem
            icon={<House size={16} />}
            label="Go to home"
            href={Routes.LandingPage}
          />
          <SettingsItem
            icon={<MessageCircle size={16} />}
            label="Open chats"
            href={Routes.Chat}
          />
        </SettingsGroup>

        <Text size="1" color="gray" as="p" mt="1" className="px-3">
          Check the username and try again.
        </Text>
      </AuthShell>
    );
  }

  /* ----------------------------------------------------------
     Profile
  ---------------------------------------------------------- */

  const location = formatLocation(user.location);
  const education = user.education ?? [];
  const socials = user.contact?.socials ?? [];
  const website = user.contact?.website;
  const contactHidden = user.hidden.contact;

  const hasContact = Boolean(user.email) || Boolean(user.phone) || Boolean(website);

  const ownerNote = (key: "contact" | "education" | "location") =>
    user.isOwner && user.privacy
      ? visibilityLabel(user.privacy[key])
      : undefined;

  const copyLink = () =>
    navigator.clipboard
      .writeText(`${window.location.origin}/${encodeURIComponent(user.publicId)}`)
      .then(() => toast.success("Profile link copied."))
      .catch(() => toast.error("Couldn't copy the link."));

  const primaryAction = user.isOwner ? (
    <Button size="3" variant="soft" asChild>
      <SettingsLink tab="profile">
        <Pencil size={15} />
        Edit profile
      </SettingsLink>
    </Button>
  ) : user.blockedByMe ? (
    <Button
      size="3"
      variant="soft"
      color="gray"
      onClick={() => toggleBlock(false)}
      loading={blockBusy}
    >
      Unblock
    </Button>
  ) : user.blockedMe ? null : (
    // Blocking lives in the chat's profile panel.
    <Button size="3" onClick={handleMessage} loading={messageLoading}>
      <MessageCircle size={16} />
      {viewerId === null ? "Log in to message" : "Message"}
    </Button>
  );

  const card = (
    icon: React.ReactNode,
    title: string,
    note: string | undefined,
    children: React.ReactNode,
  ) => (
    <section className="profile-card p-5">
      <Flex align="center" justify="between" gap="2" mb="4">
        <Flex align="center" gap="2">
          <span className="flex size-8 items-center justify-center rounded-full bg-[var(--accent-a3)] text-[var(--accent-11)]">
            {icon}
          </span>
          <Heading size="3">{title}</Heading>
        </Flex>
        {note && (
          <Badge variant="soft" color="gray" radius="full">
            <Eye size={12} />
            {note}
          </Badge>
        )}
      </Flex>
      {children}
    </section>
  );

  const privateNote = (
    <Flex align="center" gap="2" className="rounded-2xl bg-[var(--gray-a2)] px-3 py-3">
      <Lock size={14} color="var(--gray-10)" />
      <Text size="2" color="gray">
        This person keeps this private.
      </Text>
    </Flex>
  );

  const contactLine = (
    icon: React.ReactNode,
    label: string,
    value: string,
    href: string,
    external = false,
  ) => (
    <a
      href={href}
      {...(external ? { target: "_blank", rel: "noopener noreferrer nofollow" } : {})}
      className="group -mx-2 flex items-center gap-3 rounded-2xl px-2 py-2 transition-colors hover:bg-[var(--gray-a3)]"
    >
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[var(--gray-a3)] text-[var(--gray-11)]">
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-xs text-[var(--gray-10)]">{label}</span>
        <span className="block truncate text-sm text-[var(--gray-12)]">{value}</span>
      </span>
      {external && (
        <ExternalLink size={14} className="shrink-0 text-[var(--gray-9)] opacity-0 transition-opacity group-hover:opacity-100" />
      )}
    </a>
  );

  return (
    <Box className="profile-page">
      {confirmDialog}

      {/* COVER */}
      <div className="profile-cover" />

      {/* HEAD: avatar over the cover, actions on the right */}
      <Box className="profile-head">
        <Flex align="end" justify="between" gap="3" wrap="wrap">
          <Avatar
            size={{ initial: "7", sm: "8" }}
            radius="full"
            variant="solid"
            fallback={initialsOf(user.fullName)}
            className="profile-avatar"
          />

          <Flex gap="2" align="center" className="pb-1">
            <IconButton
              size="3"
              variant="soft"
              color="gray"
              radius="full"
              aria-label="Copy profile link"
              title="Copy profile link"
              onClick={() => void copyLink()}
            >
              <Link2 size={17} />
            </IconButton>
            {primaryAction}
          </Flex>
        </Flex>

        {messageError && (
          <Text size="1" color="red" as="p" mt="2" align="right">
            {messageError}
          </Text>
        )}

        <Flex align="center" gap="2" mt="4">
          <Heading size="7" className="truncate">
            {user.fullName}
          </Heading>
          {user.isEmailVerified && (
            <BadgeCheck
              size={22}
              className="shrink-0 text-[var(--accent-9)]"
              aria-label="Verified"
            />
          )}
        </Flex>

        <Text size="3" color="gray" as="p">
          @{user.publicId}
        </Text>

        {/* META LINE */}
        {(location || (website && !contactHidden)) && (
          <Flex gap="4" wrap="wrap" mt="3">
            {location && (
              <Flex align="center" gap="1">
                <MapPin size={15} color="var(--gray-10)" />
                <Text size="2" color="gray">
                  {location}
                </Text>
              </Flex>
            )}
            {website && !contactHidden && (
              <a
                href={toHref(website)}
                target="_blank"
                rel="noopener noreferrer nofollow"
                className="flex items-center gap-1 text-sm text-[var(--accent-11)] hover:underline"
              >
                <Globe size={15} />
                {prettyUrl(website)}
              </a>
            )}
          </Flex>
        )}

        {/* SOCIAL PROFILES */}
        {!contactHidden && socials.length > 0 && (
          <Flex gap="2" wrap="wrap" mt="4">
            {socials.map((social) => (
              <a
                key={`${social.platform}-${social.url}`}
                href={toHref(social.url)}
                target="_blank"
                rel="noopener noreferrer nofollow"
                title={prettyUrl(social.url)}
                className="profile-chip"
              >
                <span className="profile-chip-mark">
                  {social.platform.trim().charAt(0).toUpperCase()}
                </span>
                {social.platform}
                <ExternalLink size={12} className="text-[var(--gray-9)]" />
              </a>
            ))}
          </Flex>
        )}
      </Box>

      {/* CONTENT */}
      <div className="profile-grid">
        {card(
          <ContactRound size={16} />,
          "Contact",
          ownerNote("contact"),
          contactHidden ? (
            privateNote
          ) : !hasContact ? (
            <Text size="2" color="gray">
              No contact details added.
            </Text>
          ) : (
            <Flex direction="column" gap="1">
              {user.email &&
                contactLine(<Mail size={16} />, "Email", user.email, `mailto:${user.email}`)}
              {user.phone &&
                contactLine(<Phone size={16} />, "Phone", user.phone, `tel:${user.phone}`)}
              {website &&
                contactLine(
                  <Globe size={16} />,
                  "Website",
                  prettyUrl(website),
                  toHref(website),
                  true,
                )}
            </Flex>
          ),
        )}

        {card(
          <GraduationCap size={16} />,
          "Education",
          ownerNote("education"),
          user.hidden.education ? (
            privateNote
          ) : education.length === 0 ? (
            <Text size="2" color="gray">
              No education added.
            </Text>
          ) : (
            <ol className="profile-timeline">
              {education.map((item, index) => {
                const years = formatYears(item.startYear, item.endYear, item.current);
                const subtitle = [item.degree, item.fieldOfStudy]
                  .filter(Boolean)
                  .join(", ");

                return (
                  <li key={`${item.institution}-${index}`}>
                    <Text size="2" weight="bold" as="div">
                      {item.institution}
                    </Text>
                    {subtitle && (
                      <Text size="2" color="gray" as="div">
                        {subtitle}
                      </Text>
                    )}
                    {years && (
                      <Badge variant="soft" radius="full" mt="1">
                        {years}
                      </Badge>
                    )}
                    {item.description && (
                      <Text
                        size="2"
                        as="p"
                        mt="2"
                        className="whitespace-pre-wrap text-[var(--gray-11)]"
                      >
                        {item.description}
                      </Text>
                    )}
                  </li>
                );
              })}
            </ol>
          ),
        )}
      </div>
    </Box>
  );
}
