"use client";

import React, { useCallback, useEffect, useState } from "react";

import {
  Box,
  Card,
  Dialog,
  Flex,
  Heading,
  IconButton,
  Popover,
  Spinner,
  Text,
} from "@radix-ui/themes";


import {
  AlertCircle,
  ArrowLeft,
  Check,
  ArrowRight,
  ChevronRight,
  ExternalLink,
  Eye,
  EyeOff,
  Lock,
} from "lucide-react";

import { getErrorMessage } from "@/app/lib/apiError";

import { ChangeItem } from "../shared/useConfirm";

/**
 * One settings block: title, optional description,
 * optional right-aligned action, then content.
 */
export const SettingsCard = ({
  title,
  description,
  action,
  children,
  danger = false,
}: {
  title: string;
  description?: React.ReactNode;
  action?: React.ReactNode;
  children?: React.ReactNode;
  danger?: boolean;
}) => (
  <Card size="3" className={danger ? "border border-red-500/30" : undefined}>
    <Flex align="start" justify="between" gap="3" mb={children ? "4" : "0"}>
      <Box className="min-w-0">
        <Heading size="3" color={danger ? "red" : undefined}>
          {title}
        </Heading>

        {description && (
          <Text size="2" color="gray" as="p" mt="1">
            {description}
          </Text>
        )}
      </Box>

      {action && <Box className="shrink-0">{action}</Box>}
    </Flex>

    {children}
  </Card>
);

/**
 * Label on the left, control on the right; stacks
 * on narrow screens.
 */
