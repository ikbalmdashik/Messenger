"use client";

/*
 * Choice lists used across Settings, each with an
 * icon and a short description.
 */

import {
  Ban,
  EyeOff,
  Globe,
  Lock,
  MessageCircle,
  ShieldCheck,
  Users,
} from "lucide-react";

import {
  ActivityVisibility,
  GroupInviteLevel,
  PermissionLevel,
  ProfileVisibility,
} from "@/app/routes/api";

import { ChoiceOption } from "./ui";

/** Who can see a profile detail. */
export const VISIBILITY_CHOICES: ChoiceOption<ProfileVisibility>[] = [
  {
    value: "EVERYONE",
    label: "Everyone",
    hint: "Anyone who opens your profile",
    icon: <Globe size={15} />,
  },
  {
    value: "CONTACTS",
    label: "My contacts",
    hint: "People you have a chat or group with",
    icon: <Users size={15} />,
  },
  {
    value: "ONLY_ME",
    label: "Only me",
    hint: "Hidden from everyone else",
    icon: <Lock size={15} />,
  },
];

/** Online status / last seen. */
export const ACTIVITY_CHOICES: ChoiceOption<ActivityVisibility>[] = [
  {
    value: "EVERYONE",
    label: "Everyone",
    hint: "Anyone you share a chat or group with",
    icon: <Globe size={15} />,
  },
  {
    value: "DIRECT",
    label: "Direct chats only",
    hint: "Leaves out people you only share a group with",
    icon: <MessageCircle size={15} />,
  },
  {
    value: "NOBODY",
    label: "Nobody",
    hint: "No one, unless you add an exception",
    icon: <EyeOff size={15} />,
  },
];

/** Who can add me to groups. */
export const INVITE_CHOICES: ChoiceOption<GroupInviteLevel>[] = [
  {
    value: "EVERYONE",
    label: "Everyone",
    hint: "Anyone can add you",
    icon: <Globe size={15} />,
  },
  {
    value: "CONTACTS",
    label: "People I chat with",
    hint: "Only people you already have a chat with",
    icon: <Users size={15} />,
  },
  {
    value: "NOBODY",
    label: "Nobody",
    hint: "No one can add you; you join by yourself",
    icon: <Ban size={15} />,
  },
];

/** Group permission level. */
export const LEVEL_CHOICES: ChoiceOption<PermissionLevel>[] = [
  {
    value: "ALL",
    label: "All members",
    hint: "Every member of the group",
    icon: <Users size={15} />,
  },
  {
    value: "ADMINS",
    label: "Only admins",
    hint: "Admins only; members can't",
    icon: <ShieldCheck size={15} />,
  },
];

export const choiceLabel = <T extends string>(
  options: ChoiceOption<T>[],
  value: T,
) => options.find((option) => option.value === value)?.label ?? value;
