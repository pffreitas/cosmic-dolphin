import React, { useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { textStyle } from "@/constants/fonts";
import { radius, space } from "@/constants/theme";
import { useControlFocus } from "@/hooks/useControlFocus";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { useTheme } from "@/hooks/useTheme";
import { TopBar, TopBarAction } from "@/components/TopBar";

export function Screen({
  children,
  title,
  onBack,
  actions,
  appearance,
}: {
  children: React.ReactNode;
  title: string;
  onBack?: () => void;
  actions?: React.ReactNode;
  appearance?: "home" | "starfield";
}) {
  const { colors } = useTheme();
  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: appearance === "home" ? colors.homeHeaderBg : colors.bg }}
      edges={["top", "left", "right"]}
    >
      <TopBar title={title} onBack={onBack} actions={actions} appearance={appearance} />
      <View
        style={{ flex: 1, width: "100%", maxWidth: 760, alignSelf: "center", ...(appearance === "home" ? { backgroundColor: colors.bg } : {}) }}
      >
        {children}
      </View>
    </SafeAreaView>
  );
}
export function PageHeading({
  title,
  subtitle,
}: {
  title: string;
  subtitle?: string;
}) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: space.s2, marginBottom: space.s5 }}>
      <Text
        accessibilityRole="header"
        style={[textStyle("title1"), { color: colors.fg }]}
      >
        {title}
      </Text>
      {subtitle ? (
        <Text style={[textStyle("bodySm"), { color: colors.fgSecondary }]}>
          {subtitle}
        </Text>
      ) : null}
    </View>
  );
}
export function Button({
  title,
  detail,
  onPress,
  primary,
  busy,
  disabled,
  icon,
  style,
}: {
  title: string;
  detail?: string;
  onPress: () => void;
  primary?: boolean;
  busy?: boolean;
  disabled?: boolean;
  icon?: React.ComponentProps<typeof Ionicons>["name"];
  style?: ViewStyle;
}) {
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();
  const [focused, setFocused] = useState(false);
  const foreground = primary ? colors.accentFg : colors.fg;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={detail ? `${title}, ${detail}` : title}
      accessibilityState={{ disabled: disabled || busy, busy }}
      disabled={disabled || busy}
      onPress={onPress}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={({ pressed }) => [
        styles.button,
        {
          outlineColor: colors.focus,
          outlineWidth: focused ? 2 : 0,
          outlineOffset: 2,
          borderRadius: primary ? radius.pill : radius.sm,
          borderWidth: primary ? 0 : StyleSheet.hairlineWidth,
          borderColor: colors.borderStrong,
          backgroundColor: primary ? colors.accent : colors.bgPanel,
          opacity: disabled ? 0.5 : pressed ? 0.7 : 1,
        },
        style,
      ]}
    >
      {busy ? (
        <ActivityIndicator color={foreground} size="small" animating={!reduceMotion} />
      ) : icon ? (
        <Ionicons name={icon} size={18} color={foreground} />
      ) : null}
      <Text
        maxFontSizeMultiplier={1.3}
        style={[
          textStyle("bodySm"),
          { color: foreground, fontFamily: "InterSemibold", flexShrink: 1 },
        ]}
      >
        {title}
      </Text>
      {detail ? (
        <Text maxFontSizeMultiplier={1.3} style={[textStyle("meta"), { color: foreground, flexShrink: 1 }]}>
          {detail}
        </Text>
      ) : null}
    </Pressable>
  );
}
export function Chip({
  label,
  selected,
  onPress,
  appearance,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  appearance?: "home";
}) {
  const { colors } = useTheme();
  const { focusStyle, ...focusEvents } = useControlFocus();
  return (
    <Pressable
      {...focusEvents}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={({ pressed }) => [
        styles.chip,
        focusStyle,
        appearance === "home" && { outlineColor: colors.homeHeaderFocus },
        {
          borderColor: appearance === "home" ? colors.homeHeaderBorder : colors.border,
          backgroundColor: selected
            ? appearance === "home" ? colors.homeHeaderFg : colors.accent
            : pressed
              ? appearance === "home" ? colors.homeHeaderPressed : colors.bgInset
              : appearance === "home" ? colors.homeHeaderBg : colors.bgPanel,
        },
      ]}
    >
      <Text
        maxFontSizeMultiplier={1.3}
        style={[
          textStyle("meta"),
          { color: appearance === "home" ? selected ? colors.homeHeaderBg : colors.homeHeaderFg : selected ? colors.accentFg : colors.fgSecondary },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}
export function Segments<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { label: string; value: T }[];
  value: T;
  onChange: (value: T) => void;
}) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState<T>();
  return (
    <View
      accessibilityRole="tablist"
      style={[styles.segments, { backgroundColor: colors.bgInset }]}
    >
      {options.map((option) => (
        <Pressable
          key={option.value}
          accessibilityRole="tab"
          accessibilityState={{ selected: value === option.value }}
          onPress={() => onChange(option.value)}
          onFocus={() => setFocused(option.value)}
          onBlur={() => setFocused(undefined)}
          style={[
            styles.segment,
            {
              outlineColor: colors.focus,
              outlineWidth: focused === option.value ? 2 : 0,
              outlineOffset: 2,
              backgroundColor:
                value === option.value ? colors.bgPanel : "transparent",
            },
          ]}
        >
          <Text
            maxFontSizeMultiplier={1.3}
            style={[
              textStyle("meta"),
              {
                color: value === option.value ? colors.fg : colors.fgSecondary,
              },
            ]}
          >
            {option.label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}
export function Notice({
  message,
  error = false,
  action,
  onAction,
}: {
  message: string;
  error?: boolean;
  action?: string;
  onAction?: () => void;
}) {
  const { colors } = useTheme();
  return (
    <View
      accessibilityLiveRegion="polite"
      style={[
        styles.notice,
        { borderColor: colors.border, backgroundColor: colors.bgSubtle },
      ]}
    >
      <Text
        style={[
          textStyle("bodySm"),
          { color: error ? colors.danger : colors.fgSecondary, flexGrow: 1, flexShrink: 1, flexBasis: space.s8 * 2 },
        ]}
      >
        {message}
      </Text>
      {action && onAction ? <Button title={action} onPress={onAction} /> : null}
    </View>
  );
}
export function EmptyState({
  title,
  description,
  action,
  onAction,
}: {
  title: string;
  description: string;
  action?: string;
  onAction?: () => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.empty}>
      <Text
        accessibilityRole="header"
        style={[textStyle("title2"), { color: colors.fg, textAlign: "center" }]}
      >
        {title}
      </Text>
      <Text
        style={[
          textStyle("bodySm"),
          { color: colors.fgSecondary, textAlign: "center" },
        ]}
      >
        {description}
      </Text>
      {action && onAction ? (
        <Button title={action} onPress={onAction} primary />
      ) : null}
    </View>
  );
}
export function SkeletonRows() {
  const { colors } = useTheme();
  return (
    <View accessible accessibilityLabel="Loading content" accessibilityRole="progressbar">
      {[0, 1, 2].map((i) => (
        <View
          key={i}
          style={{
            gap: space.s3,
            paddingVertical: space.s5,
            borderBottomWidth: StyleSheet.hairlineWidth,
            borderColor: colors.border,
          }}
        >
          {[55, 90, 80].map((width, n) => (
            <View
              key={n}
              style={{
                width: `${width}%`,
                height: n === 1 ? space.s5 : space.s3,
                backgroundColor: colors.bgInset,
                borderRadius: radius.xs,
              }}
            />
          ))}
        </View>
      ))}
    </View>
  );
}
export function Sheet({
  title,
  visible,
  onClose,
  children,
  footer,
  scrollable = true,
  closeLabel = "Close dialog",
  back = false,
}: {
  title: string;
  visible: boolean;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
  scrollable?: boolean;
  closeLabel?: string;
  back?: boolean;
}) {
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();
  return (
    <Modal
      visible={visible}
      transparent
      animationType={reduceMotion ? "none" : "slide"}
      onRequestClose={onClose}
    >
      <View style={[styles.scrim, { backgroundColor: colors.overlay }]}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityLabel="Dismiss dialog"
          accessibilityRole="button"
        />
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          style={styles.sheetWrap}
        >
          <SafeAreaView
            edges={["bottom"]}
            style={[styles.sheet, { backgroundColor: colors.bgPanel }]}
            accessibilityViewIsModal
          >
            <View style={styles.sheetHeader}>
              <Text
                accessibilityRole="header"
                style={[textStyle("title2"), { color: colors.fg, flex: 1 }]}
              >
                {title}
              </Text>
              <TopBarAction
                icon={back ? "chevron-back" : "close"}
                label={closeLabel}
                onPress={onClose}
              />
            </View>
            {scrollable ? (
              <ScrollView
                style={{ flexShrink: 1 }}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{
                  padding: space.s5,
                  paddingTop: space.s2,
                  gap: space.s4,
                }}
              >
                {children}
              </ScrollView>
            ) : (
              <View
                style={{
                  flexShrink: 1,
                  padding: space.s5,
                  paddingTop: space.s2,
                  gap: space.s3,
                }}
              >
                {children}
              </View>
            )}
            {footer ? (
              <View
                style={{
                  flexShrink: 0,
                  padding: space.s5,
                  paddingTop: space.s3,
                  borderTopWidth: StyleSheet.hairlineWidth,
                  borderColor: colors.border,
                }}
              >
                {footer}
              </View>
            ) : null}
          </SafeAreaView>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}
export const layout = StyleSheet.create({
  content: { padding: space.s5, paddingBottom: space.s7, gap: space.s4 },
  row: { flexWrap: "wrap", flexDirection: "row", alignItems: "center", gap: space.s2 },
  between: {
    flexWrap: "wrap",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.s2,
  },
  input: {
    minHeight: 48,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.md,
    padding: space.s3,
    ...textStyle("body"),
  },
  panel: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.md,
    padding: space.s4,
    gap: space.s3,
  },
});
const styles = StyleSheet.create({
  button: {
    flexWrap: "wrap",
    minHeight: 44,
    paddingHorizontal: space.s4,
    paddingVertical: space.s2,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: space.s2,
  },
  chip: {
    minHeight: 44,
    paddingHorizontal: space.s4,
    justifyContent: "center",
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  segments: {
    flexDirection: "row",
    borderRadius: radius.pill,
    padding: space.s1,
  },
  segment: {
    flex: 1,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: space.s2,
    borderRadius: radius.pill,
  },
  notice: {
    flexWrap: "wrap",
    padding: space.s3,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    gap: space.s2,
    flexDirection: "row",
    alignItems: "center",
  },
  empty: { paddingVertical: space.s7, gap: space.s4, alignItems: "center" },
  scrim: { flex: 1, justifyContent: "flex-end" },
  sheetWrap: { width: "100%", maxHeight: "85%" },
  sheet: {
    flexShrink: 1,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    maxHeight: "100%",
    width: "100%",
    maxWidth: 640,
    alignSelf: "center",
  },
  sheetHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: space.s5,
    paddingTop: space.s3,
  },
});