export const SettingRow = ({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) => (
  <Flex
    direction={{ initial: "column", sm: "row" }}
    align={{ initial: "start", sm: "center" }}
    justify="between"
    gap="2"
    py="2"
  >
    <Box className="min-w-0">
      <Text size="2" weight="medium" as="div">
        {label}
      </Text>
      {hint && (
        <Text size="1" color="gray" as="div">
          {hint}
        </Text>
      )}
    </Box>

    <Box className="shrink-0">{children}</Box>
  </Flex>
);

/**
 * A message ("Wrong password", "Code sent…") as a Settings
 * card with one row: round red / green icon, then the text,
 * which wraps.
 */
export const SettingsNotice = ({
  type,
  children,
  value,
  className = "",
}: {
  type: "error" | "success";
  children: React.ReactNode;
  /** Right side of the row, e.g. the email a code went to. */
  value?: React.ReactNode;
  className?: string;
}) => (
  <div
    role={type === "error" ? "alert" : "status"}
    className={`settings-group text-left ${className}`}
  >
    <div className="flex items-start gap-2.5 px-3.5 py-2.5">
      <span
        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full [&>svg]:h-[13px] [&>svg]:w-[13px] ${
          type === "error"
            ? "bg-[var(--red-a3)] text-[var(--red-11)]"
            : "bg-[var(--green-a3)] text-[var(--green-11)]"
        }`}
      >
        {type === "error" ? <AlertCircle /> : <Check />}
      </span>
      <span
        className={`min-w-0 flex-1 pt-0.5 text-sm leading-snug text-pretty ${
          type === "error" ? "text-[var(--red-11)]" : "text-[var(--green-11)]"
        }`}
      >
        {children}
      </span>
      {value && (
        <span className="max-w-[55%] truncate pt-0.5 text-right text-sm text-[var(--gray-11)]">
          {value}
        </span>
      )}
    </div>
  </div>
);

/**
 * A field's own message under its card, as plain text:
 * red for "Enter a valid email address.", green for
 * "@name is available.". General errors ("Wrong
 * password", "Couldn't save") use SettingsNotice at the
 * top of the dialog instead.
 */
export const FieldMessage = ({
  message,
  type = "error",
  className = "mt-1.5",
}: {
  message?: string | null;
  type?: "error" | "success";
  className?: string;
}) =>
  message ? (
    <p
      role={type === "error" ? "alert" : "status"}
      className={`px-3.5 text-xs leading-snug ${
        type === "error" ? "text-[var(--red-11)]" : "text-[var(--green-11)]"
      } ${className}`}
    >
      {message}
    </p>
  ) : null;

/** A field's error under its card, as plain red text. */
export const FieldError = ({
  message,
  className,
}: {
  message?: string | null;
  className?: string;
}) => <FieldMessage message={message} className={className} />;

export const Muted = ({ children }: { children: React.ReactNode }) => (
  <Text size="2" color="gray">
    {children}
  </Text>
);

/* ============================================================
   DEVICE-STYLE LIST + PAGES
   Each setting is one row; tapping it opens its
   own page with a back arrow.
============================================================ */

/**
 * A titled, rounded group of rows (like a phone's
 * Settings app).
 */
export const SettingsGroup = ({
  title,
  footer,
  children,
  plain = false,
}: {
  title?: string;
  footer?: React.ReactNode;
  children: React.ReactNode;
  /** Just the rows, no card (the Settings side list). */
  plain?: boolean;
}) => (
  <Box>
    {title && (
      <Text
        size="1"
        weight="medium"
        color="gray"
        as="div"
        // Section groups get more room under their title than the side list.
        className={`${plain ? "mb-2" : "mb-3"} px-3.5 text-[11px] uppercase tracking-wide`}
      >
        {title}
      </Text>
    )}

    {/* Plain div: Radix <Box> forces display:block, which
        would drop the flex column and its gap. */}
    <div
      className={
        plain
          ? "settings-list flex flex-col gap-1"
          : "settings-group overflow-hidden"
      }
    >
      {children}
    </div>

    {footer && (
      <Text size="1" color="gray" as="p" className="mt-2 px-3.5 leading-relaxed">
        {footer}
      </Text>
    )}
  </Box>
);

/**
 * One row: icon, label (+ hint), current value on
 * the right, then a chevron when it opens a page.
 * `trailing` replaces the value/chevron (e.g. a
 * switch that works in place).
 */
export const SettingsItem = ({
  icon,
  label,
  hint,
  value,
  trailing,
  onClick,
  danger = false,
  disabled = false,
  active = false,
  chevron = true,
  loading = false,
  iconSize = "sm",
  href,
}: {
  icon?: React.ReactNode;
  label: string;
  hint?: React.ReactNode;
  value?: React.ReactNode;
  trailing?: React.ReactNode;
  onClick?: () => void;
  danger?: boolean;
  disabled?: boolean;
  /** Selected (e.g. the open section in a side nav). */
  active?: boolean;
  /** false: an action row, not a page. */
  chevron?: boolean;
  loading?: boolean;
  /** "md" for the Settings home list; sub-menus use "sm". */
  iconSize?: "sm" | "md";
  /** A link row: http(s) opens in a new tab with a ↗. */
  href?: string;
}) => {
  const external = Boolean(href && /^https?:/i.test(href));

  const body = (
    <>
      {icon && (
        <span
          className={`flex shrink-0 items-center justify-center ${
            iconSize === "md"
              ? "h-7 w-7 rounded-full [&>svg]:h-[15px] [&>svg]:w-[15px]"
              : "h-6 w-6 rounded-full [&>svg]:h-[13px] [&>svg]:w-[13px]"
          } ${
            danger
              ? "bg-[var(--red-a3)] text-[var(--red-11)]"
              : "bg-[var(--accent-a3)] text-[var(--accent-11)]"
          }`}
        >
          {icon}
        </span>
      )}

      <span className="min-w-0 flex-1">
        <span
          className={`block truncate text-sm ${
            danger ? "text-[var(--red-11)]" : "text-[var(--gray-12)]"
          }`}
        >
          {label}
        </span>
        {hint && (
          <span className="settings-hint block truncate text-xs text-[var(--gray-10)]">
            {hint}
          </span>
        )}
      </span>

      {loading ? (
        <Spinner size="2" />
      ) : trailing ?? (
        <>
          {value !== undefined && (
            <span className="max-w-[45%] truncate text-right text-sm text-[var(--gray-10)]">
              {value}
            </span>
          )}
          {external ? (
            <ExternalLink size={14} className="shrink-0 text-[var(--gray-9)]" />
          ) : (
            (onClick || href) &&
            chevron && (
              <ChevronRight
                size={16}
                className="settings-chevron shrink-0 text-[var(--gray-9)]"
              />
            )
          )}
        </>
      )}
    </>
  );

  const className =
    "flex min-h-[40px] w-full items-center gap-2.5 px-3.5 py-1.5 text-left";

  // Divider starts under the label: padding + icon + gap.
  const style = {
    "--divider-inset": icon
      ? iconSize === "md"
        ? "3.25rem"
        : "3rem"
      : "0.875rem",
  } as React.CSSProperties;

  if (href) {
    return (
      <a
        href={href}
        style={style}
        {...(external
          ? { target: "_blank", rel: "noopener noreferrer nofollow" }
          : {})}
        className={`${className} transition-colors hover:bg-[var(--gray-a3)] active:bg-[var(--gray-a4)]`}
      >
        {body}
      </a>
    );
  }

  return onClick ? (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || loading}
      aria-current={active ? "page" : undefined}
      style={style}
      className={`${className} cursor-pointer transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
        active
          ? "bg-[var(--gray-a4)]"
          : danger
            ? "hover:bg-[var(--red-a3)] active:bg-[var(--red-a4)]"
            : "hover:bg-[var(--gray-a3)] active:bg-[var(--gray-a4)]"
      }`}
    >
      {body}
    </button>
  ) : (
    <div className={className} style={style}>
      {body}
    </div>
  );
};

/**
 * A sub-page opened from a row: back arrow + title,
 * then its content.
 */
export const SettingsPage = ({
  title,
  description,
  onBack,
  children,
}: {
  title: string;
  description?: React.ReactNode;
  onBack: () => void;
  children: React.ReactNode;
}) => (
  <Flex direction="column" gap="4">
    <Flex align="center" gap="2">
      <IconButton
        variant="ghost"
        color="gray"
        radius="full"
        aria-label="Back"
        onClick={onBack}
      >
        <ArrowLeft size={18} />
      </IconButton>
      <Heading size="4">{title}</Heading>
    </Flex>

    {description && (
      <Text size="2" color="gray" as="p" className="-mt-2 px-1">
        {description}
      </Text>
    )}

    {children}
  </Flex>
);

/* ------------------------------------------------------------
   EDIT → REVIEW → VERIFY, all in one dialog
------------------------------------------------------------ */

export interface ReviewStep {
  changes: ChangeItem[];
  /** Save with the one-time token from verifying. */
  run: (verificationToken: string) => Promise<void>;
  /** Toast when run fails. */
  failure: string;
}

/**
 * Next on an editor → review(changes, run): the dialog
 * shows what changes; its Next verifies it's you (only
 * the password / OTP modal), then runs the save.
 * Resets when `resetKey` (the open page) changes.
 */
export const useReviewFlow = (
  verify: () => Promise<string | null>,
  resetKey: unknown,
) => {
  const [step, setStep] = useState<ReviewStep | null>(null);
  const [busy, setBusy] = useState(false);
  /** The server's answer when saving failed, shown at the dialog's top. */
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setStep(null);
    setBusy(false);
    setError(null);
  }, [resetKey]);

  /** Nothing changed: onNothing (e.g. close). */
  const review = useCallback(
    (next: ReviewStep, onNothing?: () => void) => {
      if (next.changes.length === 0) {
        onNothing?.();
        return;
      }

      setError(null);
      setStep(next);
    },
    [],
  );

  const back = useCallback(() => {
    setError(null);
    setStep(null);
  }, []);

  const confirm = useCallback(async () => {
    if (!step) return;

    const verificationToken = await verify();

    if (!verificationToken) return;

    try {
      setBusy(true);
      setError(null);
      await step.run(verificationToken);
    } catch (err) {
      setError(getErrorMessage(err, step.failure));
    } finally {
      setBusy(false);
    }
  }, [step, verify]);

  return { step, busy, error, review, back, confirm };
};

export type ReviewFlow = ReturnType<typeof useReviewFlow>;


/* ------------------------------------------------------------
   ROW MENU: a pop-over of Settings cards ("…" menus)
------------------------------------------------------------ */

export interface RowMenuItem {
  icon: React.ReactNode;
  label: string;
  onSelect: () => void;
  danger?: boolean;
  disabled?: boolean;
  /** Leave the item out (e.g. not allowed for this person). */
  hidden?: boolean;
}

/**
 * A "…" menu in the Settings look: each section is a card
 * of rows with round icons; danger items are red. Picking
 * an item closes the menu first, so a dialog it opens gets
 * focus.
 */
export const RowMenu = ({
  trigger,
  sections,
  align = "end",
  width = 260,
}: {
  /** The button that opens the menu. */
  trigger: React.ReactNode;
  /** Sections become separate cards; empty ones are skipped. */
  sections: RowMenuItem[][];
  align?: "start" | "center" | "end";
  width?: number;
}) => {
  const [open, setOpen] = useState(false);
  const shown = sections
    .map((items) => items.filter((item) => !item.hidden))
    .filter((items) => items.length > 0);

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger>{trigger}</Popover.Trigger>
      <Popover.Content
        align={align}
        sideOffset={6}
        className="row-menu"
        style={{ width, padding: 8 }}
        // Portal clicks bubble to React parents (e.g. a
        // selectable row); keep them inside the menu.
        onClick={(event) => event.stopPropagation()}
      >
        <Flex direction="column" gap="2">
          {shown.map((items, index) => (
            <SettingsGroup key={index}>
              {items.map((item) => (
                <SettingsItem
                  key={item.label}
                  icon={item.icon}
                  label={item.label}
                  danger={item.danger}
                  disabled={item.disabled}
                  chevron={false}
                  onClick={() => {
                    setOpen(false);
                    setTimeout(item.onSelect, 0);
                  }}
                />
              ))}
            </SettingsGroup>
          ))}
        </Flex>
      </Popover.Content>
    </Popover.Root>
  );
};

/**
 * Pick one option; the current one has a check.
 */
export interface ChoiceOption<T extends string> {
  value: T;
  label: string;
  hint?: string;
  icon?: React.ReactNode;
}

/**
 * The current choice for a row's value: small icon
 * + label (e.g. 🌐 Everyone).
 */
export const OptionValue = <T extends string>({
  options,
  value,
}: {
  options: ChoiceOption<T>[];
  value: T;
}) => {
  const option = options.find((item) => item.value === value);

  return (
    <span className="inline-flex max-w-full items-center gap-1 [&>svg]:h-3 [&>svg]:w-3 [&>svg]:shrink-0">
      {option?.icon}
      <span className="truncate">{option?.label ?? value}</span>
    </span>
  );
};

export const ChoiceList = <T extends string>({
  options,
  value,
  onSelect,
  disabled = false,
  title,
  footer,
  hintPosition = "right",
}: {
  options: ChoiceOption<T>[];
  value: T;
  onSelect: (value: T) => void;
  disabled?: boolean;
  /** The question this list answers, e.g. "Who can see when you're online?" */
  title?: string;
  footer?: React.ReactNode;
  /** "right": each option's description sits on the right, before the tick. */
  hintPosition?: "below" | "right";
}) => (
  <SettingsGroup title={title} footer={footer}>
    {options.map((option) => (
      <SettingsItem
        key={option.value}
        icon={option.icon}
        label={option.label}
        hint={hintPosition === "below" ? option.hint : undefined}
        disabled={disabled}
        onClick={() => option.value !== value && onSelect(option.value)}
        trailing={
          <>
            {hintPosition === "right" && option.hint && (
              // Wraps instead of truncating: these are short sentences.
              <span className="max-w-[60%] text-right text-xs leading-snug text-[var(--gray-10)]">
                {option.hint}
              </span>
            )}
            {option.value === value ? (
              <Check size={18} className="shrink-0 text-[var(--accent-11)]" />
            ) : (
              <span className="w-[18px] shrink-0" />
            )}
          </>
        }
      />
    ))}
  </SettingsGroup>
);

/* ------------------------------------------------------------
   NAVIGATION WITHOUT URL CHANGES
   The open section/page lives in history.state, so
   the address bar stays /settings while the
   browser / phone back button still works.
------------------------------------------------------------ */

export interface SettingsHistoryState {
  settingsTab?: string | null;
  settingsItem?: string | null;
  /** Steps since entering Settings (0 = first screen). */
  settingsDepth?: number;
  /** Settings was opened from another app page. */
  settingsFromApp?: boolean;
}

export const readSettingsState = (): SettingsHistoryState =>
  typeof window === "undefined"
    ? {}
    : ((window.history.state ?? {}) as SettingsHistoryState);

/** New history entry (one step deeper), same URL. */
export const pushSettingsState = (changes: SettingsHistoryState) =>
  window.history.pushState(
    {
      ...window.history.state,
      ...changes,
      settingsDepth: (readSettingsState().settingsDepth ?? 0) + 1,
    },
    "",
    window.location.pathname,
  );

/** Replace this entry's state, same URL. */
export const replaceSettingsState = (changes: SettingsHistoryState) =>
  window.history.replaceState(
    { ...window.history.state, ...changes },
    "",
    window.location.pathname,
  );

/**
 * Which sub-page of the current section is open.
 */
export const useSubPage = () => {
  const [page, setPage] = useState<string | null>(null);

  useEffect(() => {
    // Restored after a reload, too.
    setPage(readSettingsState().settingsItem ?? null);

    const handlePop = (event: PopStateEvent) =>
      setPage(
        ((event.state ?? {}) as SettingsHistoryState).settingsItem ?? null,
      );

    window.addEventListener("popstate", handlePop);

    return () => window.removeEventListener("popstate", handlePop);
  }, []);

  const open = useCallback((id: string) => {
    pushSettingsState({ settingsItem: id });
    setPage(id);
    window.scrollTo({ top: 0 });
  }, []);

  const close = useCallback(() => {
    if (readSettingsState().settingsItem) {
      // The page was pushed: going back closes it.
      window.history.back();
      return;
    }

    setPage(null);
  }, []);

  return { page, open, close };
};

/** Round icon in a row (accent, or red when invalid). */
const RowIcon = ({
  invalid,
  children,
}: {
  invalid?: boolean;
  children: React.ReactNode;
}) => (
  <span
    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full [&>svg]:h-[13px] [&>svg]:w-[13px] ${
      invalid
        ? "bg-[var(--red-a3)] text-[var(--red-11)]"
        : "bg-[var(--accent-a3)] text-[var(--accent-11)]"
    }`}
  >
    {children}
  </span>
);

