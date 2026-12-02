"use client";

import React, { useState } from "react";

import axios from "axios";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import {
  Avatar,
  Box,
  Button,
  Flex,
  IconButton,
  Text,
} from "@radix-ui/themes";

import {
  AtSign,
  BadgeCheck,
  Copy,
  ExternalLink,
  Globe,
  GraduationCap,
  Link2,
  Mail,
  MailCheck,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Trash2,
  UserRound,
  X,
  type LucideIcon,
} from "lucide-react";

import API_ENDPOINTS, {
  MyProfile,
  UserAddress,
  UserEducation,
  UserSocialLink,
} from "@/app/routes/api";
import { getErrorMessage } from "@/app/lib/apiError";
import {
  formatLocation,
  formatYears,
  initialsOf,
  prettyUrl,
} from "@/app/lib/profile";

import {
  FieldError,
  Muted,
  PageActions,
  SettingsGroup,
  SettingsItem,
  SettingsDialog,
  SettingsInputItem,
  SettingsPage,
  SettingsTextAreaItem,
  useReviewFlow,
  useSubPage,
} from "./ui";
import { changed, ChangeItem } from "../shared/useConfirm";
import {
  cleanUsernameInput,
  UsernameStatusIcon,
  useUsernameCheck,
} from "../shared/UsernameField";
import Switch from "../shared/Switch";

/* ============================================================
   HELPERS
============================================================ */

/* ---------- Validation (same wording as the register form) ---------- */

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const WEBSITE_PATTERN = /^(https?:\/\/)?[^\s/.]+(\.[^\s/.]+)+(\/\S*)?$/i;

const validateName = (value: string) =>
  !value
    ? "Full name is required"
    : value.length < 3
      ? "At least 3 characters"
      : null;

export const validateOptionalEmail = (value: string) =>
  value && !EMAIL_PATTERN.test(value) ? "Invalid email format" : null;

export const validatePhone = (value: string) => {
  if (!value) return "Phone number required";
  const digits = value.replace(/[\s-]/g, "");
  return /^(\+?88)?01\d{9}$/.test(digits) ? null : "Must be 11 digits";
};

export const validateOptionalWebsite = (value: string) =>
  value && !WEBSITE_PATTERN.test(value) ? "Invalid website address" : null;

export const socialChanges = (
  before: UserSocialLink | null,
  after: UserSocialLink | null,
) => [
  ...changed("Platform", before?.platform, after?.platform),
  ...changed(
    "Link",
    before ? prettyUrl(before.url) : "",
    after ? prettyUrl(after.url) : "",
  ),
];

const yearsOf = (item: UserEducation | null) =>
  item ? (formatYears(item.startYear, item.endYear, item.current) ?? "") : "";

export const educationChanges = (
  before: UserEducation | null,
  after: UserEducation | null,
) => [
  ...changed("School / institution", before?.institution, after?.institution),
  ...changed("Degree", before?.degree, after?.degree),
  ...changed("Field of study", before?.fieldOfStudy, after?.fieldOfStudy),
  ...changed("Years", yearsOf(before), yearsOf(after)),
  ...changed("Description", before?.description, after?.description),
];

const MAX_EDUCATION = 10;
const MAX_SOCIALS = 8;

let keyCounter = 0;
const newKey = () => `k-${Date.now()}-${keyCounter++}`;

type PageId =
  | "name"
  | "username"
  | "email"
  | "phone"
  | "website"
  | "socials"
  | "address"
  | "education";

interface ProfileSectionProps {
  profile: MyProfile;
  onProfileChange: (profile: MyProfile) => void;
  /** Password / OTP check; the dialog itself shows what changes. */
  verify: () => Promise<string | null>;
  /** Open another settings section. */
  openTab?: (tab: "mailAccount") => void;
}

/* ============================================================
   COMPONENT
============================================================ */

