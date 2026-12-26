import { useEffect, useState } from "react";
import { AccessibilityInfo, Keyboard, Platform, type View, type ViewStyle } from "react-native";

export { sansFont, textStyle } from "@/constants/fonts";
export { useTheme } from "@/hooks/useTheme";

/** Page margin. */
export const GUTTER = 16;
/** Space under a page, so its last row clears the floating menu. */
export const NAV_CLEARANCE = 112;
/** Labels inside a control stop growing here and wrap. Content text has no limit. */
export const CONTROL_SCALE = 1.3;
/** iOS's accessibility text sizes start above 1.35. From here, things that sat side by side go under each other. */
export const LARGEST_TEXT = 1.5;
/** Smallest touch target: 44pt on iPhone, 48dp on Android. */
export const TARGET = Platform.OS === "android" ? 48 : 44;
export const ICON_STROKE = 1.7;

/** A text input's cursor, selection and Android handles. Android draws the selection as given, so it is let through there. */
export function textCursor(accent: string) {
  return { cursorColor: accent, selectionHandleColor: accent, selectionColor: Platform.OS === "android" ? `${accent}66` : accent };
}

/**
 * Whether the keyboard is up. Android draws edge to edge, so its keyboard covers the window and a view has to make room.
 * Make it only while this is true: React Native's KeyboardAvoidingView keeps part of the room after Android's keyboard goes.
 */
export function useKeyboardOpen() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const listeners = [Keyboard.addListener("keyboardDidShow", () => setOpen(true)), Keyboard.addListener("keyboardDidHide", () => setOpen(false))];
    return () => listeners.forEach(listener => listener.remove());
  }, []);
  return open;
}

/** All a caller may set on a part. Colour, size and shape belong to the part. */
export type Placement = Pick<ViewStyle, "alignSelf" | "flex" | "flexGrow" | "flexShrink" | "margin" | "marginTop" | "marginBottom" | "marginLeft" | "marginRight" | "marginHorizontal" | "marginVertical">;

/** Sends VoiceOver and TalkBack back to the control that opened a menu or sheet. */
export function returnFocus(ref?: React.RefObject<View | null>) {
  if (ref?.current) AccessibilityInfo.sendAccessibilityEvent(ref.current, "focus");
}