/** Fixed-width label before a row's input ("City", "Degree", …). */
const RowLabel = ({ children }: { children: React.ReactNode }) => (
  <span className="w-28 shrink-0 text-sm text-[var(--gray-11)]">{children}</span>
);

const rowClass =
  "flex min-h-[40px] w-full cursor-text items-center gap-2.5 px-3.5 py-1.5 transition-colors focus-within:bg-[var(--gray-a2)]";

const inputClass =
  "min-w-0 flex-1 bg-transparent text-sm text-[var(--gray-12)] outline-none placeholder:text-[var(--gray-9)] disabled:cursor-not-allowed disabled:opacity-50";

/** Divider starts under the text, like other rows. */
const rowStyle = (icon: boolean) =>
  ({ "--divider-inset": icon ? "3rem" : "0.875rem" }) as React.CSSProperties;

/**
 * A text input that looks like a SettingsItem row: the
 * same round icon, padding and height, and the text is
 * typed right after the icon (or after `label`). Use
 * inside SettingsGroup.
 */
type SettingsInputItemProps = React.InputHTMLAttributes<HTMLInputElement> & {
  icon?: React.ReactNode;
  /** Shown before the input, for forms with several fields. */
  label?: string;
  invalid?: boolean;
  /** Right side of the row, e.g. a status icon. */
  trailing?: React.ReactNode;
};

