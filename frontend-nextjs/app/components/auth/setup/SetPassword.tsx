"use client";

import { useEffect, useState } from "react";

import axios from "axios";
import { useRouter } from "next/navigation";

import { Text } from "@radix-ui/themes";
import { KeyRound, Link2Off, LogIn, Mail } from "lucide-react";

import API_ENDPOINTS, { SignInResult } from "@/app/routes/api";
import Routes from "@/app/routes/routes";
import { broadcastAuth } from "@/app/lib/session";
import { getErrorMessage } from "@/app/lib/apiError";
import FullScreenSpinner from "@/app/components/spinner";
import AuthShell, { AuthNotice } from "../AuthShell";
import {
  FieldError,
  PageActions,
  SettingsGroup,
  SettingsItem,
  SettingsPasswordItem,
} from "../../settings/ui";

const MIN_LENGTH = 8;

/**
 * Opened from the "Set up your account" email: choose
 * a password, then go on to create a chat profile.
 */
const SetPassword = ({ token }: { token: string }) => {
  const router = useRouter();

  const [email, setEmail] = useState<string | null>(null);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    axios
      .post<{ email: string }>(API_ENDPOINTS.SetupInfo, { token })
      .then((response) => setEmail(response.data.email))
      .catch((err) =>
        setLinkError(getErrorMessage(err, "This setup link is not valid.")),
      );
  }, [token]);

  const submit = async () => {
    if (password.length < MIN_LENGTH) {
      setError(`Use at least ${MIN_LENGTH} characters.`);
      return;
    }

    if (password !== confirm) {
      setError("The passwords don't match.");
      return;
    }

    try {
      setSaving(true);
      setError(null);

      const { data } = await axios.post<SignInResult>(
        API_ENDPOINTS.CompleteSetup,
        { token, password },
        { withCredentials: true },
      );

      broadcastAuth("ACCOUNT_SWITCHED");
      // No chat profile yet? The chat page offers to create / add one.
      router.replace(Routes.Chat);
    } catch (err) {
      setError(getErrorMessage(err, "Couldn't set your password."));
      setSaving(false);
    }
  };

  if (linkError) {
    return (
      <AuthShell title="Link not valid" icon={Link2Off} tone="danger">
        <AuthNotice type="error">{linkError}</AuthNotice>
        <SettingsGroup>
          <SettingsItem
            icon={<LogIn size={16} />}
            label="Back to sign in"
            href={Routes.Login}
          />
        </SettingsGroup>
      </AuthShell>
    );
  }

  if (!email) {
    return <FullScreenSpinner />;
  }

  return (
    <AuthShell
      title="Set your password"
      description="Next, you'll create your chat profile."
    >
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        {/* Same look as sign in: who, the passwords, the action. */}
        <SettingsGroup title="Your account">
          <SettingsItem icon={<Mail size={16} />} label={email} />
          <SettingsPasswordItem
            autoFocus
            aria-label="New password"
            placeholder="New password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          <SettingsPasswordItem
            aria-label="Repeat password"
            placeholder="Re-enter password"
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
          />
          <PageActions
            icon={<KeyRound size={16} />}
            saveLabel="Set password and continue"
            onSave={() => void submit()}
            saving={saving}
            canSave={Boolean(password && confirm)}
          />
        </SettingsGroup>

        {error ? (
          <FieldError message={error} />
        ) : (
          <Text size="1" color="gray" as="p" mt="1" className="px-3">
            At least {MIN_LENGTH} characters.
          </Text>
        )}
      </form>
    </AuthShell>
  );
};

export default SetPassword;