const ProfileSection: React.FC<ProfileSectionProps> = ({
  profile,
  onProfileChange,
  verify,
}) => {
  const { page, open, close } = useSubPage();
  const router = useRouter();
  const flow = useReviewFlow(verify, page);

  /**
   * Next on an editor: show what changes in the same
   * dialog; its Next verifies it's you, then saves
   * only this setting.
   */
  const save = (changes: ChangeItem[], body: Record<string, unknown>) =>
    flow.review(
      {
        changes,
        failure: "Couldn't save.",
        run: async (verificationToken) => {
          const response = await axios.post<MyProfile>(
            API_ENDPOINTS.UpdateMyProfile,
            { verificationToken, ...body },
            { withCredentials: true },
          );

          onProfileChange(response.data);
          toast.success("Saved.");
          close();
        },
      },
      close,
    );

  const contact = {
    email: profile.contact?.email ?? "",
    website: profile.contact?.website ?? "",
    socials: profile.contact?.socials ?? [],
  };

  /* ----------------------------------------------------------
     EDIT DIALOGS
  ---------------------------------------------------------- */

  const dialog = { flow, onClose: close };

  /*
   * Pages:   "name" · "socials" · "social:2" · "education:0" …
   * Dialogs over a page: "edit-<page>", "delete-<page>",
   * "add-social" (over "socials"), "add-education".
   */
  const dialogId =
    page &&
    (page.startsWith("edit-") ||
      page.startsWith("delete-") ||
      page.startsWith("add-"))
      ? page
      : null;
  const detail: string | null = !dialogId
    ? page
    : dialogId === "add-social"
      ? "socials"
      : dialogId === "add-education"
        ? "education"
        : dialogId.slice(dialogId.indexOf("-") + 1);
  const editing = dialogId?.startsWith("edit-") ? (detail as PageId) : null;
  const edit = (id: string) => open(`edit-${id}`);

  /** Index in "social:2" / "education:0", if it exists. */
  const indexIn = (id: string | null, prefix: string, length: number) => {
    if (!id?.startsWith(prefix)) return null;
    const index = Number(id.slice(prefix.length));
    return Number.isInteger(index) && index >= 0 && index < length ? index : null;
  };

  const socialIndex = indexIn(detail, "social:", contact.socials.length);
  const educationIndex = indexIn(detail, "education:", profile.education.length);
  const openedSocial = socialIndex === null ? null : contact.socials[socialIndex];
  const openedEducation =
    educationIndex === null ? null : profile.education[educationIndex];

  /** After deleting: back past the item's page to the list. */
  const backToList = () => window.history.go(-2);

  const saveSocials = (
    changes: ChangeItem[],
    socials: UserSocialLink[],
    after: () => void = close,
  ) =>
    flow.review(
      {
        changes,
        failure: "Couldn't save.",
        run: async (verificationToken) => {
          const response = await axios.post<MyProfile>(
            API_ENDPOINTS.UpdateMyProfile,
            { verificationToken, contact: { ...contact, socials } },
            { withCredentials: true },
          );

          onProfileChange(response.data);
          toast.success("Saved.");
          after();
        },
      },
      close,
    );

  const saveEducation = (
    changes: ChangeItem[],
    education: UserEducation[],
    after: () => void = close,
  ) =>
    flow.review(
      {
        changes,
        failure: "Couldn't save.",
        run: async (verificationToken) => {
          const response = await axios.post<MyProfile>(
            API_ENDPOINTS.UpdateMyProfile,
            { verificationToken, education },
            { withCredentials: true },
          );

          onProfileChange(response.data);
          toast.success("Saved.");
          after();
        },
      },
      close,
    );

  /** Add / edit / delete one social link or education entry. */
  const listDialog = (() => {
    if (dialogId === "add-social") {
      return (
        <SettingsDialog
          {...dialog}
          icon={Link2}
          title="Add social link"
          description="Shown on your profile."
        >
          <SocialEditor
            onSave={(link) =>
              saveSocials(socialChanges(null, link), [...contact.socials, link])
            }
          />
        </SettingsDialog>
      );
    }

    if (openedSocial && socialIndex !== null && dialogId?.startsWith("edit-")) {
      return (
        <SettingsDialog
          {...dialog}
          icon={Link2}
          title="Edit social link"
          description="Shown on your profile."
        >
          <SocialEditor
            initial={openedSocial}
            onSave={(link) =>
              saveSocials(
                socialChanges(openedSocial, link),
                contact.socials.map((item, index) =>
                  index === socialIndex ? link : item,
                ),
              )
            }
          />
        </SettingsDialog>
      );
    }

    if (openedSocial && socialIndex !== null && dialogId?.startsWith("delete-")) {
      return (
        <SettingsDialog
          {...dialog}
          icon={Trash2}
          tone="danger"
          title="Delete social link"
          description={`${openedSocial.platform} is removed from your profile.`}
        >
          <SettingsGroup>
            <SettingsItem
              icon={<Trash2 size={16} />}
              label="Delete link"
              danger
              chevron={false}
              onClick={() =>
              saveSocials(
                socialChanges(openedSocial, null),
                contact.socials.filter((_, index) => index !== socialIndex),
                backToList,
              )
              }
            />
          </SettingsGroup>
        </SettingsDialog>
      );
    }

    if (dialogId === "add-education") {
      return (
        <SettingsDialog
          {...dialog}
          icon={GraduationCap}
          title="Add education"
          description="Shown on your profile."
        >
          <EducationEntryEditor
            onSave={(entry) =>
              saveEducation(educationChanges(null, entry), [
                ...profile.education,
                entry,
              ])
            }
          />
        </SettingsDialog>
      );
    }

    if (openedEducation && educationIndex !== null && dialogId?.startsWith("edit-")) {
      return (
        <SettingsDialog
          {...dialog}
          icon={GraduationCap}
          title="Edit education"
          description="Shown on your profile."
        >
          <EducationEntryEditor
            initial={openedEducation}
            onSave={(entry) =>
              saveEducation(
                educationChanges(openedEducation, entry),
                profile.education.map((item, index) =>
                  index === educationIndex ? entry : item,
                ),
              )
            }
          />
        </SettingsDialog>
      );
    }

    if (openedEducation && educationIndex !== null && dialogId?.startsWith("delete-")) {
      return (
        <SettingsDialog
          {...dialog}
          icon={Trash2}
          tone="danger"
          title="Delete education"
          description={`${openedEducation.institution} is removed from your profile.`}
        >
          <SettingsGroup>
            <SettingsItem
              icon={<Trash2 size={16} />}
              label="Delete education"
              danger
              chevron={false}
              onClick={() =>
              saveEducation(
                educationChanges(openedEducation, null),
                profile.education.filter((_, index) => index !== educationIndex),
                backToList,
              )
              }
            />
          </SettingsGroup>
        </SettingsDialog>
      );
    }

    return null;
  })();

  const editor = listDialog ?? (() => {
    switch (editing) {
      case "name":
        return (
          <SettingsDialog
            {...dialog}
            icon={UserRound}
            title="Change name"
            description="Shown on your profile and in chats."
          >
            <TextEditor
              label="Full name"
              icon={UserRound}
              initial={profile.fullName}
              maxLength={100}
              placeholder="Ashik Ikbal"
              validate={validateName}
              onSave={(value) =>
                save(changed("Full name", profile.fullName, value), {
                  fullName: value,
                })
              }
            />
          </SettingsDialog>
        );

      case "username":
        return (
          <SettingsDialog
            {...dialog}
            icon={AtSign}
            title="Change username"
            description="People find you and open your profile with it at /username."
          >
            <UsernameEditor
              current={profile.publicId}
              onSave={(username) =>
                flow.review({
                  changes: changed(
                    "Username",
                    `@${profile.publicId}`,
                    `@${username}`,
                  ),
                  failure: "Couldn't change your username.",
                  run: async (verificationToken) => {
                    const { data } = await axios.post<{ publicId: string }>(
                      API_ENDPOINTS.UpdateUsername,
                      { username, verificationToken },
                      { withCredentials: true },
                    );

                    onProfileChange({ ...profile, publicId: data.publicId });
                    toast.success(`Your username is now @${data.publicId}.`);
                    close();
                  },
                })
              }
            />

          </SettingsDialog>
        );

      case "email":
        return (
          <SettingsDialog
            {...dialog}
            icon={Mail}
            title="Change public email"
            description="Shown on your profile so people can reach you. It's separate from your sign-in email. Leave it empty to remove it."
          >
            <TextEditor
              label="Public email"
              icon={Mail}
              type="email"
              initial={contact.email}
              maxLength={254}
              placeholder="you@example.com"
              validate={validateOptionalEmail}
              onSave={(value) =>
                save(
                  changed("Public email", contact.email, value.toLowerCase()),
                  { contact: { ...contact, email: value.toLowerCase() } },
                )
              }
            />

            {profile.email && contact.email !== profile.email && (
              <SettingsGroup footer="Shows your sign-in email publicly. You can change it any time.">
                <SettingsItem
                  icon={<MailCheck size={16} />}
                  label="Use my sign-in email"
                  hint={profile.email}
                  chevron={false}
                  onClick={() =>
                    save(changed("Public email", contact.email, profile.email), {
                      contact: { ...contact, email: profile.email },
                    })
                  }
                />
              </SettingsGroup>
            )}
          </SettingsDialog>
        );

      case "phone":
        return (
          <SettingsDialog
            {...dialog}
            icon={Phone}
            title="Change phone"
            description="Who can see it: Privacy → Contact details."
          >
            <TextEditor
              label="Phone number"
              icon={Phone}
              type="tel"
              initial={profile.phone}
              maxLength={25}
              placeholder="01xxxxxxxxx"
              validate={validatePhone}
              onSave={(value) =>
                save(changed("Phone", profile.phone, value), { phone: value })
              }
            />
          </SettingsDialog>
        );

      case "website":
        return (
          <SettingsDialog
            {...dialog}
            icon={Globe}
            title="Change website"
            description="Shown on your profile. Leave it empty to remove it."
          >
            <TextEditor
              label="Website"
              icon={Globe}
              initial={contact.website}
              maxLength={300}
              placeholder="example.com"
              validate={validateOptionalWebsite}
              onSave={(value) =>
                save(
                  changed(
                    "Website",
                    contact.website ? prettyUrl(contact.website) : "",
                    value ? prettyUrl(value) : "",
                  ),
                  { contact: { ...contact, website: value } },
                )
              }
            />
          </SettingsDialog>
        );

      case "address":
        return (
          <SettingsDialog
            {...dialog}
            icon={MapPin}
            title="Change address"
            description="Street and postal code are always private."
          >
            <AddressEditor
              initial={profile.address}
              onSave={(address) => {
                const before = profile.address ?? {};

                save(
                  [
                    ...changed("Street address", before.line1, address.line1),
                    ...changed("Apartment, suite", before.line2, address.line2),
                    ...changed("City", before.city, address.city),
                    ...changed("State / region", before.state, address.state),
                    ...changed("Postal code", before.postalCode, address.postalCode),
                    ...changed("Country", before.country, address.country),
                  ],
                  { address },
                );
              }}
            />
          </SettingsDialog>
        );

      default:
        return null;
    }
  })();

  /* ----------------------------------------------------------
     ITEM PAGES: the current value, then "Change …"
  ---------------------------------------------------------- */

  const notAdded = <Text color="gray">Not added</Text>;

  const changeRow = (id: PageId, what: string, empty = false) => (
    <SettingsGroup>
      <SettingsItem
        icon={<Pencil size={16} />}
        label={empty ? `Add ${what}` : `Change ${what}`}
        chevron={false}
        onClick={() => edit(id)}
      />
    </SettingsGroup>
  );

  const itemPage = (() => {
    if (openedSocial && socialIndex !== null) {
      return (
        <SettingsPage title={openedSocial.platform} onBack={close}>
          <SettingsGroup>
            <SettingsItem
              icon={<AtSign size={16} />}
              label="Platform"
              value={openedSocial.platform}
            />
            <SettingsItem
              icon={<Link2 size={16} />}
              label="Link"
              value={prettyUrl(openedSocial.url)}
            />
          </SettingsGroup>

          <SettingsGroup>
            <SettingsItem
              icon={<ExternalLink size={16} />}
              label="Open link"
              chevron={false}
              onClick={() =>
                window.open(toHref(openedSocial.url), "_blank", "noopener,noreferrer")
              }
            />
            <SettingsItem
              icon={<Pencil size={16} />}
              label="Edit link"
              chevron={false}
              onClick={() => edit(`social:${socialIndex}`)}
            />
            <SettingsItem
              icon={<Trash2 size={16} />}
              label="Delete link"
              danger
              chevron={false}
              onClick={() => open(`delete-social:${socialIndex}`)}
            />
          </SettingsGroup>
        </SettingsPage>
      );
    }

    if (openedEducation && educationIndex !== null) {
      return (
        <SettingsPage title={openedEducation.institution} onBack={close}>
          <SettingsGroup>
            <SettingsItem
              icon={<GraduationCap size={16} />}
              label="School / institution"
              value={openedEducation.institution}
            />
            <SettingsItem label="Degree" value={openedEducation.degree || notAdded} />
            <SettingsItem
              label="Field of study"
              value={openedEducation.fieldOfStudy || notAdded}
            />
            <SettingsItem label="Years" value={yearsOf(openedEducation) || notAdded} />
            {openedEducation.description && (
              <SettingsItem label="Description" hint={openedEducation.description} />
            )}
          </SettingsGroup>

          <SettingsGroup>
            <SettingsItem
              icon={<Pencil size={16} />}
              label="Edit education"
              chevron={false}
              onClick={() => edit(`education:${educationIndex}`)}
            />
            <SettingsItem
              icon={<Trash2 size={16} />}
              label="Delete education"
              danger
              chevron={false}
              onClick={() => open(`delete-education:${educationIndex}`)}
            />
          </SettingsGroup>
        </SettingsPage>
      );
    }

    switch (detail as PageId | null) {
      case "name":
        return (
          <SettingsPage title="Name" onBack={close}>
            <SettingsGroup footer="Shown on your profile and in chats.">
              <SettingsItem
                icon={<UserRound size={16} />}
                label="Full name"
                value={profile.fullName}
              />
            </SettingsGroup>
            {changeRow("name", "name")}
          </SettingsPage>
        );

      case "username":
        return (
          <SettingsPage title="Username" onBack={close}>
            <SettingsGroup footer="People find you and open your profile with it at /username.">
              <SettingsItem
                icon={<AtSign size={16} />}
                label="Username"
                value={`@${profile.publicId}`}
              />
              <SettingsItem
                icon={<Link2 size={16} />}
                label="Profile link"
                value={`/${profile.publicId}`}
              />
            </SettingsGroup>
            <SettingsGroup>
              <SettingsItem
                icon={<Copy size={16} />}
                label="Copy username"
                chevron={false}
                onClick={() =>
                  navigator.clipboard
                    .writeText(profile.publicId)
                    .then(() => toast.success("Copied."))
                    .catch(() => toast.error("Couldn't copy."))
                }
              />
              <SettingsItem
                icon={<ExternalLink size={16} />}
                label="Open public profile"
                onClick={() =>
                  router.push(`/${encodeURIComponent(profile.publicId)}`)
                }
              />
            </SettingsGroup>
            {changeRow("username", "username")}
          </SettingsPage>
        );

      case "email":
        return (
          <SettingsPage title="Public email" onBack={close}>
            <SettingsGroup footer="Shown on your profile so people can reach you. Who can see it: Privacy → Contact details.">
              <SettingsItem
                icon={<Mail size={16} />}
                label="Public email"
                value={contact.email || notAdded}
              />
            </SettingsGroup>
            {changeRow("email", "public email", !contact.email)}
          </SettingsPage>
        );

      case "phone":
        return (
          <SettingsPage title="Phone" onBack={close}>
            <SettingsGroup footer="Who can see it: Privacy → Contact details.">
              <SettingsItem
                icon={<Phone size={16} />}
                label="Phone number"
                value={profile.phone || notAdded}
              />
            </SettingsGroup>
            {changeRow("phone", "phone", !profile.phone)}
          </SettingsPage>
        );

      case "website":
        return (
          <SettingsPage title="Website" onBack={close}>
            <SettingsGroup footer="Shown on your profile.">
              <SettingsItem
                icon={<Globe size={16} />}
                label="Website"
                value={contact.website ? prettyUrl(contact.website) : notAdded}
              />
            </SettingsGroup>
            {changeRow("website", "website", !contact.website)}
          </SettingsPage>
        );

      case "socials":
        return (
          <SettingsPage title="Social links" onBack={close}>
            <SettingsGroup footer="Shown on your profile.">
              {contact.socials.length === 0 ? (
                <SettingsItem
                  icon={<Link2 size={16} />}
                  label="Social links"
                  value={notAdded}
                />
              ) : (
                contact.socials.map((social, index) => (
                  <SettingsItem
                    key={`${social.platform}-${index}`}
                    icon={<Link2 size={16} />}
                    label={social.platform}
                    value={prettyUrl(social.url)}
                    onClick={() => open(`social:${index}`)}
                  />
                ))
              )}
            </SettingsGroup>

            <SettingsGroup
              footer={
                contact.socials.length >= MAX_SOCIALS
                  ? `You can add up to ${MAX_SOCIALS} links.`
                  : undefined
              }
            >
              <SettingsItem
                icon={<Plus size={16} />}
                label="Add social link"
                chevron={false}
                disabled={contact.socials.length >= MAX_SOCIALS}
                onClick={() => open("add-social")}
              />
            </SettingsGroup>
          </SettingsPage>
        );

      case "address": {
        const address = profile.address ?? {};
        const filled = ADDRESS_FIELDS.filter((field) => address[field.key]);

        return (
          <SettingsPage title="Address" onBack={close}>
            <SettingsGroup footer="Street and postal code are always private.">
              {filled.length === 0 ? (
                <SettingsItem
                  icon={<MapPin size={16} />}
                  label="Address"
                  value={notAdded}
                />
              ) : (
                filled.map((field) => (
                  <SettingsItem
                    key={field.key}
                    label={field.label}
                    value={address[field.key]}
                  />
                ))
              )}
            </SettingsGroup>
            {changeRow("address", "address", filled.length === 0)}
          </SettingsPage>
        );
      }

      case "education":
        return (
          <SettingsPage title="Education" onBack={close}>
            <SettingsGroup footer="Shown on your profile.">
              {profile.education.length === 0 ? (
                <SettingsItem
                  icon={<GraduationCap size={16} />}
                  label="Education"
                  value={notAdded}
                />
              ) : (
                profile.education.map((item, index) => (
                  <SettingsItem
                    key={`${item.institution}-${index}`}
                    icon={<GraduationCap size={16} />}
                    label={item.institution}
                    value={
                      [item.degree, yearsOf(item)].filter(Boolean).join(" · ") ||
                      undefined
                    }
                    onClick={() => open(`education:${index}`)}
                  />
                ))
              )}
            </SettingsGroup>

            <SettingsGroup
              footer={
                profile.education.length >= MAX_EDUCATION
                  ? `You can add up to ${MAX_EDUCATION} entries.`
                  : undefined
              }
            >
              <SettingsItem
                icon={<Plus size={16} />}
                label="Add education"
                chevron={false}
                disabled={profile.education.length >= MAX_EDUCATION}
                onClick={() => open("add-education")}
              />
            </SettingsGroup>
          </SettingsPage>
        );

      default:
        return null;
    }
  })();

  if (itemPage) {
    return (
      <>
        {itemPage}
        {editor}
      </>
    );
  }

  /* ----------------------------------------------------------
     MAIN LIST
  ---------------------------------------------------------- */

  const location = formatLocation(profile.address);
  const socials = contact.socials;
  const count = (n: number, one: string, many: string) =>
    n === 0 ? "Not added" : `${n} ${n === 1 ? one : many}`;

  return (
    <Flex direction="column" gap="5">
      {/* HEADER */}

      <Flex
        align="center"
        gap="3"
        className="rounded-xl border border-[var(--gray-a4)] bg-[var(--color-panel-solid)] p-4"
      >
        <Avatar
          size="5"
          radius="full"
          color="sky"
          variant="soft"
          fallback={initialsOf(profile.fullName)}
        />

        <Box className="min-w-0 flex-1">
          <Flex align="center" gap="1">
            <Text size="4" weight="bold" className="truncate">
              {profile.fullName}
            </Text>
            {profile.isEmailVerified && (
              <BadgeCheck size={16} className="shrink-0 text-emerald-500" />
            )}
          </Flex>
          <Text size="2" color="gray" as="div">
            @{profile.publicId}
          </Text>
        </Box>

        <Button variant="soft" color="gray" asChild>
          <Link href={`/${encodeURIComponent(profile.publicId)}`}>
            <ExternalLink size={15} />
            <span className="hidden sm:inline">Public profile</span>
          </Link>
        </Button>
      </Flex>

      <SettingsGroup title="Personal info">
        <SettingsItem
          icon={<UserRound size={16} />}
          label="Name"
          value={profile.fullName}
          onClick={() => open("name")}
        />
        <SettingsItem
          icon={<AtSign size={16} />}
          label="Username"
          value={`@${profile.publicId}`}
          onClick={() => open("username")}
        />
      </SettingsGroup>

      <SettingsGroup
        title="Contact"
        footer="Who can see these: Privacy → Contact details."
      >
        <SettingsItem
          icon={<Mail size={16} />}
          label="Public email"
          value={contact.email || "Not added"}
          onClick={() => open("email")}
        />
        <SettingsItem
          icon={<Phone size={16} />}
          label="Phone"
          value={profile.phone || "Not added"}
          onClick={() => open("phone")}
        />
        <SettingsItem
          icon={<Globe size={16} />}
          label="Website"
          value={contact.website ? prettyUrl(contact.website) : "Not added"}
          onClick={() => open("website")}
        />
        <SettingsItem
          icon={<Link2 size={16} />}
          label="Social links"
          value={count(socials.length, "link", "links")}
          onClick={() => open("socials")}
        />
      </SettingsGroup>

      <SettingsGroup title="About">
        <SettingsItem
          icon={<MapPin size={16} />}
          label="Address"
          value={location || "Not added"}
          onClick={() => open("address")}
        />
        <SettingsItem
          icon={<GraduationCap size={16} />}
          label="Education"
          value={count(profile.education.length, "entry", "entries")}
          onClick={() => open("education")}
        />
      </SettingsGroup>

      <Text size="1" color="gray" align="center">
        Changes ask you to verify it&apos;s you.
      </Text>

    </Flex>
  );
};

