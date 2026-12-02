
const defaultURL =
  process.env.NEXT_PUBLIC_DEFAULT_API_URL;

/**
 * ============================================================
 * COMMON API TYPES
 * ============================================================
 */

export interface ApiResponse {
  success: boolean;
  message?: string;
}

/**
 * ============================================================
 * AUTHENTICATION
 * ============================================================
 */



export interface ValidateUserRequest {
  email: string;
  otp: string;
  usedFor: string;
}

export interface ValidateUserResponse extends ApiResponse {
  token?: string;
}

export interface LoginRequest {
  token: string;
}

export interface LoginResponse extends ApiResponse {
  access_token?: string;
}

export type LogoutResponse = ApiResponse;

export interface SendEmailVerificationRequest {
  email: string;
  type: string;
}

export type SendEmailVerificationResponse = ApiResponse;

export interface SendPasswordResetLinkRequest {
  email: string;
}

export type SendPasswordResetLinkResponse = ApiResponse;

export interface SendOtpRequest {
  email?: string;
  phone?: string;
  usedFor: string;
}

export type SendOtpResponse = ApiResponse;

export interface UpdatePasswordRequest {
  token: string;
  password: string;
}

export type UpdatePasswordResponse = ApiResponse;

export interface ValidateLinkRequest {
  token: string;
}

export interface ValidateLinkResponse extends ApiResponse {
  action?: string;
}

/**
 * ============================================================
 * USER TYPES
 * ============================================================
 */

export interface UserResponse {
  userId: number;
  fullName: string;
  email: string;
  isDeactivated?: boolean;

  phone?: string;
  publicId?: string;
  role?: string;

  isEmailVerified?: boolean;

  profilePicture?: string | null;
  bio?: string | null;

  onlineStatus?: string;
}

/**
 * POST /auth/getUserByToken: the signed-in mail
 * account and the chat profile in use. userId is
 * null (needsProfile) until a chat profile exists.
 */
export interface GetUserByTokenResponse {
  accountId: number;
  /** Sign-in email of the mail account. */
  email: string;
  isEmailVerified: boolean;
  needsProfile: boolean;
  userId: number | null;
  fullName: string | null;
  phone: string | null;
  publicId: string | null;
  role: string | null;
  isDeactivated: boolean;
}

/* ---------- Mail account + chat profiles ---------- */

export interface LookupEmailResponse {
  email: string;
  exists: boolean;
  hasPassword: boolean;
}

export interface SignInResult {
  needsProfile: boolean;
  userId: number | null;
}

export interface MailAccount {
  accountId: number;
  email: string;
  isEmailVerified: boolean;
  hasPassword: boolean;
  profileCount: number;
  createdAt: string;
}

export interface ChatProfileSummary {
  userId: number;
  fullName: string;
  publicId: string;
  isDeactivated: boolean;
  isEmailVerified: boolean;
  /** Open in this browser. */
  isActive: boolean;
}

export interface TransferCode {
  code: string;
  expiresAt: string;
  profile: { userId: number; fullName: string; publicId: string };
}

export interface UsernameCheck {
  available: boolean;
  message: string | null;
}

export interface LinkInfo {
  valid: boolean;
  reason?: "notfound" | "expired";
  action?: "VERIFY_EMAIL" | "RESET_PASSWORD" | "CHANGE_EMAIL";
  email?: string | null;
}



export type GetAllUsersResponse = UserResponse[];

export type GetUserByIdResponse = UserResponse;

export interface UpdateUserRequest {
  fullName?: string;
  phone?: string;
  bio?: string;
  profilePicture?: string | null;
}

export interface UpdateUserResponse extends ApiResponse {
  user?: UserResponse;
}

export type DeleteUserResponse = ApiResponse;

/**
 * ============================================================
 * USER SEARCH
 * ============================================================
 */

export interface SearchUserByPublicIdRequest {
  publicId: string;
}

export interface SearchUserByPublicIdResponse {
  userId: number;
  fullName: string;
  publicId: string;

  isEmailVerified?: boolean;

  profilePicture?: string | null;

  bio?: string | null;
}

/**
 * GET USER BY PUBLIC ID
 *
 * Response returned by:
 * GET /auth/getUserByPublicId/:publicId
 */

