"use client";

import {
  useEffect,
  useState,
  useCallback,
  useRef,
} from "react";

import axios from "axios";

import ChatSidebar, {
  ConversationMeta,
} from "./sidebar/sidebar";
import GroupPanel from "./group/GroupPanel";
import useVerification from "../settings/useVerification";
import useConfirm from "../shared/useConfirm";
import {
  getErrorMessage,
  PENDING_CONVERSATION_KEY,
} from "@/app/lib/apiError";
import { toast } from "sonner";
import { GroupDetails } from "@/app/routes/api";
import Middlebar from "./middlebar/middlebar";
import Rightbar from "./rightbar/rightbar";

import API_ENDPOINTS, {
  GetUserByTokenResponse,
} from "@/app/routes/api";

import FullScreenSpinner from "../spinner";
import AuthRequired from "../shared/AuthRequired";
import NoProfileScreen from "./NoProfileScreen";
import AuthShell, { AuthNotice } from "../auth/AuthShell";
import { SettingsGroup, SettingsItem } from "../settings/ui";

import {
  Button,
  Flex,
  Text,
  Box,
  Badge,
  Callout,
} from "@radix-ui/themes";

import { useRouter } from "next/navigation";

import Routes from "@/app/routes/routes";
import useIsDesktop from "@/app/lib/useIsDesktop";

import {
  Mail,
  ShieldAlert,
  RefreshCw,
  Send,
  ArrowLeftRight,
  CheckCircle2,
  AlertCircle,
  ArrowLeft,
  MessageCircle,
} from "lucide-react";


/* ============================================================
   TYPES
============================================================ */

export interface ConversationUser {
  userId: number;
  isDeactivated?: boolean;
  fullName?: string;
  email?: string;
  publicId?: string;
  isEmailVerified?: boolean;
}

export interface SelectedConversation {
  conversationId: number;
  type?: "DIRECT" | "GROUP";
  name?: string | null;
  otherUser?: ConversationUser | null;
}


/* ============================================================
   NAVIGATION (history.state, URL stays /chat)
   Each screen is a step, like Settings: Back closes
   the profile, then the chat. Coming back from
   another page re-opens the chat you had open.
============================================================ */

type ChatView = "list" | "chat" | "profile";

interface ChatHistoryState {
  chatConversationId?: number | null;
  chatView?: ChatView;
  /** This entry was pushed by the chat page. */
  chatPushed?: boolean;
}

const readChatState = (): ChatHistoryState =>
  (window.history.state ?? {}) as ChatHistoryState;

const pushChatState = (changes: ChatHistoryState) =>
  window.history.pushState(
    { ...window.history.state, ...changes, chatPushed: true },
    "",
    window.location.pathname,
  );

const replaceChatState = (changes: ChatHistoryState) =>
  window.history.replaceState(
    { ...window.history.state, ...changes },
    "",
    window.location.pathname,
  );

const isPhoneLayout = () =>
  !window.matchMedia("(min-width: 768px)").matches;

/* ============================================================
   COMPONENT
============================================================ */

