"use client";

import { useEffect, useState } from "react";

import axios from "axios";
import { useRouter } from "next/navigation";

import API_ENDPOINTS, { GetUserByTokenResponse } from "@/app/routes/api";
import Routes from "@/app/routes/routes";

/**
 * Pages for signed-out visitors (landing):
 * a signed-in user goes straight to the chat page.
 *
 * Returns true while still checking, so the page can
 * avoid flashing its content first.
 */
const useRedirectIfSignedIn = () => {
  const router = useRouter();
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    let mounted = true;

    axios
      .post<GetUserByTokenResponse>(
        API_ENDPOINTS.GetUserByToken,
        {},
        { withCredentials: true },
      )
      .then((response) => {
        if (!mounted) return;

        if (response.data?.accountId) {
          // No chat profile yet? The chat page offers to create one.
          router.replace(Routes.Chat);
          return; // keep "checking" while leaving
        }

        setChecking(false);
      })
      .catch(() => {
        // No session: stay here.
        if (mounted) setChecking(false);
      });

    return () => {
      mounted = false;
    };
  }, [router]);

  return checking;
};

export default useRedirectIfSignedIn;
