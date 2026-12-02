"use client";

import { useEffect, useMemo, useState } from "react";

import axios from "axios";
import { useRouter } from "next/navigation";
import { FormProvider, useForm } from "react-hook-form";

import { AlertDialog, Box } from "@radix-ui/themes";
import { LogIn, Mail, MailPlus, Send } from "lucide-react";

import API_ENDPOINTS, {
  GetUserByTokenResponse,
  LookupEmailResponse,
  SignInResult,
} from "@/app/routes/api";
import Routes from "@/app/routes/routes";
import { broadcastAuth } from "@/app/lib/session";
import { getErrorMessage } from "@/app/lib/apiError";
import {
  ContactOption,
  PasswordModal,
} from "@/app/components/auth/PasswordModal";
import FullScreenSpinner from "@/app/components/spinner";
import AuthShell, { AuthNotice } from "../AuthShell";
import { DialogHeader } from "../../shared/DialogParts";
import {
  FieldError,
  PageActions,
  SettingsGroup,
  SettingsInputItem,
  SettingsItem,
} from "../../settings/ui";

type FormData = {
  email: string;
  password: string;
  otpCode?: string;
  newPassword?: string;
  confirmPassword?: string;
};

type Notice = { type: "success" | "error"; message: string } | null;

/** "No account" dialog: brand new email, or an account without a password. */
type SetupPrompt = { email: string; hasAccount: boolean } | null;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Sign in with a mail account. An unknown email is
 * offered "Create account": a link to set a password
 * is emailed, then a chat profile is created.
 */
