"use client";

import React, { useState } from "react";

import axios from "axios";
import { toast } from "sonner";


import API_ENDPOINTS, {
  GroupDetails,
} from "@/app/routes/api";

import { getErrorMessage } from "@/app/lib/apiError";
import { UserPlus, Users } from "lucide-react";

import { AppModal, ModalActions } from "../../shared/AppModal";
import { SettingsGroup, SettingsInputItem } from "../../settings/ui";

import UserPicker, {
  PickedUser,
} from "../shared/UserPicker";

interface CreateGroupDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentUserId: number;
  onCreated: (group: GroupDetails) => void;
}

/**
 * "New group" dialog (opened from the profile
 * menu). The creator becomes the group's admin.
 */
const CreateGroupDialog: React.FC<
  CreateGroupDialogProps
> = ({ open, onOpenChange: setOpen, currentUserId, onCreated }) => {
  const [name, setName] = useState("");
  const [members, setMembers] = useState<PickedUser[]>([]);
  const [saving, setSaving] = useState(false);
  /** Shown at the top of the modal. */
  const [error, setError] = useState<string | null>(null);

  const reset = () => {
    setName("");
    setMembers([]);
    setError(null);
  };

  const handleCreate = async () => {
    if (!name.trim()) {
      setError("Give the group a name.");
      return;
    }

    if (members.length === 0) {
      setError("Add at least one person.");
      return;
    }

    try {
      setSaving(true);
      setError(null);

      const response = await axios.post<GroupDetails>(
        API_ENDPOINTS.CreateGroup,
        {
          name: name.trim(),
          memberIds: members.map((member) => member.userId),
        },
        { withCredentials: true },
      );

      toast.success(`Group "${response.data.name}" created.`);

      setOpen(false);
      reset();

      onCreated(response.data);
    } catch (error) {
      setError(getErrorMessage(error, "Couldn't create the group."));
    } finally {
      setSaving(false);
    }
  };

  // Built on the app's one modal: change AppModal, change all.
  return (
    <AppModal
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) reset();
      }}
      closeDisabled={saving}
      icon={Users}
      title="New group"
      notice={error ? { type: "error", message: error } : null}
    >
      <SettingsGroup title="Group">
        <SettingsInputItem
          icon={<Users size={16} />}
          autoFocus
          value={name}
          maxLength={100}
          placeholder="Group name, e.g. Weekend trip"
          aria-label="Group name"
          onChange={(event) => setName(event.target.value)}
        />
      </SettingsGroup>

      <SettingsGroup title={`Members (${members.length})`}>
        <div className="p-3">
          <UserPicker
            selected={members}
            onChange={setMembers}
            excludeUserIds={[currentUserId]}
          />
        </div>
      </SettingsGroup>

      <ModalActions
        info={[
          "You'll be the group admin.",
          "You decide who may add people, change the group info or send messages.",
        ]}
        actions={[
          {
            label: "Create group",
            icon: <UserPlus size={16} />,
            loading: saving,
            disabled: !name.trim() || members.length === 0,
            onClick: () => void handleCreate(),
          },
        ]}
      />
    </AppModal>
  );
};

export default CreateGroupDialog;
