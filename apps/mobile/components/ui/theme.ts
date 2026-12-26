import { AccessibilityInfo, Platform, type View, type ViewStyle } from "react-native";
import { webSansFont, webText } from "@/components/web-home/theme";

export { useTheme } from "@/hooks/useTheme";
export { webSansFont as sansFont, webText as textStyle };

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

/** All a caller may set on a part. Colour, size and shape belong to the part. */
export type Placement = Pick<ViewStyle, "alignSelf" | "flex" | "flexGrow" | "flexShrink" | "margin" | "marginTop" | "marginBottom" | "marginLeft" | "marginRight" | "marginHorizontal" | "marginVertical">;

/** Sends VoiceOver and TalkBack back to the control that opened a menu or sheet. */
export function returnFocus(ref?: React.RefObject<View | null>) {
  if (ref?.current) AccessibilityInfo.sendAccessibilityEvent(ref.current, "focus");
}
