"use client";

import React, { useEffect, useRef, useState } from "react";

import axios from "axios";

import { Button, Text } from "@radix-ui/themes";
import {
  ArrowRight,
  AtSign,
  Check,
  CheckCircle2,
  GraduationCap,
  Globe,
  Link2,
  Mail,
  MapPin,
  PartyPopper,
  Phone,
  UserRound,
  UserRoundPlus,
  type LucideIcon,
} from "lucide-react";

import API_ENDPOINTS, { MyProfile, UserAddress } from "@/app/routes/api";
import Routes from "@/app/routes/routes";
import { getErrorMessage } from "@/app/lib/apiError";
import { broadcastAuth } from "@/app/lib/session";
import {
  cleanUsernameInput,
  useUsernameCheck,
  UsernameStatusIcon,
} from "../shared/UsernameField";
import { changed, ChangeItem } from "../shared/useConfirm";

import {
  FieldError,
  SettingsGroup,
  SettingsInputItem,
  SettingsItem,
  FieldMessage,
  useReviewFlow,
} from "./ui";
import { AppModal } from "../shared/AppModal";
import {
  AddressEditor,
  EducationEntryEditor,
  educationChanges,
  SocialEditor,
  socialChanges,
  TextEditor,
  validateOptionalEmail,
  validateOptionalWebsite,
  validatePhone,
} from "./ProfileSection";

type SuggestionId = "phone" | "email" | "website" | "social" | "address" | "education";

/** What to suggest adding next; each opens its field in this dialog. */
const SUGGESTIONS: {
  id: SuggestionId;
  label: string;
  icon: LucideIcon;
  /** Same groups as Settings → Profile. */
  group: "contact" | "about";
}[] = [
  { id: "phone", label: "Add phone", icon: Phone, group: "contact" },
  { id: "email", label: "Add public email", icon: Mail, group: "contact" },
  { id: "website", label: "Add website", icon: Globe, group: "contact" },
  { id: "social", label: "Add social link", icon: Link2, group: "contact" },
  { id: "address", label: "Add address", icon: MapPin, group: "about" },
  { id: "education", label: "Add education", icon: GraduationCap, group: "about" },
];

const SUGGESTION_GROUPS = [
  { id: "contact", title: "Contact" },
  { id: "about", title: "About" },
] as const;

const addressChanges = (
  before: UserAddress | null,
  after: Required<UserAddress>,
): ChangeItem[] => {
  const old = before ?? {};

  return [
    ...changed("Street address", old.line1, after.line1),
    ...changed("Apartment, suite", old.line2, after.line2),
    ...changed("City", old.city, after.city),
    ...changed("State / region", old.state, after.state),
    ...changed("Postal code", old.postalCode, after.postalCode),
    ...changed("Country", old.country, after.country),
  ];
};

const validateName = (value: string) =>
  !value
    ? "Full name is required"
    : value.length < 3
      ? "At least 3 characters"
      : null;

/**
 * Create a chat profile in a dialog (Settings → Chat profiles):
 *   1. Name and username.
 *   2. Created: suggest adding more info, or skip.
 * The server opens the new profile in this session right
 * away, so leaving step 2 always reloads the app as it.
 */
