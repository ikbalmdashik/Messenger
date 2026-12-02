"use client";

import React, { useCallback, useEffect, useState } from "react";

import axios from "axios";
import { toast } from "sonner";

import { Badge, Flex, Text } from "@radix-ui/themes";
import { KeyRound, Lock, Mail, MailCheck, Pencil } from "lucide-react";

import API_ENDPOINTS, { MailAccount } from "@/app/routes/api";
import { getErrorMessage } from "@/app/lib/apiError";

import {
  Muted,
  FieldError,
  PageActions,
  SettingsInputItem,
  SettingsPasswordItem,
  SettingsGroup,
  SettingsItem,
  SettingsPage,
  useReviewFlow,
  useSubPage,
} from "./ui";
import { AppModal } from "../shared/AppModal";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface MailAccountSectionProps {
  /** Password / OTP check; the dialog itself shows what changes. */
  verify: () => Promise<string | null>;
}

/**
 * Sign in & security: the mail account you sign in
 * with (email, password). Shared by all its chat
 * profiles.
 */
const MailAccountSection: React.FC<MailAccountSectionProps> = ({
  verify,
}) => {
  const { page, open, close } = useSubPage();
  const flow = useReviewFlow(verify, page);

  const [account, setAccount] = useState<MailAccount | null>(null);
  const [saving, setSaving] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [pendingEmail, setPendingEmail] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  /** Errors show once Next is pressed. */
  const [submitted, setSubmitted] = useState(false);
  /** The server's answer when changing the password failed. */
  const [passwordServerError, setPasswordServerError] = useState<string | null>(
    null,
  );

  const load = useCallback(async () => {
    try {
      const response = await axios.post<MailAccount>(
        API_ENDPOINTS.Account,
        {},
        { withCredentials: true },
      );

      setAccount(response.data);
    } catch (error) {
      toast.error(getErrorMessage(error, "Couldn't load your account."));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // Fresh form each time a page opens.
  useEffect(() => {
    setNewEmail("");
    setPassword("");
    setConfirmPassword("");
    setSubmitted(false);
    setPasswordServerError(null);
  }, [page]);

  const emailError = (() => {
    const email = newEmail.trim().toLowerCase();
    if (!email) return "Email required";
    if (!EMAIL_PATTERN.test(email)) return "Invalid email format";
    if (account && email === account.email.toLowerCase()) {
      return "That's already your sign-in email";
    }
    return null;
  })();

  const passwordError = !password
    ? "Password required"
    : password.length < 8
      ? "Minimum 8 characters"
      : null;

  const confirmError = !confirmPassword
    ? "Confirm password required"
    : confirmPassword !== password
      ? "Passwords do not match"
      : null;

  /** Next on Change email: show the change in the same dialog. */
  const changeEmail = () => {
    setSubmitted(true);
    if (!account || emailError) return;

    const email = newEmail.trim().toLowerCase();

    flow.review({
      changes: [{ label: "Sign-in email", from: account.email, to: email }],
      failure: "Couldn't start the email change.",
      run: async (verificationToken) => {
        await axios.post(
          API_ENDPOINTS.ChangeEmail,
          { newEmail: email, verificationToken },
          { withCredentials: true },
        );

        setPendingEmail(email);
        toast.success(`Check ${email} for the confirmation link.`);
        close();
      },
    });
  };

  /** Next on Change password: nothing to show, so verify right away. */
  const changePassword = async () => {
    setSubmitted(true);
    if (passwordError || confirmError) return;

    const verificationToken = await verify();

    if (!verificationToken) return;

    try {
      setSaving(true);
      setPasswordServerError(null);

      await axios.post(
        API_ENDPOINTS.ChangePassword,
        { verificationToken, newPassword: password },
        { withCredentials: true },
      );

      toast.success("Password changed.");
      close();
    } catch (error) {
      setPasswordServerError(
        getErrorMessage(error, "Couldn't change your password."),
      );
    } finally {
      setSaving(false);
    }
  };

  if (!account) {
    return <Muted>Loading…</Muted>;
  }

  /* ---------- Change email ---------- */

  const editor =
    page === "edit-email" ? (
      <AppModal
        icon={Mail}
        title="Change sign-in email"
        description="We'll send a link there. Your sign-in email changes after you open it, and we'll let your current address know."
        flow={flow}
        onClose={close}
      >
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            changeEmail();
          }}
        >
          <SettingsGroup title="New email">
            <SettingsInputItem
              icon={<Mail size={16} />}
              type="email"
              autoFocus
              autoComplete="email"
              placeholder="you@example.com"
              aria-label="New email"
              value={newEmail}
              invalid={submitted && Boolean(emailError)}
              onChange={(event) => setNewEmail(event.target.value)}
            />
            {/* Shown once something is typed. */}
            <PageActions
              onSave={changeEmail}
              saving={false}
              canSave={Boolean(newEmail.trim())}
            />
          </SettingsGroup>
          <FieldError message={submitted ? emailError : null} />
        </form>
      </AppModal>
    ) : // Change password
    page === "edit-password" ? (
      <AppModal
        icon={Lock}
        title="Change password"
        description="Every chat profile in this account uses this password. Next, you'll verify it's you."
        error={passwordServerError}
        onClose={close}
      >
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void changePassword();
          }}
        >
          <SettingsGroup title="New password">
            <SettingsPasswordItem
              autoFocus
              aria-label="New password"
              placeholder="New password"
              value={password}
              invalid={submitted && Boolean(passwordError)}
              onChange={(event) => setPassword(event.target.value)}
            />
            <SettingsPasswordItem
              aria-label="Confirm password"
              placeholder="Re-enter password"
              value={confirmPassword}
              invalid={submitted && Boolean(confirmError)}
              onChange={(event) => setConfirmPassword(event.target.value)}
            />
            {/* Shown once both are typed. */}
            <PageActions
              onSave={() => void changePassword()}
              saving={saving}
              canSave={Boolean(password && confirmPassword)}
            />
          </SettingsGroup>
          <FieldError
            message={submitted ? (passwordError ?? confirmError) : null}
          />
        </form>
      </AppModal>
    ) : null;

  /* ---------- Item pages: current value, then "Change …" ---------- */

  const emailStatus = (
    <Badge color={account.isEmailVerified ? "green" : "amber"} variant="soft">
      {account.isEmailVerified ? "Confirmed" : "Not confirmed"}
    </Badge>
  );

  const itemPage =
    page === "email" || page === "edit-email" ? (
      <SettingsPage title="Sign-in email" onBack={close}>
        <SettingsGroup footer="You sign in with this email. It's never shown on your profile.">
          <SettingsItem
            icon={<Mail size={16} />}
            label="Email"
            value={account.email}
          />
          <SettingsItem
            icon={<MailCheck size={16} />}
            label="Status"
            value={emailStatus}
          />
        </SettingsGroup>

        {pendingEmail && (
          <Text size="1" color="amber" className="px-3.5">
            Waiting for you to confirm {pendingEmail}. Open the link we sent there.
          </Text>
        )}

        <SettingsGroup>
          <SettingsItem
            icon={<Pencil size={16} />}
            label="Change email"
            chevron={false}
            onClick={() => open("edit-email")}
          />
        </SettingsGroup>
      </SettingsPage>
    ) : page === "password" || page === "edit-password" ? (
      <SettingsPage title="Password" onBack={close}>
        <SettingsGroup
          footer={`Every chat profile in this account (${account.profileCount}) signs in with this password.`}
        >
          <SettingsItem
            icon={<KeyRound size={16} />}
            label="Password"
            value="••••••••"
          />
        </SettingsGroup>

        <SettingsGroup>
          <SettingsItem
            icon={<Pencil size={16} />}
            label="Change password"
            chevron={false}
            onClick={() => open("edit-password")}
          />
        </SettingsGroup>
      </SettingsPage>
    ) : null;

  if (itemPage) {
    return (
      <>
        {itemPage}
        {editor}
      </>
    );
  }

  /* ---------- Main list ---------- */

  return (
    <Flex direction="column" gap="5">
      <SettingsGroup
        title="Sign-in"
        footer={`Every chat profile in this account (${account.profileCount}) signs in with this email and password.`}
      >
        <SettingsItem
          icon={<Mail size={16} />}
          label="Email"
          value={account.email}
          onClick={() => open("email")}
        />
        <SettingsItem
          icon={<MailCheck size={16} />}
          label="Email status"
          value={emailStatus}
        />
        <SettingsItem
          icon={<KeyRound size={16} />}
          label="Password"
          value="••••••••"
          onClick={() => open("password")}
        />
      </SettingsGroup>

      {pendingEmail && (
        <Text size="1" color="amber" className="px-3.5">
          Waiting for you to confirm {pendingEmail}. Open the link we sent there.
        </Text>
      )}
    </Flex>
  );
};

export default MailAccountSection;