const ChatComponent = () => {

  /* ==========================================================
     AUTHENTICATION
  ========================================================== */

  /** Layout for this screen (null until known). */
  const isDesktop = useIsDesktop();

  /**
   * The chat list finished its first load. Until then
   * a full-screen spinner covers the page.
   */
  const [appReady, setAppReady] = useState(false);

  const handleSidebarReady = useCallback(
    () => setAppReady(true),
    [],
  );

  // Never hang on the spinner (e.g. a slow network).
  useEffect(() => {
    const timer = setTimeout(() => setAppReady(true), 8000);

    return () => clearTimeout(timer);
  }, []);

  /** Signed in, but the account has no chat profile yet. */
  const [noProfileEmail, setNoProfileEmail] = useState<string | null>(null);

  const [isCheckingAuth, setIsCheckingAuth] =
    useState(true);

  const [isAuthenticated, setIsAuthenticated] =
    useState(false);

  const [senderId, setSenderId] =
    useState<number | null>(null);


  /* ==========================================================
     EMAIL VERIFICATION
  ========================================================== */

  const [isEmailVerified, setIsEmailVerified] =
    useState<boolean | null>(null);

  const [userEmail, setUserEmail] =
    useState("");

  const [resendLoading, setResendLoading] =
    useState(false);

  const [resendCooldown, setResendCooldown] =
    useState(0);

  const [verificationMessage, setVerificationMessage] =
    useState<{
      type: "success" | "error";
      message: string;
    } | null>(null);


  /* ==========================================================
     SELECTED CONVERSATION
  ========================================================== */

  const [conversationId, setConversationId] =
    useState<number | null>(null);

  const [conversationUser, setConversationUser] =
    useState<ConversationUser | null>(null);

  const [conversationMeta, setConversationMeta] =
    useState<ConversationMeta>({
      type: "DIRECT",
    });

  /**
   * Shared by the chat view (header, sender
   * names, permissions) and the group panel.
   */
  const [groupDetails, setGroupDetails] =
    useState<GroupDetails | null>(null);

  const isGroup =
    conversationMeta.type === "GROUP";

  const handleGroupChange = useCallback(
    (group: GroupDetails) => {
      setGroupDetails((current) =>
        current === null ||
        current.conversationId ===
          group.conversationId
          ? group
          : current,
      );

      setConversationMeta((meta) =>
        meta.type === "GROUP"
          ? { ...meta, name: group.name }
          : meta,
      );
    },
    [],
  );

  const handleConversationRemoved =
    useCallback(
      (removedId: number) => {
        if (conversationId !== removedId) {
          return;
        }

        setConversationId(null);
        setConversationUser(null);
        setConversationMeta({ type: "DIRECT" });
        setGroupDetails(null);
        setShowChatMobile(false);
        setShowMobileProfile(false);

        replaceChatState({
          chatConversationId: null,
          chatView: "list",
        });
      },
      [conversationId],
    );


  /* ==========================================================
     MOBILE
  ========================================================== */

  const [showChatMobile, setShowChatMobile] =
    useState(false);

  const [showMobileProfile, setShowMobileProfile] =
    useState(false);

  /** Conversation being re-opened from history. */
  const restoringIdRef = useRef<number | null>(null);

  useEffect(() => {
    // Back from Settings / a profile, or a reload:
    // ask the sidebar to re-open the last chat.
    const { chatConversationId } = readChatState();

    if (chatConversationId) {
      restoringIdRef.current = chatConversationId;

      try {
        sessionStorage.setItem(
          PENDING_CONVERSATION_KEY,
          String(chatConversationId),
        );
      } catch {
        restoringIdRef.current = null;
      }
    }

    const handlePop = (event: PopStateEvent) => {
      const view = ((event.state ?? {}) as ChatHistoryState).chatView;

      setShowChatMobile(view === "chat" || view === "profile");
      setShowMobileProfile(view === "profile");
    };

    window.addEventListener("popstate", handlePop);

    return () => window.removeEventListener("popstate", handlePop);
  }, []);

  /** Mobile back from the chat to the list. */
  const closeMobileChat = () => {
    if (readChatState().chatPushed && readChatState().chatView === "chat") {
      window.history.back();
      return;
    }

    replaceChatState({ chatView: "list" });
    setShowChatMobile(false);
    setShowMobileProfile(false);
  };

  /** Mobile back from the profile to the chat. */
  const closeMobileProfile = () => {
    if (readChatState().chatPushed && readChatState().chatView === "profile") {
      window.history.back();
      return;
    }

    replaceChatState({ chatView: "chat" });
    setShowMobileProfile(false);
  };


  /* ==========================================================
     DESKTOP PANEL RESIZING
  ========================================================== */

  const [dragging, setDragging] =
    useState<"left" | "right" | null>(null);

  const [sidebarWidth, setSidebarWidth] =
    useState(25);

  const [middleWidth, setMiddleWidth] =
    useState(50);

  const [rightWidth, setRightWidth] =
    useState(25);

  /**
   * Desktop: details panel shown or hidden from the
   * chat header. Remembered per browser.
   */
  const [rightbarOpen, setRightbarOpen] =
    useState(true);

  useEffect(() => {
    try {
      if (localStorage.getItem("chat.rightbarOpen") === "0") {
        setRightbarOpen(false);
      }
    } catch {
      // Storage unavailable: default to open.
    }
  }, []);

  const toggleRightbar = useCallback(() => {
    setRightbarOpen((open) => {
      try {
        localStorage.setItem("chat.rightbarOpen", open ? "0" : "1");
      } catch {
        // Not remembered; still toggles.
      }

      return !open;
    });
  }, []);


  const router = useRouter();

  /* ==========================================================
     DEACTIVATED ACCOUNT
  ========================================================== */

  const [selfDeactivated, setSelfDeactivated] =
    useState(false);

  const [activating, setActivating] =
    useState(false);

  const { verify, verificationModal } =
    useVerification(userEmail);

  const { confirm, confirmDialog } =
    useConfirm();

  const handleActivate = useCallback(async () => {
    const ok = await confirm({
      title: "Activate your profile?",
      changes: [
        { label: "Profile status", from: "Deactivated", to: "Active" },
      ],
      consequences: [
        "Your profile appears in search and on profile pages again.",
        "You can send and receive messages again.",
      ],
      confirmLabel: "Continue",
    });

    if (!ok) {
      return;
    }

    const verificationToken = await verify();

    if (!verificationToken) {
      return;
    }

    try {
      setActivating(true);

      await axios.post(
        API_ENDPOINTS.ReactivateMyAccount,
        { verificationToken },
        { withCredentials: true },
      );

      setSelfDeactivated(false);
      toast.success("Your profile is active again.");
    } catch (error) {
      toast.error(
        getErrorMessage(error, "Couldn't activate your profile."),
      );
    } finally {
      setActivating(false);
    }
  }, [confirm, verify]);


  /* ==========================================================
     GET CURRENT USER
  ========================================================== */

  useEffect(() => {
    let mounted = true;

    const getUserData = async () => {
      try {
        setIsCheckingAuth(true);

        const response =
          await axios.post<GetUserByTokenResponse>(
            API_ENDPOINTS.GetUserByToken,
            {},
            {
              withCredentials: true,
            }
          );

        if (!mounted) {
          return;
        }

        const user = response.data;

        /* -----------------------------------------------
           SIGNED IN, NO CHAT PROFILE YET
        ------------------------------------------------ */

        if (user?.accountId && user.needsProfile) {
          // Stay here: the page offers to create / add one.
          setNoProfileEmail(user.email || "");
          return;
        }

        /* -----------------------------------------------
           NOT AUTHENTICATED
        ------------------------------------------------ */

        if (
          user?.userId === undefined ||
          user?.userId === null
        ) {
          setSenderId(null);
          setIsAuthenticated(false);
          setIsEmailVerified(null);
          setUserEmail("");

          return;
        }

        /* -----------------------------------------------
           AUTHENTICATED USER ID
        ------------------------------------------------ */

        const authenticatedUserId =
          Number(user.userId);

        if (!Number.isFinite(authenticatedUserId)) {
          setSenderId(null);
          setIsAuthenticated(false);
          setIsEmailVerified(null);
          setUserEmail("");

          return;
        }

        /* -----------------------------------------------
           AUTHENTICATED
        ------------------------------------------------ */

        setSenderId(authenticatedUserId);
        setIsAuthenticated(true);

        /* -----------------------------------------------
           EMAIL
        ------------------------------------------------ */

        setUserEmail(user.email || "");

        setSelfDeactivated(user.isDeactivated === true);

        /* -----------------------------------------------
           EMAIL VERIFICATION
        ------------------------------------------------ */

        setIsEmailVerified(
          user.isEmailVerified === true
        );

      } catch (error) {
        if (!mounted) {
          return;
        }

        console.log(
          "Authentication failed:",
          error
        );

        setSenderId(null);
        setIsAuthenticated(false);
        setIsEmailVerified(null);
        setUserEmail("");

      } finally {
        if (mounted) {
          setIsCheckingAuth(false);
        }
      }
    };

    getUserData();

    return () => {
      mounted = false;
    };
  }, []);


  /* ==========================================================
     CROSS-TAB EMAIL VERIFICATION SYNC
  ========================================================== */

  useEffect(() => {

    const channel =
      new BroadcastChannel(
        "verify_channel"
      );

    const handleMessage =
      (
        event: MessageEvent
      ) => {

        if (
          event.data?.type ===
          "VERIFIED"
        ) {

          setIsEmailVerified(true);

        }

      };


    channel.addEventListener(
      "message",
      handleMessage
    );


    return () => {

      channel.removeEventListener(
        "message",
        handleMessage
      );

      channel.close();

    };

  }, []);


  /* ==========================================================
     RESEND VERIFICATION EMAIL
  ========================================================== */

  const handleSendVerification =
    useCallback(
      async () => {

        if (
          resendCooldown > 0
        ) {
          return;
        }


        if (!userEmail) {

          setVerificationMessage({
            type: "error",
            message:
              "Email address is missing.",
          });

          return;
        }


        try {

          setResendLoading(true);

          setVerificationMessage(
            null
          );


          await axios.post(
            API_ENDPOINTS.SendEmailVerificationLink,
            {
              email: userEmail,
              type: "VERIFY_EMAIL",
            },
            {
              withCredentials: true,
            }
          );


          setResendCooldown(60);


          setVerificationMessage({
            type: "success",
            message:
              `Verification link successfully sent to ${userEmail}. Please check your inbox.`,
          });

        } catch (error) {

          console.error(
            "Verification email error:",
            error
          );


          setVerificationMessage({
            type: "error",
            message:
              "Failed to send verification link. Please try again.",
          });

        } finally {

          setResendLoading(false);

        }

      },
      [
        resendCooldown,
        userEmail,
      ]
    );


  /* ==========================================================
     RESEND COOLDOWN
  ========================================================== */

  useEffect(() => {

    if (
      resendCooldown <= 0
    ) {
      return;
    }


    const timer =
      setInterval(() => {

        setResendCooldown(
          (previous) =>
            Math.max(
              previous - 1,
              0
            )
        );

      }, 1000);


    return () =>
      clearInterval(timer);

  }, [
    resendCooldown,
  ]);


  /* ==========================================================
     RESIZE PANELS
  ========================================================== */

  useEffect(() => {

    const handleMove =
      (
        event: MouseEvent
      ) => {

        if (!dragging) {
          return;
        }


        const totalWidth =
          window.innerWidth;

        const percent =
          (
            event.clientX /
            totalWidth
          ) * 100;


        /* -----------------------------------------------
           LEFT RESIZER
        ------------------------------------------------ */

        if (
          dragging === "left"
        ) {

          const newSidebar =
            Math.min(
              Math.max(
                percent,
                20
              ),
              60
            );


          const remaining =
            100 -
            newSidebar;


          const newMiddle =
            Math.max(
              remaining -
              rightWidth,
              20
            );


          setSidebarWidth(
            newSidebar
          );

          setMiddleWidth(
            newMiddle
          );

        }


        /* -----------------------------------------------
           RIGHT RESIZER
        ------------------------------------------------ */

        if (
          dragging === "right"
        ) {

          const newRight =
            Math.min(
              Math.max(
                100 -
                percent,
                20
              ),
              60
            );


          const remaining =
            100 -
            newRight;


          const newMiddle =
            Math.max(
              remaining -
              sidebarWidth,
              20
            );


          setRightWidth(
            newRight
          );

          setMiddleWidth(
            newMiddle
          );

        }

      };


    const handleStop =
      () => {
        setDragging(null);
      };


    window.addEventListener(
      "mousemove",
      handleMove
    );

    window.addEventListener(
      "mouseup",
      handleStop
    );


    return () => {

      window.removeEventListener(
        "mousemove",
        handleMove
      );

      window.removeEventListener(
        "mouseup",
        handleStop
      );

    };

  }, [
    dragging,
    sidebarWidth,
    rightWidth,
  ]);


  /* ==========================================================
     SELECT CONVERSATION
  ========================================================== */

  const handleSelect = (
    selectedConversationId: number,
    selectedUser:
      ConversationUser | null,
    meta?: ConversationMeta,
  ) => {

    if (
      !Number.isFinite(
        selectedConversationId
      )
    ) {
      return;
    }


    setConversationId(
      selectedConversationId
    );


    setConversationUser(
      selectedUser
    );

    setConversationMeta(
      meta ?? { type: "DIRECT" }
    );

    if (
      selectedConversationId !==
      conversationId
    ) {
      setGroupDetails(null);
    }


    /* -----------------------------------------------
       HISTORY + MOBILE
    ------------------------------------------------ */

    const restoring =
      restoringIdRef.current === selectedConversationId;

    restoringIdRef.current = null;

    if (restoring) {
      // Re-opened from history: keep that screen.
      const view = readChatState().chatView;

      setShowChatMobile(view === "chat" || view === "profile");
      setShowMobileProfile(view === "profile");
      return;
    }

    if (isPhoneLayout()) {
      // A new screen: Back returns to the list.
      if (readChatState().chatView === "chat") {
        replaceChatState({
          chatConversationId: selectedConversationId,
        });
      } else {
        pushChatState({
          chatConversationId: selectedConversationId,
          chatView: "chat",
        });
      }
    } else {
      replaceChatState({
        chatConversationId: selectedConversationId,
        chatView: "chat",
      });
    }

    setShowChatMobile(true);

    setShowMobileProfile(false);

  };


  /* ==========================================================
     MOBILE PROFILE
  ========================================================== */

  const handleOpenMobileProfile =
    () => {

      if (
        conversationUser !==
          null ||
        isGroup
      ) {

        pushChatState({ chatView: "profile" });

        setShowMobileProfile(
          true
        );

      }

    };


  /* ==========================================================
     AUTH LOADING
  ========================================================== */

  if (
    isCheckingAuth
  ) {

    return (
      <FullScreenSpinner />
    );

  }


  /* ==========================================================
     NO CHAT PROFILE YET
  ========================================================== */

  if (noProfileEmail !== null) {
    return <NoProfileScreen email={noProfileEmail} />;
  }

  /* ==========================================================
     AUTH FAILED
  ========================================================== */

  if (
    !isAuthenticated ||
    senderId === null
  ) {

    return (
      <AuthRequired what="the chat" />
    );

  }


  /* ==========================================================
     EMAIL NOT VERIFIED
  ========================================================== */

  if (
    isEmailVerified === false
  ) {

    // Same card and rows as the sign-in pages.
    return (
      <AuthShell
        title="Confirm your email"
        icon={ShieldAlert}
        tone="warning"
        description="Your account needs email confirmation before you can use Messenger."
      >
        {verificationMessage && (
          <AuthNotice type={verificationMessage.type === "success" ? "success" : "error"}>
            {verificationMessage.message}
          </AuthNotice>
        )}

        <Flex direction="column" gap="4">
          <SettingsGroup title="Your account">
            <SettingsItem
              icon={<Mail size={16} />}
              label={userEmail}
              trailing={
                <Badge color="amber" variant="soft" radius="full">
                  Pending
                </Badge>
              }
            />
            <SettingsItem
              icon={
                resendCooldown > 0 ? (
                  <RefreshCw size={16} className="animate-spin" />
                ) : (
                  <Send size={16} />
                )
              }
              label={
                resendCooldown > 0
                  ? `Resend in ${resendCooldown}s`
                  : "Send verification link"
              }
              chevron={false}
              loading={resendLoading}
              disabled={resendCooldown > 0 || resendLoading}
              onClick={handleSendVerification}
            />
          </SettingsGroup>

          <SettingsGroup>
            <SettingsItem
              icon={<ArrowLeftRight size={16} />}
              label="Use a different account"
              chevron={false}
              onClick={async () => {
                try {
                  await axios.post(
                    API_ENDPOINTS.Logout,
                    {},
                    { withCredentials: true },
                  );
                } catch (error) {
                  console.error("Logout failed:", error);
                } finally {
                  router.push(Routes.Login);
                }
              }}
            />
          </SettingsGroup>
        </Flex>
      </AuthShell>
    );

  }


  /* ==========================================================
     CHAT APPLICATION
  ========================================================== */

  return (
    <div className="flex h-[100dvh] flex-col overflow-hidden transition-colors">

      {/* ====================================================
          DEACTIVATED BANNER
      ==================================================== */}

      {selfDeactivated && (
        <Flex
          align="center"
          justify="center"
          gap="3"
          wrap="wrap"
          px="4"
          py="2"
          className="shrink-0 border-b border-amber-500/30 bg-amber-500/10"
        >
          <Text size="2">
            Your profile is deactivated. You can read chats but
            can&apos;t send messages.
          </Text>

          <Button
            size="1"
            onClick={() => void handleActivate()}
            loading={activating}
          >
            Activate
          </Button>
        </Flex>
      )}

      {confirmDialog}
      {verificationModal}

      {/* Whole app loading: covers the page until the
          chat list has loaded, so it appears at once. */}
      {(!appReady || isDesktop === null) && (
        <FullScreenSpinner opaque label="Loading your chats…" />
      )}

      {/* ====================================================
          MOBILE
      ==================================================== */}

      {/* Only the layout for this screen is mounted:
          one chat list and one socket, not two. */}
      {isDesktop === false && (
      <div className="min-h-0 flex-1 relative">

        {/* -----------------------------------------------
            SIDEBAR
        ------------------------------------------------ */}

        {!showChatMobile && (

          <ChatSidebar
            senderId={
              senderId
            }
            onSelect={
              handleSelect
            }
            onConversationRemoved={
              handleConversationRemoved
            }
            onReady={handleSidebarReady}
            // Phone: the list is its own screen, so
            // nothing stays highlighted on it.
            activeConversationId={null}
          />

        )}


        {/* -----------------------------------------------
            MIDDLEBAR
        ------------------------------------------------ */}

        {showChatMobile &&
          !showMobileProfile && (

            <Middlebar
              senderId={
                senderId
              }
              conversationId={
                conversationId
              }
              conversationUser={
                conversationUser
              }
              conversationType={
                conversationMeta.type
              }
              conversationName={
                conversationMeta.name ?? null
              }
              group={groupDetails}
              onGroupChange={
                handleGroupChange
              }
              selfDeactivated={selfDeactivated}
              onBack={closeMobileChat}
              onOpenProfile={
                handleOpenMobileProfile
              }
            />

          )}


        {/* -----------------------------------------------
            RIGHTBAR
        ------------------------------------------------ */}

        {showChatMobile &&
          showMobileProfile && (

            isGroup ? (
              <GroupPanel
                group={groupDetails}
                currentUserId={senderId}
                onGroupChange={
                  handleGroupChange
                }
                onLeft={() =>
                  handleConversationRemoved(
                    conversationId ?? -1
                  )
                }
                onBack={closeMobileProfile}
              />
            ) : (
            <Rightbar
              receiverId={
                conversationUser?.userId ??
                null
              }
              publicId={
                conversationUser?.publicId ??
                null
              }
              conversationId={conversationId}
              onBack={closeMobileProfile}
            />
            )

          )}

      </div>
      )}


      {/* ====================================================
          DESKTOP
      ==================================================== */}

      {isDesktop === true && (
      // Three cards with gutters; the gutters are the resizers.
      <div className="flex min-h-0 flex-1 w-full overflow-hidden p-3">

        {/* ==================================================
            SIDEBAR
        ================================================== */}

        <div
          // shrink-0 + min-w-0 + overflow-hidden: the
          // width only changes with the resizer, never
          // with long message previews.
          // shrink (not shrink-0) so the gutters and padding
          // fit; min-w-0 keeps long previews from resizing it.
          className="app-card app-card-page h-full min-h-0 min-w-0 shrink flex flex-col"
          style={{
            width:
              `${sidebarWidth}%`,
          }}
        >

          <ChatSidebar
            senderId={
              senderId
            }
            onSelect={
              handleSelect
            }
            onConversationRemoved={
              handleConversationRemoved
            }
            onReady={handleSidebarReady}
            activeConversationId={
              conversationId
            }
          />

        </div>


        {/* ==================================================
            LEFT RESIZER
        ================================================== */}

        <div
          onMouseDown={() => {
            setDragging(
              "left"
            );
          }}
          role="separator"
          aria-orientation="vertical"
          data-dragging={dragging === "left"}
          className="panel-resizer"
        />


        {/* ==================================================
            MIDDLEBAR
        ================================================== */}

        <div
          className="app-card app-card-page h-full min-h-0 min-w-0 shrink flex flex-col"
          style={{
            // Closed rightbar: the chat takes its space.
            width:
              `${rightbarOpen ? middleWidth : middleWidth + rightWidth}%`,
          }}
        >

          <Middlebar
            senderId={
              senderId
            }
            conversationId={
              conversationId
            }
            conversationUser={
              conversationUser
            }
            conversationType={
              conversationMeta.type
            }
            conversationName={
              conversationMeta.name ?? null
            }
            group={groupDetails}
            onGroupChange={
              handleGroupChange
            }
            selfDeactivated={selfDeactivated}
            rightbarOpen={rightbarOpen}
            onToggleRightbar={toggleRightbar}
          />

        </div>


        {/* ==================================================
            RIGHT RESIZER
        ================================================== */}

        {rightbarOpen && (<>
        <div
          onMouseDown={() => {
            setDragging(
              "right"
            );
          }}
          role="separator"
          aria-orientation="vertical"
          data-dragging={dragging === "right"}
          className="panel-resizer"
        />


        {/* ==================================================
            RIGHTBAR
        ================================================== */}

        <div
          className="app-card app-card-page h-full min-h-0 min-w-0 shrink flex flex-col"
          style={{
            width:
              `${rightWidth}%`,
          }}
        >

          {isGroup ? (
            <GroupPanel
              group={groupDetails}
              currentUserId={senderId}
              onGroupChange={
                handleGroupChange
              }
              onLeft={() =>
                handleConversationRemoved(
                  conversationId ?? -1
                )
              }
            />
          ) : (
            <Rightbar
              receiverId={
                conversationUser?.userId ??
                null
              }
              publicId={
                conversationUser?.publicId ??
                null
              }
              conversationId={conversationId}
            />
          )}

        </div>
        </>)}

      </div>
      )}

    </div>
  );
};


export default ChatComponent;