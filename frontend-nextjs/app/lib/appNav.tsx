"use client";

import { useEffect } from "react";

import { usePathname } from "next/navigation";

/*
 * Pages visited in this tab without a full reload.
 * Lets a page tell "the user came here from another
 * page of the app" (so Back can return there) from
 * "opened directly" (so Back has to go somewhere).
 */
const visited = new Set<string>();

/** Mounted once in the root layout. */
export const NavTracker = () => {
  const pathname = usePathname();

  useEffect(() => {
    if (pathname) {
      visited.add(pathname);
    }
  }, [pathname]);

  return null;
};

/** True if another app page was open before this one. */
export const cameFromAnotherPage = (currentPath: string) =>
  [...visited].some((path) => path !== currentPath);