const MultiStepLogin = () => {
  const router = useRouter();

  const methods = useForm<FormData>({ mode: "onChange" });
  const {
    register,
    getValues,
    trigger,
    watch,
    formState: { errors },
  } = methods;
  const typedEmail = String(watch("email") ?? "");

  const [checking, setChecking] = useState(true);
  const [busy, setBusy] = useState<"lookup" | "setup" | "login" | null>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const [passwordFor, setPasswordFor] = useState<string | null>(null);
  const [setupPrompt, setSetupPrompt] = useState<SetupPrompt>(null);

  // No chat profile yet? The chat page offers to create / add one.
  const goIn = (_needsProfile?: boolean) => router.replace(Routes.Chat);

  // Already signed in: straight in.
  useEffect(() => {
    let mounted = true;

    axios
      .post<GetUserByTokenResponse>(
        API_ENDPOINTS.GetUserByToken,
        {},
        { withCredentials: true },
      )
      .then((response) => {
        if (mounted && response.data?.accountId) {
          goIn(response.data.needsProfile);
          return;
        }

        if (mounted) setChecking(false);
      })
      .catch(() => {
        if (mounted) setChecking(false);
      });

    return () => {
      mounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const contactOptions = useMemo<ContactOption[]>(
    () =>
      passwordFor
        ? [
            {
              id: "1",
              label: `Email (${passwordFor})`,
              type: "email",
              value: passwordFor,
            },
          ]
        : [],
    [passwordFor],
  );

  /* Step 1: which account is this email? */
  const continueWithEmail = async () => {
    if (!(await trigger("email"))) {
      return;
    }

    const email = getValues("email").trim();

    try {
      setBusy("lookup");
      setNotice(null);

      const { data } = await axios.post<LookupEmailResponse>(
        API_ENDPOINTS.LookupEmail,
        { email },
        { withCredentials: true },
      );

      if (data.exists && data.hasPassword) {
        setPasswordFor(data.email);
      } else {
        setSetupPrompt({ email: data.email, hasAccount: data.exists });
      }
    } catch (error) {
      setNotice({
        type: "error",
        message: getErrorMessage(error, "Couldn't check this email."),
      });
    } finally {
      setBusy(null);
    }
  };

  /* "Create account": email a link to set a password. */
  const sendSetupLink = async () => {
    if (!setupPrompt) return;

    try {
      setBusy("setup");

      await axios.post(
        API_ENDPOINTS.RequestSetup,
        { email: setupPrompt.email },
        { withCredentials: true },
      );

      setNotice({
        type: "success",
        message: `We sent a link to ${setupPrompt.email}. Open it to set your password, then create your chat profile. It expires in 30 minutes.`,
      });
      setSetupPrompt(null);
    } catch (error) {
      setNotice({
        type: "error",
        message: getErrorMessage(error, "Couldn't send the email. Try again."),
      });
      setSetupPrompt(null);
    } finally {
      setBusy(null);
    }
  };

  /* Step 2: password / code checked -> session. */
  const signIn = async (token: string | null) => {
    if (!token) return;

    try {
      setBusy("login");

      const { data } = await axios.post<SignInResult>(
        API_ENDPOINTS.Login,
        { token },
        { withCredentials: true },
      );

      setPasswordFor(null);
      // Other tabs pick up the new session.
      broadcastAuth("ACCOUNT_SWITCHED");
      goIn(data.needsProfile);
    } catch (error) {
      setPasswordFor(null);
      setNotice({
        type: "error",
        message: getErrorMessage(error, "Sign-in failed. Try again."),
      });
    } finally {
      setBusy(null);
    }
  };

  if (checking) {
    return <FullScreenSpinner />;
  }

  return (
    <FormProvider {...methods}>
      <AuthShell
        title="Sign in"
        icon={LogIn}
        description="Use your account email. New here? We'll help you create an account."
      >
        {notice && <AuthNotice type={notice.type}>{notice.message}</AuthNotice>}

        <form
          onSubmit={(event) => {
            event.preventDefault();
            void continueWithEmail();
          }}
        >
          {/* Same look as the app: field and action in one card. */}
          <SettingsGroup title="Email">
            <SettingsInputItem
              icon={<Mail size={16} />}
              type="email"
              autoComplete="email"
              autoFocus
              placeholder="you@example.com"
              aria-label="Email"
              invalid={Boolean(errors.email)}
              {...register("email", {
                required: "Enter your email.",
                pattern: {
                  value: EMAIL_PATTERN,
                  message: "Enter a valid email address.",
                },
              })}
            />
            <PageActions
              saveLabel="Continue"
              onSave={() => void continueWithEmail()}
              saving={busy === "lookup" || busy === "login"}
              canSave={Boolean(typedEmail.trim())}
            />
          </SettingsGroup>
          <FieldError message={errors.email?.message} />
        </form>
      </AuthShell>

      {/* Known email: password (or emailed code). */}
      <PasswordModal
        isOpen={passwordFor !== null}
        onOpenChange={(open) => {
          if (!open) setPasswordFor(null);
        }}
        subtitleAccount={passwordFor ?? undefined}
        contactOptions={contactOptions}
        purpose="VERIFY_LOGIN"
        onVerifySuccess={(_method, token) => signIn(token)}
        onSwitchAccount={() => setPasswordFor(null)}
      />

      {/* Unknown email (or no password yet): create account. */}
      <AlertDialog.Root
        open={setupPrompt !== null}
        onOpenChange={(open) => {
          if (!open && busy !== "setup") setSetupPrompt(null);
        }}
      >
        <AlertDialog.Content maxWidth="420px">
          <DialogHeader
            icon={MailPlus}
            closeDisabled={busy === "setup"}
            title={
              setupPrompt?.hasAccount
                ? "Finish setting up your account"
                : "No account for this email"
            }
            description={setupPrompt?.hasAccount ? (
              <>
                <strong>{setupPrompt?.email}</strong> has an account without a
                password yet. We&apos;ll email you a link to set one.
              </>
            ) : (
              <>
                There&apos;s no account for <strong>{setupPrompt?.email}</strong>.
                We&apos;ll email you a link to set your password; then you can
                create your chat profile.
              </>
            )}
          />

          <Box mt="5" className="text-left">
            <SettingsGroup>
              <SettingsItem
                icon={<Send size={16} />}
                label={setupPrompt?.hasAccount ? "Send setup link" : "Create account"}
                chevron={false}
                loading={busy === "setup"}
                onClick={() => void sendSetupLink()}
              />
            </SettingsGroup>
          </Box>
        </AlertDialog.Content>
      </AlertDialog.Root>
    </FormProvider>
  );
};

export default MultiStepLogin;
