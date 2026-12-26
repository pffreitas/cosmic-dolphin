import React from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import { textStyle } from "@/constants/fonts";
import { radius, space } from "@/constants/theme";
import { useControlFocus } from "@/hooks/useControlFocus";
import { PRESSED_OPACITY, useTheme } from "@/hooks/useTheme";

/**
 * A 44px touch target around a 20px icon — the touch minimum from
 * foundations.md, which is larger than the pointer minimum for a reason.
 */
export function TopBarAction({
  icon,
  label,
  onPress,
  tint,
  avatar,
  appearance,
}: {
  icon: React.ComponentProps<typeof Ionicons>["name"];
  label: string;
  onPress: () => void;
  tint?: string;
  avatar?: { uri?: string; initial: string };
  appearance?: "starfield";
}) {
  const { colors } = useTheme();
  const { focusStyle, ...focusEvents } = useControlFocus();

  return (
    <Pressable
      {...focusEvents}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={space.s2}
      style={({ pressed }) => [
        styles.action,
        focusStyle,
        appearance === "starfield" && { outlineColor: colors.skyFg },
        { backgroundColor: pressed ? appearance === "starfield" ? colors.skyFieldActiveBg : colors.bgInset : "transparent" },
      ]}
    >
      {avatar ? (
        avatar.uri ? <Image source={{ uri: avatar.uri }} style={styles.avatar} /> :
          <View style={[styles.avatar, { backgroundColor: colors.accentFill }]}>
            <Text maxFontSizeMultiplier={1.3} style={[textStyle("label"), { color: colors.accentFg }]}>{avatar.initial}</Text>
          </View>
      ) : <Ionicons name={icon} size={20} color={tint ?? (appearance === "starfield" ? colors.skyFg : colors.fgSecondary)} />}
    </Pressable>
  );
}

/** The same pressed treatment for a filled control: dim, don't move. */
export function pressedOpacity(pressed: boolean) {
  return pressed ? PRESSED_OPACITY : 1;
}

const styles = StyleSheet.create({
  avatar: { width: 28, height: 28, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  action: {
    width: 44,
    height: 44,
    borderRadius: radius.sm,
    alignItems: "center",
    justifyContent: "center",
  },
});
