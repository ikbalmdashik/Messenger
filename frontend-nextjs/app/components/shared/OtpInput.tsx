"use client";

import React, { useRef } from "react";

interface OtpInputProps {
  value: string;
  onChange: (value: string) => void;

  /** Called once every box is filled. */
  onComplete?: (value: string) => void;

  length?: number;
  disabled?: boolean;
  autoFocus?: boolean;
  invalid?: boolean;
  id?: string;
}

/**
 * Six joined boxes, one per digit (the preset's InputOTP).
 * Typing moves forward, Backspace moves back, arrows move
 * between boxes, and pasting a whole code fills every box.
 * onComplete fires as soon as the last box is filled.
 */
const OtpInput: React.FC<OtpInputProps> = ({
  value,
  onChange,
  onComplete,
  length = 6,
  disabled = false,
  autoFocus = false,
  invalid = false,
  id,
}) => {
  const refs = useRef<(HTMLInputElement | null)[]>([]);

  // Last code passed to onComplete, so the same code isn't
  // submitted twice (e.g. re-typing the same last digit).
  const completedRef = useRef<string | null>(null);

  // Empty boxes are stored as spaces so later digits keep their place.
  const digits = Array.from({ length }, (_, index) =>
    (value[index] ?? "").trim(),
  );

  const focusBox = (index: number) => {
    const box = refs.current[Math.max(0, Math.min(length - 1, index))];
    box?.focus();
    box?.select();
  };

  const commit = (next: string[]) => {
    const code = next
      .map((digit) => digit || " ")
      .join("")
      .slice(0, length)
      .trimEnd();

    onChange(code);

    if (next.includes("")) {
      completedRef.current = null;
    } else if (completedRef.current !== code) {
      completedRef.current = code;
      onComplete?.(code);
    }
  };

  // Put digits in starting at `start` (typing or pasting).
  const fill = (start: number, text: string) => {
    const incoming = text.replace(/\D/g, "");

    if (!incoming) {
      return;
    }

    const next = [...digits];

    for (
      let offset = 0;
      offset < incoming.length && start + offset < length;
      offset++
    ) {
      next[start + offset] = incoming[offset];
    }

    commit(next);
    focusBox(start + incoming.length);
  };

  const handleKeyDown = (
    event: React.KeyboardEvent<HTMLInputElement>,
    index: number,
  ) => {
    if (event.key === "Backspace") {
      event.preventDefault();

      const next = [...digits];

      if (next[index]) {
        next[index] = "";
        commit(next);
      } else if (index > 0) {
        next[index - 1] = "";
        commit(next);
        focusBox(index - 1);
      }
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      focusBox(index - 1);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      focusBox(index + 1);
    }
  };

  return (
    <div
      role="group"
      aria-label="Verification code"
      className="flex w-full justify-center"
    >
      <div className="otp-group">
        {digits.map((digit, index) => (
          <input
            key={index}
            ref={(element) => {
              refs.current[index] = element;
            }}
            id={index === 0 ? id : undefined}
            type="text"
            inputMode="numeric"
            autoComplete={index === 0 ? "one-time-code" : "off"}
            pattern="[0-9]*"
            maxLength={length}
            aria-label={`Digit ${index + 1} of ${length}`}
            aria-invalid={invalid || undefined}
            autoFocus={autoFocus && index === 0}
            disabled={disabled}
            value={digit}
            onFocus={(event) => event.target.select()}
            onChange={(event) => {
              const raw = event.target.value;

              // Typed over a filled box without selecting: keep the new digit.
              const text =
                raw.length === 2 && digit
                  ? raw.startsWith(digit)
                    ? raw.slice(1)
                    : raw.slice(0, 1)
                  : raw;

              if (!text) {
                const next = [...digits];
                next[index] = "";
                commit(next);
                return;
              }

              fill(index, text);
            }}
            onKeyDown={(event) => handleKeyDown(event, index)}
            onPaste={(event) => {
              event.preventDefault();
              fill(0, event.clipboardData.getData("text"));
            }}
            className="otp-slot size-10 text-center text-sm font-medium tabular-nums disabled:cursor-not-allowed disabled:opacity-50"
          />
        ))}
      </div>
    </div>
  );
};

export default OtpInput;