/* ============================================================
   EDITORS
   Each keeps its own draft; mounting = fresh copy.
   Errors show once Next is pressed, then live.
============================================================ */

interface EditorProps<T> {
  onSave: (value: T) => void;
}

/** Username with a live availability check. */
const UsernameEditor = ({
  current,
  onSave,
}: EditorProps<string> & { current: string }) => {
  const [value, setValue] = useState(current);
  const { status, message } = useUsernameCheck(value, current);

  const next = value.trim().toLowerCase();
  const changedValue = next !== current.toLowerCase();
  const canSave = changedValue && status === "available";

  const submit = () => {
    if (canSave) onSave(next);
  };

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <SettingsGroup title="Username">
        <SettingsInputItem
          icon={<AtSign size={16} />}
          autoFocus
          autoCapitalize="none"
          autoComplete="username"
          spellCheck={false}
          maxLength={30}
          placeholder="username"
          aria-label="Username"
          value={value}
          invalid={status === "invalid"}
          trailing={<UsernameStatusIcon status={status} />}
          onChange={(event) => setValue(cleanUsernameInput(event.target.value))}
        />
        <PageActions onSave={submit} saving={false} canSave={canSave} />
      </SettingsGroup>

      {message && changedValue &&
        (status === "invalid" ? (
          <FieldError message={message} />
        ) : (
          <Text size="1" color="green" as="p" mt="1" className="px-3">
            {message}
          </Text>
        ))}
    </form>
  );
};

