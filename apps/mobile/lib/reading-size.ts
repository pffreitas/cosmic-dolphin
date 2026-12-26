import { type } from "@/constants/theme";

export const READING_SIZES = [{ label: "Default", value: "default" }, { label: "Large", value: "large" }, { label: "Larger", value: "larger" }] as const;

/** The size of an article's text for each choice, before the phone's own text size. */
export const READING_SIZE: Record<(typeof READING_SIZES)[number]["value"], number> = { default: type.reader.fontSize, large: 20, larger: 24 };
