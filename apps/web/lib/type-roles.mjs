// Generated from docs/design-system/tokens.json by `bun run tokens`. Do not edit.

/** Every `type-*` class there is, without the prefix. */
export const TYPE_CLASSES = ["lead","lead-narrow","title-1","page","title-2","title-3","reader","body","body-sm","meta","section","label","quote"];

/** Added to Tailwind's components layer, so a utility beside a role wins. */
export const TYPE_RULES = {
  ".type-lead": {
    "font-family": "var(--cd-font-serif),Georgia,\"Times New Roman\",serif",
    "font-size": "2.25rem",
    "line-height": "1.12",
    "font-weight": "600",
    "letter-spacing": "-0.022em",
    "@media not all and (min-width: 640px)": {
      "font-size": "1.75rem"
    }
  },
  ".type-lead-narrow": {
    "font-size": "1.75rem"
  },
  ".type-title-1": {
    "font-family": "var(--cd-font-serif),Georgia,\"Times New Roman\",serif",
    "font-size": "2.75rem",
    "line-height": "1.1",
    "font-weight": "600",
    "letter-spacing": "-0.022em",
    "@media not all and (min-width: 640px)": {
      "font-size": "2rem"
    }
  },
  ".type-page": {
    "font-family": "var(--cd-font-serif),Georgia,\"Times New Roman\",serif",
    "font-size": "1.75rem",
    "line-height": "1.15",
    "font-weight": "600",
    "letter-spacing": "-0.018em",
    "@media not all and (min-width: 640px)": {
      "font-size": "1.5rem"
    }
  },
  ".type-title-2": {
    "font-family": "var(--cd-font-serif),Georgia,\"Times New Roman\",serif",
    "font-size": "1.25rem",
    "line-height": "1.3",
    "font-weight": "600",
    "letter-spacing": "-0.01em"
  },
  ".type-title-3": {
    "font-family": "var(--cd-font-serif),Georgia,\"Times New Roman\",serif",
    "font-size": "1.0625rem",
    "line-height": "1.35",
    "font-weight": "600",
    "letter-spacing": "-0.006em"
  },
  ".type-reader": {
    "font-family": "var(--cd-font-serif),Georgia,\"Times New Roman\",serif",
    "font-size": "1.125rem",
    "line-height": "1.72",
    "font-weight": "400",
    "letter-spacing": "-0.006em",
    "@media not all and (min-width: 640px)": {
      "font-size": "1.0625rem"
    }
  },
  ".type-body": {
    "font-family": "var(--cd-font-sans),system-ui,-apple-system,\"Segoe UI\",sans-serif",
    "font-size": "0.9375rem",
    "line-height": "1.65",
    "font-weight": "400",
    "letter-spacing": "normal"
  },
  ".type-body-sm": {
    "font-family": "var(--cd-font-sans),system-ui,-apple-system,\"Segoe UI\",sans-serif",
    "font-size": "0.84375rem",
    "line-height": "1.55",
    "font-weight": "400",
    "letter-spacing": "normal"
  },
  ".type-meta": {
    "font-family": "var(--cd-font-sans),system-ui,-apple-system,\"Segoe UI\",sans-serif",
    "font-size": "0.78125rem",
    "line-height": "1.4",
    "font-weight": "400",
    "letter-spacing": "normal"
  },
  ".type-section": {
    "font-family": "var(--cd-font-sans),system-ui,-apple-system,\"Segoe UI\",sans-serif",
    "font-size": "0.8125rem",
    "line-height": "1",
    "font-weight": "600",
    "letter-spacing": "normal"
  },
  ".type-label": {
    "font-family": "var(--cd-font-sans),system-ui,-apple-system,\"Segoe UI\",sans-serif",
    "font-size": "0.75rem",
    "line-height": "1.3",
    "font-weight": "600",
    "letter-spacing": "normal"
  },
  ".type-quote": {
    "font-family": "var(--cd-font-serif),Georgia,\"Times New Roman\",serif",
    "font-size": "1.3125rem",
    "line-height": "1.55",
    "font-weight": "400",
    "letter-spacing": "-0.006em",
    "font-style": "italic"
  }
};