export interface UserAddress {
  line1?: string;
  line2?: string;
  city?: string;
  state?: string;
  postalCode?: string;
  country?: string;
}

export interface UserEducation {
  institution: string;
  degree?: string;
  fieldOfStudy?: string;
  startYear?: number | null;
  endYear?: number | null;
  current?: boolean;
  description?: string;
}

export interface UserSocialLink {
  platform: string;
  url: string;
}

export interface UserContact {
  /** Public email shown on the profile (not the sign-in email). */
  email?: string;
  website?: string;
  socials?: UserSocialLink[];
}

export type ProfileVisibility =
  | "EVERYONE"
  | "CONTACTS"
  | "ONLY_ME";

export interface UserPrivacy {
  contact: ProfileVisibility;
  education: ProfileVisibility;
  location: ProfileVisibility;
}

export type GroupInviteLevel =
  | "EVERYONE"
  | "CONTACTS"
  | "NOBODY";

/**
 * EVERYONE: anyone you share a chat or group with.
 * DIRECT:   only people you have a 1:1 chat with.
 */
export type ActivityVisibility = "EVERYONE" | "DIRECT" | "NOBODY";

export interface UserActivityPrivacy {
  onlineStatus: ActivityVisibility;
  lastSeen: ActivityVisibility;
  readReceipts: boolean;
  typingIndicator: boolean;
}

export type ActivityKey = keyof UserActivityPrivacy;

/** Per person: true = show, false = hide, null = my default. */
export type ActivityOverride = Record<ActivityKey, boolean | null>;

export interface ActivityPersonResponse {
  override: ActivityOverride;
  defaults: UserActivityPrivacy;
}

export interface ActivityPerson extends ActivityOverride {
  userId: number;
  fullName: string;
  publicId: string;
}

export interface UserGroupSettings {
  defaults: {
    addMembers: "ALL" | "ADMINS";
    editInfo: "ALL" | "ADMINS";
    sendMessages: "ALL" | "ADMINS";
  };
  whoCanAddMe: GroupInviteLevel;
}

export interface ActiveSession {
  sessionId: number;
  deviceInfo: string;
  ipAddress: string;
  createdAt: string;
  lastActiveAt: string;
  expiresAt: string;
  isCurrent: boolean;
}

export interface BlockedUser {
  userId: number;
  fullName: string;
  publicId: string;
  blockedAt: string;
}

export interface BlockStatus {
  blockedByMe: boolean;
  blockedMe: boolean;
}

export interface IgnoredUser {
  userId: number;
  fullName: string;
  publicId: string;
  ignoredAt: string;
}

export interface IgnoreStatus {
  ignoredByMe: boolean;
  /** Unignore: messages moved into the chat. */
  released?: number;
}

/** A message held back because I ignore its sender. */
export interface IgnoredMessage {
  messageId: number;
  conversationId: number;
  senderId: number;
  senderName: string;
  senderPublicId: string | null;
  message: string;
  createdAt: string;
  editedAt?: string | null;
  isDeleted?: boolean;
}

export interface MyGroupSummary {
  conversationId: number;
  name: string;
  memberCount: number;
  myRole: "ADMIN" | "MEMBER";
  permissions: {
    addMembers: "ALL" | "ADMINS";
    editInfo: "ALL" | "ADMINS";
    sendMessages: "ALL" | "ADMINS";
  };
  usesDefaults: boolean;
}

export interface MyProfile {
  userId: number;
  accountId: number;
  fullName: string;
  email: string;
  phone: string;
  publicId: string;
  role: string;
  isEmailVerified: boolean;
  address: UserAddress | null;
  education: UserEducation[];
  contact: UserContact | null;
  privacy: UserPrivacy;
  groupSettings: UserGroupSettings;
  activityPrivacy: UserActivityPrivacy;
  isDeactivated: boolean;
}

export interface UpdateMyProfileRequest {
  verificationToken: string;
  fullName?: string;
  phone?: string;
  address?: UserAddress | null;
  education?: UserEducation[];
  contact?: UserContact | null;
  privacy?: UserPrivacy;
}

/**
 * Sections the viewer may not see are null and
 * flagged in `hidden`.
 */