/** One text value as a Settings row, checked like the register form. */
export const TextEditor = ({
  label,
  icon: Icon,
  initial,
  placeholder,
  maxLength,
  type,
  validate,
  onSave,
}: EditorProps<string> & {
  label: string;
  icon: LucideIcon;
  initial: string;
  placeholder: string;
  maxLength: number;
  type?: "tel" | "text" | "email";
  validate: (value: string) => string | null;
}) => {
  const [value, setValue] = useState(initial ?? "");
  const [submitted, setSubmitted] = useState(false);

  const trimmed = value.trim();
  const error = validate(trimmed);
  const changedValue = trimmed !== (initial ?? "").trim();

  const submit = () => {
    setSubmitted(true);
    if (!error && changedValue) onSave(trimmed);
  };

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <SettingsGroup title={label}>
        <SettingsInputItem
          icon={<Icon size={16} />}
          autoFocus
          type={type}
          value={value}
          maxLength={maxLength}
          placeholder={placeholder}
          aria-label={label}
          invalid={submitted && Boolean(error)}
          trailing={
            value ? (
              <IconButton
                type="button"
                size="1"
                variant="ghost"
                color="gray"
                aria-label="Clear"
                onClick={() => setValue("")}
              >
                <X size={14} />
              </IconButton>
            ) : undefined
          }
          onChange={(event) => setValue(event.target.value)}
        />
        {/* Shown once something changed. */}
        <PageActions onSave={submit} saving={false} canSave={changedValue} />
      </SettingsGroup>

      <FieldError message={submitted ? error : null} />
    </form>
  );
};

