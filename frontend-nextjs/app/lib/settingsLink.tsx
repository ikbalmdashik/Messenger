"use client";

import React from "react";

import Link from "next/link";

import Routes from "@/app/routes/routes";

/** sessionStorage key: section to open on arrival. */
export const SETTINGS_OPEN_TAB_KEY = "settings:open-tab";

/** sessionStorage key: page or dialog to open in that section (e.g. "edit-phone"). */
export const SETTINGS_OPEN_ITEM_KEY = "settings:open-item";

/**
 * Full page load into Settings on one section, and
 * optionally one of its pages / dialogs. Use after
 * switching profile, so the whole app reloads as it.
 */
export const openSettingsAt = (tab: string, item?: string) => {
  try {
    sessionStorage.setItem(SETTINGS_OPEN_TAB_KEY, tab);
    if (item) sessionStorage.setItem(SETTINGS_OPEN_ITEM_KEY, item);
  } catch {
    // Storage blocked: Settings opens on its home.
  }

  window.location.assign(Routes.Settings);
};

type SettingsLinkProps = Omit<
  React.AnchorHTMLAttributes<HTMLAnchorElement>,
  "href"
> & {
  tab: string;
};

/**
 * Link to one Settings section without putting it in
 * the URL: the section is handed over through
 * sessionStorage and the address bar stays clean.
 * Forwards props/ref so it works inside `asChild`.
 */
const SettingsLink = React.forwardRef<HTMLAnchorElement, SettingsLinkProps>(
  ({ tab, onClick, ...rest }, ref) => (
    <Link
      {...rest}
      ref={ref}
      href={Routes.Settings}
      onClick={(event) => {
        try {
          sessionStorage.setItem(SETTINGS_OPEN_TAB_KEY, tab);
        } catch {
          // Storage blocked: Settings opens on its home.
        }

        onClick?.(event);
      }}
    />
  ),
);

SettingsLink.displayName = "SettingsLink";

export default SettingsLink;
