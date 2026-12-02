"use client";

import React from "react";

import { House, LockKeyhole, LogIn } from "lucide-react";

import Routes from "@/app/routes/routes";
import AuthShell from "../auth/AuthShell";
import { SettingsGroup, SettingsItem } from "../settings/ui";

interface AuthRequiredProps {
  /** e.g. "the chat", "settings" */
  what?: string;
}

/**
 * Shown by signed-in-only pages when there is no
 * valid session (logged out, revoked, or reached
 * again with the browser's Back button). Same card
 * and rows as the sign-in and 404 pages.
 */
const AuthRequired: React.FC<AuthRequiredProps> = ({ what = "this page" }) => (
  <AuthShell
    title="Authentication required"
    icon={LockKeyhole}
    description={`You're signed out. Log in to open ${what}.`}
  >
    <SettingsGroup title="Where to?">
      <SettingsItem
        icon={<LogIn size={16} />}
        label="Log in"
        href={Routes.Login}
      />
      <SettingsItem
        icon={<House size={16} />}
        label="Go to home"
        href={Routes.LandingPage}
      />
    </SettingsGroup>
  </AuthShell>
);

export default AuthRequired;