const CreateProfileDialog = ({
  onClose,
  verify,
  firstProfile = false,
}: {
  onClose: () => void;
  /** The account has no profile yet: no password check to create it. */
  firstProfile?: boolean;
  /** Password / OTP check: before creating, and before saving details. */
  verify: () => Promise<string | null>;
}) => {
  const [step, setStep] = useState<"details" | "more">("details");
  /** The new profile, kept fresh after each save. */
  const [created, setCreated] = useState<MyProfile | null>(null);
  /** Suggestion open in the dialog, if any. */
  const [editing, setEditing] = useState<SuggestionId | null>(null);
  const [done, setDone] = useState<SuggestionId[]>([]);
  const flow = useReviewFlow(verify, editing);
  const [fullName, setFullName] = useState("");
  const [username, setUsername] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  /** The server's answer when creating failed, shown at the top. */
  const [createError, setCreateError] = useState<string | null>(null);
  const [createdName, setCreatedName] = useState("");
  /** Stop suggesting once the user typed a username. */
  const usernameTouchedRef = useRef(false);

  const { status: usernameStatus, message: usernameMessage } =
    useUsernameCheck(username);

  const name = fullName.trim();
  const nameError = validateName(name);
  // UsernameField shows its own "taken / invalid" line.
  const usernameError =
    usernameStatus === "available" || usernameStatus === "invalid"
      ? null
      : usernameStatus === "checking"
        ? "Checking username…"
        : "Pick an available username";

  // Suggest a username from the name while it's untouched.
  useEffect(() => {
    if (usernameTouchedRef.current || name.length < 2) return;

    const timer = setTimeout(() => {
      axios
        .post<{ username: string }>(
          API_ENDPOINTS.SuggestUsername,
          { seed: name.replace(/\s+/g, ".") },
          { withCredentials: true },
        )
        .then(({ data }) => {
          if (!usernameTouchedRef.current) setUsername(data.username);
        })
        .catch(() => undefined);
    }, 400);

    return () => clearTimeout(timer);
  }, [name]);

  const create = async () => {
    setSubmitted(true);
    if (nameError || usernameStatus !== "available") return;

    // Adding a profile is protected: verify it's you first
    // (the server doesn't ask for the account's first one).
    let verificationToken: string | null = null;

    if (!firstProfile) {
      verificationToken = await verify();
      if (!verificationToken) return;
    }

    try {
      setSaving(true);
      setCreateError(null);

      await axios.post(
        API_ENDPOINTS.CreateProfile,
        { fullName: name, username, verificationToken },
        { withCredentials: true },
      );

      // Other tabs follow; this one moves on when step 2 ends.
      broadcastAuth("ACCOUNT_SWITCHED");
      setCreatedName(name);

      // This session now uses the new profile.
      const fresh = await axios
        .post<MyProfile>(API_ENDPOINTS.MyProfile, {}, { withCredentials: true })
        .then((response) => response.data)
        .catch(() => null);

      if (!fresh) {
        // Created, but can't load it here: open it in the app.
        window.location.assign(Routes.Chat);
        return;
      }

      setCreated(fresh);
      setStep("more");
    } catch (error) {
      setCreateError(getErrorMessage(error, "Couldn't create the chat profile."));
    } finally {
      setSaving(false);
    }
  };

  /** Full load, so chats and sockets run as the new profile. */
  const skip = () => window.location.assign(Routes.Chat);

  /** Review in this dialog, verify, save to the new profile, tick it. */
  const save = (
    id: SuggestionId,
    changes: ChangeItem[],
    body: Record<string, unknown>,
  ) =>
    flow.review(
      {
        changes,
        failure: "Couldn't save.",
        run: async (verificationToken) => {
          const { data } = await axios.post<MyProfile>(
            API_ENDPOINTS.UpdateMyProfile,
            { verificationToken, ...body },
            { withCredentials: true },
          );

          setCreated(data);
          setDone((current) => (current.includes(id) ? current : [...current, id]));
          setEditing(null);
        },
      },
      () => setEditing(null),
    );

  if (step === "more" && created) {
    const contact = {
      email: created.contact?.email ?? "",
      website: created.contact?.website ?? "",
      socials: created.contact?.socials ?? [],
    };

    const opened = SUGGESTIONS.find((suggestion) => suggestion.id === editing);

    if (opened) {
      const editor = (() => {
        switch (opened.id) {
          case "phone":
            return (
              <TextEditor
                label="Phone number"
                icon={Phone}
                type="tel"
                initial={created.phone ?? ""}
                maxLength={25}
                placeholder="01xxxxxxxxx"
                validate={validatePhone}
                onSave={(value) =>
                  save("phone", changed("Phone", created.phone, value), {
                    phone: value,
                  })
                }
              />
            );

          case "email":
            return (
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
                    "email",
                    changed("Public email", contact.email, value.toLowerCase()),
                    { contact: { ...contact, email: value.toLowerCase() } },
                  )
                }
              />
            );

          case "website":
            return (
              <TextEditor
                label="Website"
                icon={Globe}
                initial={contact.website}
                maxLength={300}
                placeholder="example.com"
                validate={validateOptionalWebsite}
                onSave={(value) =>
                  save("website", changed("Website", contact.website, value), {
                    contact: { ...contact, website: value },
                  })
                }
              />
            );

          case "social":
            return (
              <SocialEditor
                onSave={(link) =>
                  save("social", socialChanges(null, link), {
                    contact: { ...contact, socials: [...contact.socials, link] },
                  })
                }
              />
            );

          case "address":
            return (
              <AddressEditor
                initial={created.address}
                onSave={(address) =>
                  save("address", addressChanges(created.address, address), {
                    address,
                  })
                }
              />
            );

          case "education":
            return (
              <EducationEntryEditor
                onSave={(entry) =>
                  save("education", educationChanges(null, entry), {
                    education: [...created.education, entry],
                  })
                }
              />
            );
        }
      })();

      return (
        <AppModal
          icon={opened.icon}
          title={opened.label}
          description={`For ${createdName}. Shown on the profile; who sees it is set in Privacy.`}
          flow={flow}
          onBack={() => setEditing(null)}
          onClose={skip}
        >
          {editor}
        </AppModal>
      );
    }

    return (
      <AppModal
        icon={PartyPopper}
        tone="success"
        title={`${createdName} is ready`}
        description="Add a few details so people can find and recognize you, or skip and do it later in Settings → Profile."
        onClose={skip}
      >
        {SUGGESTION_GROUPS.map((group) => (
          <SettingsGroup key={group.id} title={group.title}>
            {SUGGESTIONS.filter((suggestion) => suggestion.group === group.id).map(
              (suggestion) => {
                const Icon = suggestion.icon;
                const added = done.includes(suggestion.id);

                return (
                  <SettingsItem
                    key={suggestion.id}
                    icon={<Icon size={16} />}
                    label={suggestion.label}
                    value={
                      added ? (
                        <CheckCircle2
                          size={18}
                          className="text-[var(--green-11)]"
                          aria-label="Added"
                        />
                      ) : undefined
                    }
                    onClick={() => setEditing(suggestion.id)}
                  />
                );
              },
            )}
          </SettingsGroup>
        ))}

        <SettingsGroup>
          <SettingsItem
            icon={done.length > 0 ? <Check size={16} /> : <ArrowRight size={16} />}
            label={done.length > 0 ? "Done" : "Skip for now"}
            chevron={false}
            onClick={skip}
          />
        </SettingsGroup>
      </AppModal>
    );
  }

  return (
    <AppModal
      icon={UserRoundPlus}
      error={createError}
      title={firstProfile ? "Create your chat profile" : "Create chat profile"}
      description={
        firstProfile
          ? "This is how people see you in chats: a name and a username. You can add more later."
          : "A new name and username, with their own chats. It signs in with this account's email and password. Next, you'll verify it's you."
      }
      onClose={onClose}
    >
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void create();
        }}
      >
        {/* Fields and action as one Settings card, like a sub-menu. */}
        <SettingsGroup title="Your profile">
          <SettingsInputItem
            icon={<UserRound size={16} />}
            autoFocus
            maxLength={100}
            placeholder="Full name, e.g. Ashik Ikbal"
            aria-label="Name"
            value={fullName}
            invalid={submitted && Boolean(nameError)}
            onChange={(event) => setFullName(event.target.value)}
          />
          <SettingsInputItem
            icon={<AtSign size={16} />}
            autoCapitalize="none"
            autoComplete="username"
            spellCheck={false}
            maxLength={30}
            placeholder="username"
            aria-label="Username"
            value={username}
            invalid={usernameStatus === "invalid"}
            trailing={<UsernameStatusIcon status={usernameStatus} />}
            onChange={(event) => {
              usernameTouchedRef.current = true;
              setUsername(cleanUsernameInput(event.target.value));
            }}
          />

          {/* Shown once both are filled in. */}
          {name && username && (
            <SettingsItem
              icon={<UserRoundPlus size={16} />}
              label="Create profile"
              chevron={false}
              loading={saving}
              disabled={usernameStatus === "checking"}
              onClick={() => void create()}
            />
          )}
        </SettingsGroup>

        {/* Field messages: plain text under the card. */}
        <div className="mt-1.5 flex flex-col gap-1 empty:hidden">
          <FieldError className="" message={submitted ? nameError : null} />
          {usernameMessage && usernameStatus === "invalid" ? (
            <FieldError className="" message={usernameMessage} />
          ) : usernameMessage ? (
            <FieldMessage className="" type="success" message={usernameMessage} />
          ) : (
            <FieldError className="" message={submitted ? usernameError : null} />
          )}
        </div>
      </form>
    </AppModal>
  );
};

export default CreateProfileDialog;
