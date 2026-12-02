"use client";

import React, { useEffect, useState, useCallback, useMemo } from "react";
import { Controller, useFormContext } from "react-hook-form";
import { motion, AnimatePresence } from "framer-motion";
import {
    Lock,
    AlertCircle,
    ShieldCheck,
    Send,
    CheckCircle2,
    ArrowLeft,
    KeyRound,
    MessageSquareLock,
    ArrowRight,
    Mail,
    Check,
    RotateCcw,
    type LucideIcon,
} from "lucide-react";
import { DialogHeader, DialogTone } from "../shared/DialogParts";
import axios from "axios";

import {
    Flex,
    Text,
    Box,
    AlertDialog,
} from "@radix-ui/themes";

import API_ENDPOINTS from "@/app/routes/api";
import {
    FieldError,
    PageActions,
    SettingsGroup,
    SettingsInputItem,
    SettingsItem,
    SettingsPasswordItem,
} from "@/app/components/settings/ui";

/* =========================================================
   TYPES
========================================================= */

export type ContactOption = {
    id: string;
    label: string;
    type: "email" | "phone" | "otp";
    value: string;
};

export type VerificationPurpose =
    | "VERIFY_LOGIN"
    | "FORGOT_PASSWORD"
    | "CHANGE_PASSWORD"
    | "VERIFY_EMAIL";

export type PasswordModalProps = {
    isOpen: boolean;
    onOpenChange: (open: boolean) => void;

    title?: string;
    subtitleAccount?: string;
    passwordError?: string | null;
    loadingState?: string | null;

    contactOptions?: ContactOption[];
    purpose?: VerificationPurpose;

    onVerifySuccess?: (method: "PASSWORD" | "OTP", token: string | null) => void | Promise<void>;
    onSwitchAccount?: () => void;
};

type ViewMode =
    | "PASSWORD"
    | "SELECT_CONTACT"
    | "ENTER_OTP"
    | "OTP_SUCCESS"
    | "SET_PASSWORD"
    | "PASSWORD_UPDATED";

const VIEW_TITLES: Record<ViewMode, string> = {
    PASSWORD: "Enter Password",
    SELECT_CONTACT: "Try Another Way",
    ENTER_OTP: "Enter Verification Code",
    OTP_SUCCESS: "Verification Successful",
    SET_PASSWORD: "Create New Password",
    PASSWORD_UPDATED: "Password Updated",
};

const VIEW_ICONS: Record<ViewMode, [LucideIcon, DialogTone]> = {
    PASSWORD: [Lock, "accent"],
    SELECT_CONTACT: [ShieldCheck, "accent"],
    ENTER_OTP: [MessageSquareLock, "accent"],
    OTP_SUCCESS: [CheckCircle2, "success"],
    SET_PASSWORD: [KeyRound, "accent"],
    PASSWORD_UPDATED: [CheckCircle2, "success"],
};

/* =========================================================
   COMPONENT
========================================================= */