/* ---------- Social links ---------- */

const socialErrors = (social: { platform: string; url: string }) => ({
  platform: social.platform.trim() ? null : "Platform is required",
  url: !social.url.trim()
    ? "Link is required"
    : WEBSITE_PATTERN.test(social.url.trim())
      ? null
      : "Invalid link",
});

/** Href for a link typed without a scheme. */
const toHref = (url: string) => (/^https?:\/\//i.test(url) ? url : `https://${url}`);

/** One social link: add or edit. */
export const SocialEditor = ({
  initial,
  onSave,
}: EditorProps<UserSocialLink> & { initial?: UserSocialLink }) => {
  const [platform, setPlatform] = useState(initial?.platform ?? "");
  const [url, setUrl] = useState(initial?.url ?? "");
  const [submitted, setSubmitted] = useState(false);

  const next = { platform: platform.trim(), url: url.trim() };
  const errors = socialErrors(next);
  const changedValue =
    next.platform !== (initial?.platform ?? "") || next.url !== (initial?.url ?? "");

  const submit = () => {
    setSubmitted(true);
    if (!errors.platform && !errors.url && changedValue) onSave(next);
  };

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <SettingsGroup title="Social link">
        <SettingsInputItem
          icon={<AtSign size={16} />}
          autoFocus
          value={platform}
          maxLength={40}
          placeholder="Platform, e.g. LinkedIn"
          aria-label="Platform"
          invalid={submitted && Boolean(errors.platform)}
          onChange={(event) => setPlatform(event.target.value)}
        />
        <SettingsInputItem
          icon={<Link2 size={16} />}
          value={url}
          maxLength={300}
          placeholder="Link, e.g. linkedin.com/in/you"
          aria-label="Link"
          invalid={submitted && Boolean(errors.url)}
          onChange={(event) => setUrl(event.target.value)}
        />
        <PageActions
          onSave={submit}
          saving={false}
          canSave={changedValue && Boolean(next.platform || next.url)}
        />
      </SettingsGroup>

      <FieldError message={submitted ? (errors.platform ?? errors.url) : null} />
    </form>
  );
};

