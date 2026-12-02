"use client";

import { use, useEffect, useRef, useState } from "react";

import axios from "axios";

import { Text } from "@radix-ui/themes";
import { CheckCircle2, KeyRound, Link2Off, LogIn } from "lucide-react";

import API_ENDPOINTS, { LinkInfo } from "@/app/routes/api";
import Routes from "@/app/routes/routes";
import { getErrorMessage } from "@/app/lib/apiError";
import FullScreenSpinner from "@/app/components/spinner";
import AuthShell, { AuthNotice } from "@/app/components/auth/AuthShell";
import {
  FieldError,
  PageActions,
  SettingsGroup,
  SettingsItem,
  SettingsPasswordItem,
} from "@/app/components/settings/ui";

type State =
  | { kind: "loading" }
  | { kind: "reset" }
  | { kind: "done"; title: string; message: string }
  | { kind: "failed"; title: string; message: string };

/**
 * Links from emails: confirm email, confirm a new
 * sign-in email, or reset the password.
 */
const VerifyLink = ({ params }: { params: Promise<{ token: string }> }) => {
  const { token } = use(params);

  const [state, setState] = useState<State>({ kind: "loading" });
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const started = useRef(false);

  useEffect(() => {
    // Strict mode runs effects twice; use the link once.
    if (started.current) return;
    started.current = true;

    const run = async () => {
      const { data: info } = await axios.post<LinkInfo>(API_ENDPOINTS.LinkInfo, {
        token,
      });

      if (!info.valid) {
        setState({
          kind: "failed",
          title: info.reason === "expired" ? "Link expired" : "Link not valid",
          message:
            info.reason === "expired"
              ? "This link was already used or has expired. Ask for a new one."
              : "This link isn't valid. Check that you opened the whole link from the email.",
        });
        return;
      }

      if (info.action === "RESET_PASSWORD") {
        setState({ kind: "reset" });
        return;
      }

      const { data } = await axios.post<{ message: string }>(
        API_ENDPOINTS.ValidateLink,
        { token },
      );

      if (info.action === "VERIFY_EMAIL") {
        // Tabs waiting on verification can continue.
        try {
          const channel = new BroadcastChannel("verify_channel");
          channel.postMessage({ type: "VERIFIED" });
          channel.close();
        } catch {
          // Unsupported: nothing waiting.
        }
      }

      setState({
        kind: "done",
        title: info.action === "CHANGE_EMAIL" ? "Email changed" : "Email confirmed",
        message: data.message,
      });
    };

    run().catch((err) =>
      setState({
        kind: "failed",
        title: "Something went wrong",
        message: getErrorMessage(err, "Couldn't use this link. Try again."),
      }),
    );
  }, [token]);

  const resetPassword = async () => {
    if (password.length < 8) {
      setError("Use at least 8 characters.");
      return;
    }

    if (password !== confirm) {
      setError("The passwords don't match.");
      return;
    }

    try {
      setSaving(true);
      setError(null);

      const { data } = await axios.post<{ message: string }>(
        API_ENDPOINTS.ValidateLink,
        { token, newPassword: password },
      );

      setState({ kind: "done", title: "Password changed", message: data.message });
    } catch (err) {
      setError(getErrorMessage(err, "Couldn't change your password."));
    } finally {
      setSaving(false);
    }
  };

  if (state.kind === "loading") {
    return <FullScreenSpinner />;
  }

  if (state.kind === "reset") {
    return (
      <AuthShell title="Choose a new password">
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void resetPassword();
          }}
        >
          <SettingsGroup title="New password">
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
              saveLabel="Change password"
              onSave={() => void resetPassword()}
              saving={saving}
              canSave={Boolean(password && confirm)}
            />
          </SettingsGroup>

          {error ? (
            <FieldError message={error} />
          ) : (
            <Text size="1" color="gray" as="p" mt="1" className="px-3">
              At least 8 characters.
            </Text>
          )}
        </form>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title={state.title}
      icon={state.kind === "done" ? CheckCircle2 : Link2Off}
      tone={state.kind === "done" ? "success" : "danger"}
    >
      <AuthNotice type={state.kind === "done" ? "success" : "error"}>
        {state.message}
      </AuthNotice>

      <SettingsGroup>
        <SettingsItem
          icon={<LogIn size={16} />}
          label="Go to sign in"
          href={Routes.Login}
        />
      </SettingsGroup>
    </AuthShell>
  );
};

export default VerifyLink;
