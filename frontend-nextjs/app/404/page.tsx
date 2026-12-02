"use client";

import React from "react";

import { Text } from "@radix-ui/themes";
import { FileQuestion, House, MessageCircle } from "lucide-react";

import Routes from "@/app/routes/routes";
import AuthShell from "@/app/components/auth/AuthShell";
import { SettingsGroup, SettingsItem } from "@/app/components/settings/ui";

/** Unknown page: same card and rows as the sign-in pages. */
const NotFoundPage: React.FC = () => (
  <AuthShell
    title="Page not found"
    icon={FileQuestion}
    description="The page you're looking for doesn't exist or has been moved."
  >
    <SettingsGroup title="Where to?">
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
      Check the address and try again.
    </Text>
  </AuthShell>
);

export default NotFoundPage;