export interface GetUserByPublicIdResponse {
  userId: number;
  fullName: string;
  publicId: string;
  role: string;
  isEmailVerified: boolean;
  isOwner: boolean;
  blockedByMe?: boolean;
  blockedMe?: boolean;
  ignoredByMe?: boolean;
  email: string | null;
  phone: string | null;
  contact: UserContact | null;
  location: {
    city: string | null;
    state: string | null;
    country: string | null;
  } | null;
  education: UserEducation[] | null;
  hidden: {
    contact: boolean;
    education: boolean;
    location: boolean;
  };
  privacy?: UserPrivacy;
}

/**
 * ============================================================
 * GROUP TYPES
 * ============================================================
 */

export type PermissionLevel = "ALL" | "ADMINS";

export interface GroupPermissions {
  addMembers: PermissionLevel;
  editInfo: PermissionLevel;
  sendMessages: PermissionLevel;
}

export type GroupRole = "ADMIN" | "MEMBER";

export interface GroupMember {
  userId: number;
  fullName: string;
  publicId: string;
  isEmailVerified: boolean;
  role: GroupRole;
  joinedAt: string;
  /** Can't send messages until then (null = not suspended). */
  suspendedUntil?: string | null;
}

/**
 * DIRECT chats: either side can suspend the
 * other from sending messages for a while.
 */
export interface DirectSuspensionStatus {
  conversationId: number;
  otherUserId: number;
  mySuspendedUntil: string | null;
  theirSuspendedUntil: string | null;
}

export interface GroupDetails {
  conversationId: number;
  type: "GROUP";
  name: string;
  description: string | null;
  createdById: number | null;
  createdAt: string;
  permissions: GroupPermissions;
  members: GroupMember[];
}

/**
 * ============================================================
 * CONVERSATION TYPES
 * ============================================================
 */

export type ConversationType = "DIRECT" | "GROUP";

/**
 * Basic user information associated with
 * a conversation.
 */

export interface ConversationUser {
  userId: number;
  fullName: string;

  email?: string;
  publicId?: string;

  isEmailVerified?: boolean;

  profilePicture?: string | null;
  bio?: string | null;
}

/**
 * Conversation returned to the frontend.
 *
 * For DIRECT conversations:
 * - userId represents the other participant.
 * - fullName/email/publicId/etc. represent
 *   the other participant.
 *
 * For GROUP conversations:
 * - name represents the group name.
 */

export interface ConversationResponse {
  conversationId: number;

  type: ConversationType;

  name?: string | null;

  userId?: number | null;

  fullName?: string;
  email?: string;
  publicId?: string;

  isEmailVerified?: boolean;

  profilePicture?: string | null;
  bio?: string | null;

  lastMessage?: string | null;
  lastMessageAt?: string | null;

  createdAt?: string;
  updatedAt?: string;
}

export type GetConversationsResponse = ConversationResponse[];

/**
 * Create/get a direct conversation.
 */

export interface CreateConversationRequest {
  userId: number;
}

export interface CreateConversationResponse {
  conversationId: number;

  type: ConversationType;

  /**
   * true  = newly created
   * false = existing conversation returned
   */

  isNew: boolean;
}

/**
 * ============================================================
 * CONVERSATION PARTICIPANTS
 * ============================================================
 */

export interface ConversationParticipantResponse {
  id: number;
  conversationId: number;
  userId: number;
}

export interface ConversationParticipantRequest {
  conversationId: number;
}

/**
 * ============================================================
 * CHAT MESSAGE TYPES
 * ============================================================
 */

export interface ChatMessageResponse {
  messageId: number;

  conversationId: number;

  senderId: number;

  message: string;

  status: string;

  createdAt: string;

  editedAt?: string | null;

  isDeleted?: boolean;

  replyTo?: {
    messageId: number;
    senderId: number;
    message: string;
    isDeleted: boolean;
  } | null;

  reactions?: {
    userId: number;
    emoji: string;
  }[];
}

/**
 * Request for:
 *
 * POST /chat/getConversation
 */

export interface GetConversationRequest {
  conversationId: number;

  limit?: number;

  offset?: number;
}

export type GetConversationResponse = ChatMessageResponse[];

/**
 * Request for:
 *
 * POST /chat/createChat
 */

export interface SendMessageRequest {
  conversationId: number;

  message: string;

  status: string;

  replyToMessageId?: number | null;
}