// forwardRef: works with react-hook-form's register().
export const SettingsInputItem = React.forwardRef<
  HTMLInputElement,
  SettingsInputItemProps
>(({ icon, label, invalid = false, trailing, className = "", ...input }, ref) => (
  <label className={rowClass} style={rowStyle(Boolean(icon))}>
    {icon && <RowIcon invalid={invalid}>{icon}</RowIcon>}
    {label && <RowLabel>{label}</RowLabel>}
    <input
      ref={ref}
      {...input}
      aria-label={input["aria-label"] ?? label}
      aria-invalid={invalid || undefined}
      className={`${inputClass} ${invalid && !icon ? "text-[var(--red-11)]" : ""} ${className}`}
    />
    {trailing && <span className="flex shrink-0 items-center">{trailing}</span>}
  </label>
));

SettingsInputItem.displayName = "SettingsInputItem";

/** Multi-line text as a Settings row (e.g. a description). */
export const SettingsTextAreaItem = ({
  icon,
  label,
  className = "",
  ...textarea
}: React.TextareaHTMLAttributes<HTMLTextAreaElement> & {
  icon?: React.ReactNode;
  label?: string;
}) => (
  <label
    className={`${rowClass} items-start`}
    style={rowStyle(Boolean(icon))}
  >
    {icon && <RowIcon>{icon}</RowIcon>}
    {label && <RowLabel>{label}</RowLabel>}
    <textarea
      {...textarea}
      aria-label={textarea["aria-label"] ?? label}
      className={`${inputClass} resize-none py-0.5 leading-snug ${className}`}
    />
  </label>
);

