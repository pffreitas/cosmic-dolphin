// Generated from docs/design-system/tokens.json by `bun run tokens`. Do not edit.

/** Every `type-*` class there is, without the prefix. */
export const TYPE_CLASSES = ["lead","lead-narrow","title-1","page","title-2","title-3","reader","body","body-sm","meta","section","label","quote"];

/** Added to Tailwind's components layer, so a utility beside a role wins. */
export const TYPE_RULES = {
  ".type-lead": {
    "font-family": "var(--cd-font-serif),Georgia,\"Times New Roman\",serif",
    "font-size": "36px",
    "line-height": "1.12",
    "font-weight": "600",
    "letter-spacing": "-0.022em",
    "@media not all and (min-width: 640px)": {
      "font-size": "28px"
    }
  },
  ".type-lead-narrow": {
    "font-size": "28px"
  },
  ".type-title-1": {
    "font-family": "var(--cd-font-serif),Georgia,\"Times New Roman\",serif",
    "font-size": "44px",
    "line-height": "1.1",
    "font-weight": "600",
    "letter-spacing": "-0.022em",
    "@media not all and (min-width: 640px)": {
      "font-size": "32px"
    }
  },
  ".type-page": {
    "font-family": "var(--cd-font-serif),Georgia,\"Times New Roman\",serif",
    "font-size": "28px",
    "line-height": "1.15",
    "font-weight": "600",
    "letter-spacing": "-0.018em",
    "@media not all and (min-width: 640px)": {
      "font-size": "24px"
    }
  },
  ".type-title-2": {
    "font-family": "var(--cd-font-serif),Georgia,\"Times New Roman\",serif",
    "font-size": "20px",
    "line-height": "1.3",
    "font-weight": "600",
    "letter-spacing": "-0.01em"
  },
  ".type-title-3": {
    "font-family": "var(--cd-font-serif),Georgia,\"Times New Roman\",serif",
    "font-size": "17px",
    "line-height": "1.35",
    "font-weight": "600",
    "letter-spacing": "-0.006em"
  },
  ".type-reader": {
    "font-family": "var(--cd-font-serif),Georgia,\"Times New Roman\",serif",
    "font-size": "18px",
    "line-height": "1.72",
    "font-weight": "400",
    "letter-spacing": "-0.006em",
    "@media not all and (min-width: 640px)": {
      "font-size": "17px"
    }
  },
  ".type-body": {
    "font-family": "var(--cd-font-sans),system-ui,-apple-system,\"Segoe UI\",sans-serif",
    "font-size": "15px",
    "line-height": "1.65",
    "font-weight": "400",
    "letter-spacing": "normal"
  },
  ".type-body-sm": {
    "font-family": "var(--cd-font-sans),system-ui,-apple-system,\"Segoe UI\",sans-serif",
    "font-size": "13.5px",
    "line-height": "1.55",
    "font-weight": "400",
    "letter-spacing": "normal"
  },
  ".type-meta": {
    "font-family": "var(--cd-font-sans),system-ui,-apple-system,\"Segoe UI\",sans-serif",
    "font-size": "12.5px",
    "line-height": "1.4",
    "font-weight": "400",
    "letter-spacing": "normal"
  },
  ".type-section": {
    "font-family": "var(--cd-font-sans),system-ui,-apple-system,\"Segoe UI\",sans-serif",
    "font-size": "13px",
    "line-height": "1",
    "font-weight": "600",
    "letter-spacing": "normal"
  },
  ".type-label": {
    "font-family": "var(--cd-font-sans),system-ui,-apple-system,\"Segoe UI\",sans-serif",
    "font-size": "12px",
    "line-height": "1.3",
    "font-weight": "600",
    "letter-spacing": "normal"
  },
  ".type-quote": {
    "font-family": "var(--cd-font-serif),Georgia,\"Times New Roman\",serif",
    "font-size": "21px",
    "line-height": "1.55",
    "font-weight": "400",
    "letter-spacing": "-0.006em",
    "font-style": "italic"
  }
};