export const PasswordModal: React.FC<PasswordModalProps> = ({
    isOpen,
    onOpenChange,
    title = "Enter Password",
    subtitleAccount,
    passwordError,
    loadingState,
    contactOptions = [],
    purpose = "VERIFY_OTP",
    onVerifySuccess,
    onSwitchAccount,
}) => {
    /* =====================================================
       STATE
    ===================================================== */

    const [viewMode, setViewMode] = useState<ViewMode>("PASSWORD");

    const [isSendingOtp, setIsSendingOtp] = useState(false);
    const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);
    const [isResettingPassword, setIsResettingPassword] = useState(false);
    const [isSubmittingPassword, setIsSubmittingPassword] = useState(false);

    const [selectedContactId, setSelectedContactId] = useState<string>("");
    const [sentContactValue, setSentContactValue] = useState<string>("");

    const [successMessage, setSuccessMessage] = useState<string | null>(null);
    const [apiError, setApiError] = useState<string | null>(null);

    const tokenRef = React.useRef<string | null>(null);

    /* =====================================================
       REACT HOOK FORM
    ===================================================== */

    const {
        register,
        control,
        trigger,
        watch,
        formState: { errors },
        resetField,
    } = useFormContext();

    /* =====================================================
       COMPUTED VALUES
    ===================================================== */

    const availableContacts = useMemo<ContactOption[]>(() => {
        if (contactOptions.length > 0) return contactOptions;
        return [
            {
                id: "1",
                label: subtitleAccount
                    ? `Email (${subtitleAccount})`
                    : "Primary Email",
                type: "email",
                value: subtitleAccount || "",
            },
        ];
    }, [contactOptions, subtitleAccount]);

    /* =====================================================
       HELPERS & HANDLERS
    ===================================================== */

    const getAxiosErrorMessage = (error: unknown) => {
        if (axios.isAxiosError(error)) {
            return (
                error.response?.data?.message ||
                error.response?.data?.error ||
                error.message ||
                "Something went wrong."
            );
        }
        return "Something went wrong.";
    };

    const handleVerifySuccess = useCallback(
        async (method: "PASSWORD" | "OTP", token: string | null) => {
            if (onVerifySuccess) {
                await onVerifySuccess(method, token);
                return;
            }
            onOpenChange(false);
        },
        [onVerifySuccess, onOpenChange]
    );

    /* =====================================================
       EFFECTS
    ===================================================== */

    // Clear success message timer
    useEffect(() => {
        if (!successMessage || viewMode === "PASSWORD_UPDATED") return;

        const timer = setTimeout(() => {
            setSuccessMessage(null);
        }, 5000);

        return () => clearTimeout(timer);
    }, [successMessage, viewMode]);

    // Reset component when closed
    useEffect(() => {
        if (!isOpen) {
            setViewMode("PASSWORD");
            setSelectedContactId("");
            setSentContactValue("");
            setSuccessMessage(null);
            setApiError(null);
            setIsSendingOtp(false);
            setIsVerifyingOtp(false);
            setIsResettingPassword(false);
            setIsSubmittingPassword(false);
        }
    }, [isOpen]);

    // Auto-select first contact option
    useEffect(() => {
        if (viewMode === "SELECT_CONTACT" && !selectedContactId && availableContacts.length > 0) {
            setSelectedContactId(availableContacts[0].id);
        }
    }, [viewMode, selectedContactId, availableContacts]);

    /* =====================================================
       API CALLS
    ===================================================== */

    const handlePasswordSubmit = async () => {
        if (isSubmittingPassword) return;

        const isValid = await trigger("password");
        if (!isValid) return;

        const password = watch("password");
        if (!password || !subtitleAccount) {
            setApiError("Account email or password missing.");
            return;
        }

        setApiError(null);
        setSuccessMessage(null);
        setIsSubmittingPassword(true);

        try {
            const response = await axios.post(
                API_ENDPOINTS.ValidateUser,
                { email: subtitleAccount, password, type: purpose },
                { withCredentials: true }
            );

            if (response.data?.success === false) {
                setApiError(response.data?.message || "Invalid password.");
                return;
            }

            tokenRef.current = await response.data?.token || null;

            await handleVerifySuccess("PASSWORD", tokenRef.current);
        } catch (error) {
            console.log("Password verification failed:", error);
            setApiError(getAxiosErrorMessage(error));
        } finally {
            setIsSubmittingPassword(false);
        }
    };

    const handleSendOtpClick = async () => {
        if (isSendingOtp) return;

        const contact =
            availableContacts.find((c) => c.id === selectedContactId) || availableContacts[0];

        if (!contact?.value) {
            setApiError("The selected contact method is invalid.");
            return;
        }

        setApiError(null);
        setSuccessMessage(null);
        setIsSendingOtp(true);

        try {
            await axios.post(
                API_ENDPOINTS.SendOtp,
                { email: contact.value, type: purpose },
                { withCredentials: true }
            );

            setSentContactValue(contact.value);
            resetField("otpCode");
            setSuccessMessage(`OTP sent successfully to ${contact.value}.`);
            setViewMode("ENTER_OTP");
        } catch (error) {
            console.log("Failed to send OTP:", error);
            setApiError(getAxiosErrorMessage(error));
        } finally {
            setIsSendingOtp(false);
        }
    };

    /** `code`: the just-completed code when verifying automatically. */
    const handleOtpVerifySubmit = async (code?: string) => {
        if (isVerifyingOtp) return;

        const isValid = await trigger("otpCode");
        if (!isValid) return;

        const otp = code ?? watch("otpCode");
        if (!otp || !sentContactValue) {
            setApiError("Verification contact or OTP is missing.");
            return;
        }

        setApiError(null);
        setSuccessMessage(null);
        setIsVerifyingOtp(true);

        try {
            const response = await axios.post(
                API_ENDPOINTS.ValidateUser,
                { email: sentContactValue, otp: otp, usedFor: purpose },
                { withCredentials: true }
            );

            if (response.data?.success === false) {
                setApiError(response.data?.message || "OTP verification failed.");
                return;
            }

            tokenRef.current = await response.data?.token || null;

            setViewMode("OTP_SUCCESS");
            setSuccessMessage("Verification successful!");
        } catch (error) {
            console.log("OTP verification failed:", error);
            setApiError(getAxiosErrorMessage(error));
        } finally {
            setIsVerifyingOtp(false);
        }
    };

    const handleResetPassword = async () => {
        if (isResettingPassword) return;

        const isValid = await trigger(["newPassword", "confirmPassword"]);
        if (!isValid) return;

        const newPassword = watch("newPassword");
        if (!newPassword || !sentContactValue) {
            setApiError("Verification contact or new password missing.");
            return;
        }

        setApiError(null);
        setSuccessMessage(null);
        setIsResettingPassword(true);

        try {
            const response = await axios.post(
                API_ENDPOINTS.UpdatePassword,
                { token: tokenRef.current, newPassword },
                { withCredentials: true }
            );

            if (response.data?.success === false) {
                setApiError(response.data?.message || "Password update failed.");
                return;
            } else if (response.data.success === true) {
                const res = await axios.post(API_ENDPOINTS.ValidateUser, { email: sentContactValue, password: newPassword }, { withCredentials: true });
                tokenRef.current = res.data.token || null;
            }

            setSuccessMessage("Password updated successfully!");
            setViewMode("PASSWORD_UPDATED");
        } catch (error) {
            console.log("Password update failed:", error);
            setApiError(getAxiosErrorMessage(error));
        } finally {
            setIsResettingPassword(false);
        }
    };

    /* =====================================================
       RENDER HELPERS
    ===================================================== */

    /*
     * Every step uses the Settings look: fields and actions
     * as rows in one card, actions shown once usable.
     */
    const typedPassword = String(watch("password") ?? "");
    const typedOtp = String(watch("otpCode") ?? "");
    const typedNewPassword = String(watch("newPassword") ?? "");
    const typedConfirmPassword = String(watch("confirmPassword") ?? "");

    const renderPasswordView = () => (
        <div className="flex flex-col gap-3">
            <form
                noValidate
                onSubmit={(event) => {
                    event.preventDefault();
                    void handlePasswordSubmit();
                }}
            >
                {/* Who, then the password, then Verify: one card. */}
                <SettingsGroup title="Sign in">
                    {subtitleAccount && (
                        <SettingsItem
                            icon={<Mail size={16} />}
                            label={subtitleAccount}
                            value={onSwitchAccount ? "Change" : undefined}
                            onClick={onSwitchAccount}
                        />
                    )}
                    <SettingsPasswordItem
                        id="dialogPassword"
                        autoFocus
                        autoComplete="current-password"
                        aria-label="Password"
                        placeholder="Enter password"
                        invalid={Boolean(errors.password || passwordError)}
                        {...register("password", {
                            required: viewMode === "PASSWORD" ? "Password is required" : false,
                        })}
                    />
                    <PageActions
                        icon={<ShieldCheck size={16} />}
                        saveLabel="Verify password"
                        onSave={() => void handlePasswordSubmit()}
                        saving={isSubmittingPassword || loadingState === "login"}
                        canSave={Boolean(typedPassword)}
                    />
                </SettingsGroup>
                <FieldError
                    message={(errors.password?.message as string) || passwordError}
                />
            </form>

            <SettingsGroup>
                <SettingsItem
                    icon={<MessageSquareLock size={16} />}
                    label="Try another way"
                    onClick={() => {
                        setApiError(null);
                        setSuccessMessage(null);
                        resetField("password");
                        setViewMode("SELECT_CONTACT");
                    }}
                />
            </SettingsGroup>
        </div>
    );

    const chosenContactId = selectedContactId || availableContacts[0]?.id;

    const renderSelectContactView = () => (
        <div className="flex flex-col gap-3">
            <SettingsGroup title="Send a code to">
                {availableContacts.map((contact) => (
                    <SettingsItem
                        key={contact.id}
                        icon={<Send size={16} />}
                        label={contact.label}
                        disabled={isSendingOtp}
                        onClick={() => setSelectedContactId(contact.id)}
                        trailing={
                            contact.id === chosenContactId ? (
                                <Check size={18} className="shrink-0 text-[var(--accent-11)]" />
                            ) : (
                                <span className="w-[18px] shrink-0" />
                            )
                        }
                    />
                ))}
                <PageActions
                    icon={<ArrowRight size={16} />}
                    saveLabel="Send code"
                    onSave={() => void handleSendOtpClick()}
                    saving={isSendingOtp}
                    canSave={Boolean(chosenContactId)}
                />
            </SettingsGroup>

            <SettingsGroup>
                <SettingsItem
                    icon={<Lock size={16} />}
                    label="Use password instead"
                    disabled={isSendingOtp}
                    onClick={() => {
                        setApiError(null);
                        setSuccessMessage(null);
                        resetField("otpCode");
                        setViewMode("PASSWORD");
                    }}
                />
            </SettingsGroup>
        </div>
    );

    const renderEnterOtpView = () => (
        <div className="flex flex-col gap-3">
            <form
                noValidate
                onSubmit={(event) => {
                    event.preventDefault();
                    void handleOtpVerifySubmit();
                }}
            >
                {/* Where it went, the code, then Verify: one card. */}
                <SettingsGroup title="Verification code">
                    {sentContactValue && (
                        <SettingsItem
                            icon={<Mail size={16} />}
                            label={sentContactValue}
                            value="Change"
                            disabled={isVerifyingOtp || isSendingOtp}
                            onClick={() => {
                                setViewMode("SELECT_CONTACT");
                                setApiError(null);
                                setSuccessMessage(null);
                            }}
                        />
                    )}
                    <Controller
                        name="otpCode"
                        control={control}
                        defaultValue=""
                        rules={{
                            validate: (value) =>
                                viewMode !== "ENTER_OTP" ||
                                /^\d{6}$/.test(String(value ?? "")) ||
                                "Enter the 6-digit code",
                        }}
                        render={({ field }) => (
                            <SettingsInputItem
                                ref={field.ref}
                                id="otpCode"
                                icon={<KeyRound size={16} />}
                                autoFocus
                                inputMode="numeric"
                                autoComplete="one-time-code"
                                maxLength={6}
                                placeholder="6-digit code"
                                aria-label="Verification code"
                                className="font-medium tracking-[0.35em] placeholder:tracking-normal"
                                value={String(field.value ?? "")}
                                disabled={isVerifyingOtp}
                                onBlur={field.onBlur}
                                onChange={(event) => {
                                    const code = event.target.value
                                        .replace(/\D/g, "")
                                        .slice(0, 6);
                                    field.onChange(code);
                                    // All six digits typed or pasted: verify right away.
                                    if (code.length === 6) {
                                        void handleOtpVerifySubmit(code);
                                    }
                                }}
                            />
                        )}
                    />
                    <PageActions
                        icon={<ShieldCheck size={16} />}
                        saveLabel="Verify"
                        onSave={() => void handleOtpVerifySubmit()}
                        saving={isVerifyingOtp || loadingState === "verifyOtp"}
                        canSave={/^\d{6}$/.test(typedOtp)}
                    />
                </SettingsGroup>
                {/* No "6 digits" error while typing: Verify only
                    shows at 6 digits, and a wrong code shows above. */}
            </form>

            <SettingsGroup>
                <SettingsItem
                    icon={<RotateCcw size={16} />}
                    label="Resend code"
                    chevron={false}
                    loading={isSendingOtp}
                    disabled={isSendingOtp || isVerifyingOtp}
                    onClick={() => void handleSendOtpClick()}
                />
            </SettingsGroup>
        </div>
    );

    const renderOtpSuccessView = () => (
        <SettingsGroup>
            <SettingsItem
                icon={<KeyRound size={16} />}
                label="Update password"
                onClick={() => {
                    setApiError(null);
                    setSuccessMessage(null);
                    resetField("newPassword");
                    resetField("confirmPassword");
                    setViewMode("SET_PASSWORD");
                }}
            />
            <SettingsItem
                icon={<ArrowRight size={16} />}
                label="Skip for now"
                chevron={false}
                onClick={() => handleVerifySuccess("OTP", tokenRef.current)}
            />
        </SettingsGroup>
    );

    const renderSetPasswordView = () => (
        <div className="flex flex-col gap-3">
            <form
                noValidate
                onSubmit={(event) => {
                    event.preventDefault();
                    void handleResetPassword();
                }}
            >
                <SettingsGroup title="New password">
                    <SettingsPasswordItem
                        id="newPassword"
                        autoFocus
                        aria-label="New password"
                        placeholder="New password"
                        invalid={Boolean(errors.newPassword)}
                        {...register("newPassword", {
                            required: "New password is required",
                            minLength: {
                                value: 8,
                                message: "Password must be at least 8 characters",
                            },
                        })}
                    />
                    <SettingsPasswordItem
                        id="confirmPassword"
                        aria-label="Confirm password"
                        placeholder="Re-enter password"
                        invalid={Boolean(errors.confirmPassword)}
                        {...register("confirmPassword", {
                            required: "Please confirm your password",
                            validate: (value) =>
                                value === watch("newPassword") || "Passwords do not match",
                        })}
                    />
                    <PageActions
                        icon={<KeyRound size={16} />}
                        saveLabel="Update password"
                        onSave={() => void handleResetPassword()}
                        saving={isResettingPassword || loadingState === "resetPassword"}
                        canSave={Boolean(typedNewPassword && typedConfirmPassword)}
                    />
                </SettingsGroup>
                <FieldError
                    message={
                        (errors.newPassword?.message as string) ||
                        (errors.confirmPassword?.message as string)
                    }
                />
            </form>

            <SettingsGroup>
                <SettingsItem
                    icon={<ArrowLeft size={16} />}
                    label="Back"
                    chevron={false}
                    disabled={isResettingPassword}
                    onClick={() => {
                        setApiError(null);
                        setSuccessMessage(null);
                        setViewMode("OTP_SUCCESS");
                    }}
                />
            </SettingsGroup>
        </div>
    );

    const renderPasswordUpdatedView = () => (
        <SettingsGroup>
            <SettingsItem
                icon={<ArrowRight size={16} />}
                label="Continue"
                chevron={false}
                onClick={() => handleVerifySuccess("OTP", tokenRef.current)}
            />
        </SettingsGroup>
    );

    /* =====================================================
       MAIN RENDER
    ===================================================== */

    return (
        <AlertDialog.Root open={isOpen} onOpenChange={onOpenChange}>
            <AlertDialog.Content maxWidth="448px" className="overflow-hidden">
                {/* HEADER */}
                <Flex direction="column" align="center" className="text-center pt-2">
                    <DialogHeader
                        icon={VIEW_ICONS[viewMode]?.[0] ?? Lock}
                        tone={VIEW_ICONS[viewMode]?.[1] ?? "accent"}
                        title={VIEW_TITLES[viewMode] || title}
                        description={
                            // The password and code steps show it as a row.
                            subtitleAccount &&
                            viewMode !== "PASSWORD" &&
                            viewMode !== "ENTER_OTP" ? (
                                <>
                                    Account: <strong>{subtitleAccount}</strong>
                                </>
                            ) : undefined
                        }
                    />

                    {/* SUCCESS NOTIFICATION */}
                    <AnimatePresence>
                        {successMessage && (
                            <motion.div
                                initial={{ opacity: 0, y: -10 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: -10 }}
                                transition={{ duration: 0.2 }}
                                className="w-full my-2"
                            >
                                <Box className="bg-emerald-100 dark:bg-emerald-950/80 border border-emerald-300 dark:border-emerald-700 rounded p-3 text-left">
                                    <Flex align="center" gap="2">
                                        <CheckCircle2 className="w-5 h-5 text-emerald-600 flex-shrink-0" />
                                        <Text size="2" weight="medium" className="text-emerald-900 dark:text-emerald-100">
                                            {successMessage}
                                        </Text>
                                    </Flex>
                                </Box>
                            </motion.div>
                        )}
                    </AnimatePresence>

                    {/* ERROR NOTIFICATION */}
                    <AnimatePresence>
                        {apiError && (
                            <motion.div
                                initial={{ opacity: 0, y: -10 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: -10 }}
                                transition={{ duration: 0.2 }}
                                className="w-full my-2"
                            >
                                <Box className="bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 rounded p-3 text-left">
                                    <Flex align="center" gap="2">
                                        <AlertCircle className="w-5 h-5 text-red-500 flex-shrink-0" />
                                        <Text size="2" color="red">
                                            {apiError}
                                        </Text>
                                    </Flex>
                                </Box>
                            </motion.div>
                        )}
                    </AnimatePresence>

                    {/* DYNAMIC VIEW CONTAINER */}
                    <Box width="100%" mt="5" className="text-left">
                        <AnimatePresence mode="wait">
                            <motion.div
                                key={viewMode}
                                initial={{ opacity: 0, x: 20 }}
                                animate={{ opacity: 1, x: 0 }}
                                exit={{ opacity: 0, x: -20 }}
                                transition={{ duration: 0.2 }}
                            >
                                {viewMode === "PASSWORD" && renderPasswordView()}
                                {viewMode === "SELECT_CONTACT" && renderSelectContactView()}
                                {viewMode === "ENTER_OTP" && renderEnterOtpView()}
                                {viewMode === "OTP_SUCCESS" && renderOtpSuccessView()}
                                {viewMode === "SET_PASSWORD" && renderSetPasswordView()}
                                {viewMode === "PASSWORD_UPDATED" && renderPasswordUpdatedView()}
                            </motion.div>
                        </AnimatePresence>
                    </Box>
                </Flex>
            </AlertDialog.Content>
        </AlertDialog.Root>
    );
};

export default PasswordModal;