/** Password as a Settings row, with a show / hide eye. */
export const SettingsPasswordItem = React.forwardRef<
  HTMLInputElement,
  Omit<React.InputHTMLAttributes<HTMLInputElement>, "type"> & {
    invalid?: boolean;
  }
>(({ invalid = false, placeholder = "Password", ...input }, ref) => {
  const [show, setShow] = useState(false);

  return (
    <SettingsInputItem
      ref={ref}
      {...input}
      icon={<Lock size={16} />}
      type={show ? "text" : "password"}
      autoComplete="new-password"
      invalid={invalid}
      // Dots when hidden, so it matches the typed dots.
      placeholder={show ? placeholder : "••••••••"}
      trailing={
        <IconButton
          type="button"
          size="1"
          variant="ghost"
          color="gray"
          aria-label={show ? "Hide password" : "Show password"}
          onClick={() => setShow((current) => !current)}
        >
          {show ? <EyeOff size={16} /> : <Eye size={16} />}
        </IconButton>
      }
    />
  );
});

SettingsPasswordItem.displayName = "SettingsPasswordItem";


/**
 * The action row of an edit card ("Next", "Send link"…),
 * placed inside the same SettingsGroup as the fields.
 * Hidden until there's something to submit (`canSave`).
 */
export const PageActions = ({
  onSave,
  saving,
  canSave = true,
  saveLabel = "Next",
  icon,
  danger = false,
}: {
  onSave: () => void;
  saving: boolean;
  canSave?: boolean;
  saveLabel?: string;
  icon?: React.ReactNode;
  danger?: boolean;
}) =>
  canSave || saving ? (
    <SettingsItem
      icon={icon ?? <ArrowRight size={16} />}
      label={saveLabel}
      danger={danger}
      chevron={false}
      loading={saving}
      onClick={onSave}
    />
  ) : null;
