import type { KeyboardEvent } from "react";

/**
 * Makes a non-button container (a card, a list row) operable by keyboard:
 * focusable, and activated by Enter or Space like a real button. Pair it
 * with a `role` ("button", "radio", ...) at the call site.
 *
 * Keys pressed inside nested controls (an input in the card) are ignored.
 */
export function pressableProps(onActivate: () => void) {
  return {
    tabIndex: 0,
    onClick: onActivate,
    onKeyDown: (e: KeyboardEvent) => {
      if (e.target !== e.currentTarget) return;
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        onActivate();
      }
    },
  };
}
