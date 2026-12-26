import React, { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Platform, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CircleAlert, X } from "lucide-react-native";
import { radius, space, webEffects } from "@/constants/theme";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { Button } from "./Button";
import { Copy } from "./Copy";
import { IconButton } from "./IconButton";
import { GUTTER, ICON_STROKE, useTheme } from "./theme";

/** Space for the floating menu, above the phone's own bottom edge. */
const ABOVE_MENU = 72;

/**
 * Something worked, and can often be undone. Render it last in the screen.
 * It leaves after 4 seconds, or 8 with an action, and stays while a screen reader is on.
 */
export function Toast({ message, tone = "success", action, onAction, onClose }: {
  message?: string; tone?: "success" | "error"; onClose: () => void;
} & ({ action: string; onAction: () => void } | { action?: undefined; onAction?: undefined })) {
  const { colors, scheme } = useTheme();
  const still = useReducedMotion();
  const { bottom } = useSafeAreaInsets();
  const [spoken, setSpoken] = useState<boolean>();
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isScreenReaderEnabled().then(on => { if (active) setSpoken(on); }, () => { if (active) setSpoken(false); });
    const subscription = AccessibilityInfo.addEventListener("screenReaderChanged", setSpoken);
    return () => { active = false; subscription.remove(); };
  }, []);
  useEffect(() => { if (message && Platform.OS === "ios") AccessibilityInfo.announceForAccessibility(message); }, [message]);
  useEffect(() => {
    if (!message || spoken !== false) return;
    const timer = setTimeout(() => close.current(), action ? 8000 : 4000);
    return () => clearTimeout(timer);
  }, [message, action, spoken]);
  if (!message) return null;
  return <Animated.View key={message} entering={still ? undefined : FadeInDown.duration(220)} pointerEvents="box-none"
    style={{ position: "absolute", left: GUTTER, right: GUTTER, bottom: bottom + ABOVE_MENU }}>
    <View style={{ minHeight: 48, flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: space.s2, paddingVertical: 6, paddingLeft: 14, paddingRight: 6, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, backgroundColor: colors.bgPanel, boxShadow: webEffects[scheme].shadowPopover }}>
      {tone === "error" ? <CircleAlert size={17} strokeWidth={ICON_STROKE} color={colors.danger} /> : null}
      <View accessibilityLiveRegion="polite" style={{ flexGrow: 1, flexShrink: 1, flexBasis: 120, paddingVertical: 6 }}><Copy>{message}</Copy></View>
      {action ? <Button variant="ghost" onPress={onAction}>{action}</Button> : null}
      {spoken ? <IconButton icon={X} label="Close message" onPress={onClose} /> : null}
    </View>
  </Animated.View>;
}