/* ---------- Address ---------- */

const ADDRESS_FIELDS: {
  key: keyof UserAddress;
  label: string;
  placeholder: string;
  max: number;
}[] = [
  { key: "line1", label: "Street address", placeholder: "House 12, Road 5", max: 200 },
  { key: "line2", label: "Apartment, suite, etc.", placeholder: "Flat 4B", max: 200 },
  { key: "city", label: "City", placeholder: "Dhaka", max: 100 },
  { key: "state", label: "State / region", placeholder: "Dhaka Division", max: 100 },
  { key: "postalCode", label: "Postal code", placeholder: "1207", max: 20 },
  { key: "country", label: "Country", placeholder: "Bangladesh", max: 100 },
];

const addressErrors = (
  address: Required<UserAddress>,
): Partial<Record<keyof UserAddress, string>> => {
  const errors: Partial<Record<keyof UserAddress, string>> = {};

  if (address.postalCode && !/^[A-Za-z0-9][A-Za-z0-9 -]{1,9}$/.test(address.postalCode)) {
    errors.postalCode = "Invalid postal code";
  }

  // Street details need a city to make sense.
  if ((address.line1 || address.line2) && !address.city) {
    errors.city = "City is required";
  }

  return errors;
};

export const AddressEditor = ({
  initial,
  onSave,
}: EditorProps<Required<UserAddress>> & { initial: UserAddress | null }) => {
  const [address, setAddress] = useState<Required<UserAddress>>({
    line1: initial?.line1 ?? "",
    line2: initial?.line2 ?? "",
    city: initial?.city ?? "",
    state: initial?.state ?? "",
    postalCode: initial?.postalCode ?? "",
    country: initial?.country ?? "",
  });
  const [submitted, setSubmitted] = useState(false);

  const trimmed = Object.fromEntries(
    Object.entries(address).map(([key, value]) => [key, value.trim()]),
  ) as Required<UserAddress>;
  const errors = addressErrors(trimmed);
  const firstError = ADDRESS_FIELDS.map((field) => errors[field.key]).find(Boolean);
  const changedValue = ADDRESS_FIELDS.some(
    (field) => trimmed[field.key] !== (initial?.[field.key] ?? "").trim(),
  );

  const submit = () => {
    setSubmitted(true);
    if (!firstError && changedValue) onSave(trimmed);
  };

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <SettingsGroup title="Address">
        {ADDRESS_FIELDS.map((field, index) => (
          <SettingsInputItem
            key={field.key}
            label={field.label}
            autoFocus={index === 0}
            value={address[field.key]}
            maxLength={field.max}
            placeholder={field.placeholder}
            invalid={submitted && Boolean(errors[field.key])}
            onChange={(event) =>
              setAddress({ ...address, [field.key]: event.target.value })
            }
          />
        ))}
        <PageActions onSave={submit} saving={false} canSave={changedValue} />
      </SettingsGroup>

      <FieldError message={submitted ? firstError : null} />
    </form>
  );
};