export interface SendMessageResponse {
  messageId: number;

  conversationId: number;

  senderId: number;

  message: string;

  status: string;

  createdAt: string;
}

/**
 * ============================================================
 * SOCKET.IO TYPES
 * ============================================================
 */

/**
 * Payload for:
 *
 * socket.emit("join_room", payload)
 */

export interface JoinConversationRoomRequest {
  conversationId: number;
}

/**
 * Payload for:
 *
 * socket.emit("leave_room", payload)
 */

export interface LeaveConversationRoomRequest {
  conversationId: number;
}

/**
 * Payload for:
 *
 * socket.emit("send_message", payload)
 *
 * IMPORTANT:
 * senderId is intentionally NOT included.
 *
 * The backend gets senderId from the authenticated
 * Socket.IO session:
 *
 * client.data.userId
 */

export interface SocketSendMessageRequest {
  conversationId: number;

  message: string;

  status: string;

  replyToMessageId?: number | null;
}

/**
 * Payload received from:
 *
 * socket.on("receive_message", ...)
 */

export type SocketReceiveMessageResponse = ChatMessageResponse;

/**
 * ============================================================
 * API ENDPOINTS
 * ============================================================
 */

const API_ENDPOINTS = {
  /**
   * ----------------------------------------------------------
   * Base
   * ----------------------------------------------------------
   */

  DefaultURL: defaultURL,

  /**
   * ----------------------------------------------------------
   * Authentication
   * ----------------------------------------------------------
   */

  LookupEmail:
    `${defaultURL}/auth/lookupEmail`,

  RequestSetup:
    `${defaultURL}/auth/requestSetup`,

  SetupInfo:
    `${defaultURL}/auth/setupInfo`,

  CompleteSetup:
    `${defaultURL}/auth/completeSetup`,

  ValidateUser:
    `${defaultURL}/auth/validateUser`,

  Login:
    `${defaultURL}/auth/login`,

  Logout:
    `${defaultURL}/auth/logout`,


  SendEmailVerificationLink:
    `${defaultURL}/auth/sendEmailVerifyLink`,

  ValidateLink:
    `${defaultURL}/auth/validateLink`,

  LinkInfo:
    `${defaultURL}/auth/linkInfo`,

  SendOtp:
    `${defaultURL}/auth/sendOtp`,


  UpdatePassword:
    `${defaultURL}/auth/resetPassword`,


  /**
   * ----------------------------------------------------------
   * Users
   * ----------------------------------------------------------
   */

  GetUserByToken:
    `${defaultURL}/auth/getUserByToken`,

  GetUserByPublicId:
    `${defaultURL}/auth/getUserByPublicId/`,

  SearchUserByPublicId:
    `${defaultURL}/auth/searchByPublicId`,



  MyProfile:
    `${defaultURL}/auth/myProfile`,

  UpdateMyProfile:
    `${defaultURL}/auth/updateMyProfile`,

  DeleteMyAccount:
    `${defaultURL}/auth/deleteMyAccount`,

  DeactivateMyAccount:
    `${defaultURL}/auth/deactivateMyAccount`,

  ReactivateMyAccount:
    `${defaultURL}/auth/reactivateMyAccount`,

  ResetAccount:
    `${defaultURL}/chat/account/reset`,

  Sessions:
    `${defaultURL}/auth/sessions`,

  RevokeSession:
    `${defaultURL}/auth/sessions/revoke`,

  RevokeOtherSessions:
    `${defaultURL}/auth/sessions/revokeOthers`,

  UpdateGroupSettings:
    `${defaultURL}/auth/updateGroupSettings`,

  /**
   * ----------------------------------------------------------
   * Blocking & deleting chats
   * ----------------------------------------------------------
   */

  BlockedUsers:
    `${defaultURL}/chat/blocks`,

  BlockStatus:
    `${defaultURL}/chat/blocks/status`,

  BlockUser:
    `${defaultURL}/chat/blocks/block`,

  UnblockUser:
    `${defaultURL}/chat/blocks/unblock`,

  ActivityPrivacy:
    `${defaultURL}/chat/privacy/activity`,

  UpdateActivityPrivacy:
    `${defaultURL}/chat/privacy/activity/update`,

  ActivityPeople:
    `${defaultURL}/chat/privacy/activity/people`,

  ActivityPerson:
    `${defaultURL}/chat/privacy/activity/person`,

  UpdateActivityPerson:
    `${defaultURL}/chat/privacy/activity/person/update`,

  IgnoredUsers:
    `${defaultURL}/chat/ignores`,

  IgnoreStatus:
    `${defaultURL}/chat/ignores/status`,

  IgnoreUser:
    `${defaultURL}/chat/ignores/ignore`,

  UnignoreUser:
    `${defaultURL}/chat/ignores/unignore`,

  IgnoredMessages:
    `${defaultURL}/chat/ignores/messages`,

  DeleteChat:
    `${defaultURL}/chat/conversations/delete`,

  SuspensionStatus:
    `${defaultURL}/chat/conversations/suspension`,

  SuspendDirect:
    `${defaultURL}/chat/conversations/suspend`,

  UnsuspendDirect:
    `${defaultURL}/chat/conversations/unsuspend`,


  MyGroups:
    `${defaultURL}/chat/groups/mine`,

  ApplyGroupDefaults:
    `${defaultURL}/chat/groups/applyDefaults`,

  /**
   * ----------------------------------------------------------
   * Mail account + chat profiles
   * ----------------------------------------------------------
   */

  Account:
    `${defaultURL}/auth/account`,

  ChangeEmail:
    `${defaultURL}/auth/account/changeEmail`,

  ChangePassword:
    `${defaultURL}/auth/account/changePassword`,

  Profiles:
    `${defaultURL}/auth/profiles`,

  CreateProfile:
    `${defaultURL}/auth/profiles/create`,

  SwitchProfile:
    `${defaultURL}/auth/profiles/switch`,

  StartTransfer:
    `${defaultURL}/auth/profiles/transfer/start`,

  CancelTransfer:
    `${defaultURL}/auth/profiles/transfer/cancel`,

  ClaimTransfer:
    `${defaultURL}/auth/profiles/transfer/claim`,

  CheckUsername:
    `${defaultURL}/auth/username/check`,

  SuggestUsername:
    `${defaultURL}/auth/username/suggest`,

  UpdateUsername:
    `${defaultURL}/auth/username/update`,

  /**
   * ----------------------------------------------------------
   * Groups
   * ----------------------------------------------------------
   */

  CreateGroup:
    `${defaultURL}/chat/groups`,

  GroupDetails:
    `${defaultURL}/chat/groups/details`,

  UpdateGroup:
    `${defaultURL}/chat/groups/update`,

  UpdateGroupPermissions:
    `${defaultURL}/chat/groups/permissions`,

  AddGroupMembers:
    `${defaultURL}/chat/groups/addMembers`,

  RemoveGroupMember:
    `${defaultURL}/chat/groups/removeMember`,

  RemoveGroupMembers:
    `${defaultURL}/chat/groups/removeMembers`,

  SuspendGroupMembers:
    `${defaultURL}/chat/groups/suspendMembers`,

  UnsuspendGroupMembers:
    `${defaultURL}/chat/groups/unsuspendMembers`,

  SetGroupRole:
    `${defaultURL}/chat/groups/setRole`,

  LeaveGroup:
    `${defaultURL}/chat/groups/leave`,

  /**
   * ----------------------------------------------------------
   * Conversations
   * ----------------------------------------------------------
   *
   * GET:
   *   /chat/conversations
   *
   * Returns conversations belonging to the
   * authenticated user.
   */

  GetConversations:
    `${defaultURL}/chat/conversations`,

  /**
   * POST:
   *   /chat/conversations
   *
   * Body:
   *   {
   *     userId: number
   *   }
   *
   * Creates a direct conversation or returns
   * the existing one.
   */

  CreateConversation:
    `${defaultURL}/chat/conversations`,

  /**
   * POST:
   *   /chat/getConversation
   *
   * Body:
   *   {
   *     conversationId: number
   *   }
   *
   * Returns messages belonging to the conversation.
   */

  GetConversation:
    `${defaultURL}/chat/getConversation`,

  /**
   * ----------------------------------------------------------
   * Messages
   * ----------------------------------------------------------
   *
   * HTTP fallback/legacy message creation endpoint.
   *
   * Socket.IO should normally be used for realtime
   * message sending.
   */

};

export default API_ENDPOINTS;
