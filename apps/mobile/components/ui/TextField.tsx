import React, { useEffect, useImperativeHandle, useRef, useState } from "react";
import { AccessibilityInfo, Platform, TextInput, View, type TextInputProps } from "react-native";
import { CircleAlert, Eye, EyeOff } from "lucide-react-native";
import { radius, space } from "@/constants/theme";
import { Copy } from "./Copy";
import { IconButton } from "./IconButton";
import { ICON_STROKE, TARGET, textStyle, useTheme, textCursor } from "./theme";

type Props = Omit<TextInputProps, "style" | "editable" | "secureTextEntry" | "accessibilityLabel" | "accessibilityHint" | "placeholderTextColor"> & {
  label: string; hint?: string;
  /** Shown under the field and spoken once when it appears. */
  error?: string;
  optional?: boolean; disabled?: boolean; secure?: boolean; shape?: "field" | "pill"; ref?: React.Ref<TextInput>;
};

/** Android shows no keyboard for a field that takes focus before its window can answer, as one in a sheet does. */
const WINDOW_READY = 300;

/** Any text entry, with a label that stays visible. `maxLength` also shows a count. */
export function TextField({ label, hint, error, optional, disabled, secure, shape = "field", multiline, maxLength, value = "", onFocus, onBlur, ref, autoFocus, ...input }: Props) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  const [shown, setShown] = useState(false);
  const field = useRef<TextInput>(null);
  useImperativeHandle(ref, () => field.current!, []);
  const late = Platform.OS === "android" && !!autoFocus;
  useEffect(() => {
    if (!late) return;
    const timer = setTimeout(() => field.current?.focus(), WINDOW_READY);
    return () => clearTimeout(timer);
  }, [late]);
  useEffect(() => { if (error && Platform.OS === "ios") AccessibilityInfo.announceForAccessibility(error); }, [error]);
  const note = error ?? hint;
  return <View style={{ gap: 6, opacity: disabled ? 0.45 : 1 }}>
    <View accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <Copy>{label}{optional ? <Copy tone="tertiary"> (optional)</Copy> : null}</Copy>
    </View>
    <View style={{
      minHeight: 48, flexDirection: "row", alignItems: multiline ? "flex-start" : "center", borderWidth: 1,
      borderRadius: shape === "pill" ? radius.pill : radius.md, paddingHorizontal: shape === "pill" ? 6 : 0, backgroundColor: colors.bgPanel,
      borderColor: error ? colors.danger : colors.borderStrong, outlineColor: colors.focus, outlineWidth: focused ? 2 : 0, outlineOffset: -1,
    }}>
      <TextInput {...input} ref={field} autoFocus={autoFocus && !late} value={value} multiline={multiline} maxLength={maxLength} editable={!disabled} secureTextEntry={secure && !shown}
        accessibilityLabel={optional ? `${label}, optional` : label} accessibilityHint={note} accessibilityState={{ disabled: !!disabled }} placeholderTextColor={colors.fgTertiary} {...textCursor(colors.accent)}
        onFocus={event => { setFocused(true); onFocus?.(event); }} onBlur={event => { setFocused(false); onBlur?.(event); }}
        style={[textStyle("body"), { flex: 1, lineHeight: multiline ? 22.5 : undefined, minHeight: multiline ? 88 : TARGET, paddingHorizontal: space.s3, paddingVertical: 11, textAlignVertical: multiline ? "top" : "center", color: colors.fg }]} />
      {secure ? <IconButton icon={shown ? EyeOff : Eye} label={shown ? "Hide password" : "Show password"} disabled={disabled} onPress={() => setShown(!shown)} /> : null}
    </View>
    {note || maxLength ? <View style={{ flexDirection: "row", justifyContent: "space-between", gap: space.s3 }}>
      <View accessibilityLiveRegion={error ? "polite" : "none"} style={{ flex: 1, flexDirection: "row", gap: 6 }}>
        {error ? <View style={{ marginTop: 2 }}><CircleAlert size={14} strokeWidth={ICON_STROKE} color={colors.danger} /></View> : null}
        {note ? <Copy role="meta" tone={error ? "danger" : "tertiary"} style={{ flexShrink: 1 }}>{note}</Copy> : null}
      </View>
      {maxLength ? <Copy role="meta" tone="tertiary">{`${value.length} of ${maxLength}`}</Copy> : null}
    </View> : null}
  </View>;
}