/* ---------- Education ---------- */

interface EducationForm {
  key: string;
  institution: string;
  degree: string;
  fieldOfStudy: string;
  startYear: string;
  endYear: string;
  current: boolean;
  description: string;
}

const THIS_YEAR = new Date().getFullYear();

const yearError = (value: string, max: number) => {
  if (!value) return null;
  const year = Number(value);
  return Number.isInteger(year) && year >= 1900 && year <= max
    ? null
    : `Enter a year between 1900 and ${max}`;
};

const educationErrors = (item: EducationForm) => {
  const start = yearError(item.startYear, THIS_YEAR);
  let end = item.current ? null : yearError(item.endYear, THIS_YEAR + 10);

  if (!start && !end && !item.current && item.startYear && item.endYear) {
    if (Number(item.endYear) < Number(item.startYear)) {
      end = "End year can't be before start year";
    }
  }

  return {
    institution: item.institution.trim() ? null : "School / institution is required",
    startYear: start,
    endYear: end,
  };
};

const toEducationForm = (item?: UserEducation): EducationForm => ({
  key: newKey(),
  institution: item?.institution ?? "",
  degree: item?.degree ?? "",
  fieldOfStudy: item?.fieldOfStudy ?? "",
  startYear: item?.startYear ? String(item.startYear) : "",
  endYear: item?.endYear ? String(item.endYear) : "",
  current: Boolean(item?.current),
  description: item?.description ?? "",
});

const fromEducationForm = (item: EducationForm): UserEducation => ({
  institution: item.institution.trim(),
  degree: item.degree.trim(),
  fieldOfStudy: item.fieldOfStudy.trim(),
  startYear: item.startYear ? Number(item.startYear) : null,
  endYear: item.current || !item.endYear ? null : Number(item.endYear),
  current: item.current,
  description: item.description.trim(),
});

/** One education entry: add or edit. */
export const EducationEntryEditor = ({
  initial,
  onSave,
}: EditorProps<UserEducation> & { initial?: UserEducation }) => {
  const [item, setItem] = useState<EducationForm>(() => toEducationForm(initial));
  const [submitted, setSubmitted] = useState(false);

  const patch = (changes: Partial<EducationForm>) =>
    setItem((current) => ({ ...current, ...changes }));

  const errors = educationErrors(item);
  const shown = submitted ? errors : null;
  const firstError = shown?.institution ?? shown?.startYear ?? shown?.endYear;

  const submit = () => {
    setSubmitted(true);
    if (errors.institution || errors.startYear || errors.endYear) return;
    onSave(fromEducationForm(item));
  };

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <SettingsGroup title="Education">
        <SettingsInputItem
          label="School"
          autoFocus
          value={item.institution}
          maxLength={200}
          placeholder="University of Dhaka"
          invalid={Boolean(shown?.institution)}
          onChange={(event) => patch({ institution: event.target.value })}
        />
        <SettingsInputItem
          label="Degree"
          value={item.degree}
          maxLength={150}
          placeholder="BSc"
          onChange={(event) => patch({ degree: event.target.value })}
        />
        <SettingsInputItem
          label="Field of study"
          value={item.fieldOfStudy}
          maxLength={150}
          placeholder="Computer Science"
          onChange={(event) => patch({ fieldOfStudy: event.target.value })}
        />
        <SettingsInputItem
          label="Start year"
          type="number"
          inputMode="numeric"
          min={1900}
          max={THIS_YEAR}
          placeholder="2018"
          value={item.startYear}
          invalid={Boolean(shown?.startYear)}
          onChange={(event) => patch({ startYear: event.target.value })}
        />
        <SettingsInputItem
          label="End year"
          type="number"
          inputMode="numeric"
          min={1900}
          max={THIS_YEAR + 10}
          placeholder={item.current ? "Present" : "2022"}
          disabled={item.current}
          value={item.current ? "" : item.endYear}
          invalid={Boolean(shown?.endYear)}
          onChange={(event) => patch({ endYear: event.target.value })}
        />
        <SettingsItem
          label="I currently study here"
          trailing={
            <Switch
              checked={item.current}
              onCheckedChange={(checked) => patch({ current: checked })}
            />
          }
        />
        <SettingsTextAreaItem
          label="Description"
          value={item.description}
          maxLength={500}
          rows={2}
          placeholder="Activities, thesis…"
          onChange={(event) => patch({ description: event.target.value })}
        />
        {/* Shown once a school is filled in. */}
        <PageActions
          onSave={submit}
          saving={false}
          canSave={Boolean(item.institution.trim())}
        />
      </SettingsGroup>

      <FieldError message={firstError} />
    </form>
  );
};

export default ProfileSection;
