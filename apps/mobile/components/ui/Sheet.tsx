import React, { useEffect, useState } from "react";
import { Modal, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ScreenStack, ScreenStackItem } from "react-native-screens";
import { ChevronLeft, X } from "lucide-react-native";
import { radius, space } from "@/constants/theme";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { Copy } from "./Copy";
import { IconButton } from "./IconButton";
import { returnFocus, useTheme } from "./theme";

export type SheetProps = {
  title: string; visible: boolean;
  /** Called for the cross, a drag down, a tap outside and Android's Back. Never while `busy`. */
  onClose: () => void;
  children: React.ReactNode; footer?: React.ReactNode;
  /** Work is being saved: the sheet cannot be closed. */
  busy?: boolean;
  /** Shows Back instead of the cross, for a second step. */
  onBack?: () => void;
  /** The control that opened it. Screen readers return there. */
  anchor?: React.RefObject<View | null>;
};

/** A short task over the current screen. iOS draws the sheet itself; Android's is ours. */
export function Sheet(props: SheetProps) {
  const { visible, anchor } = props;
  const [wasVisible, setWasVisible] = useState(visible);
  useEffect(() => {
    if (wasVisible && !visible) returnFocus(anchor);
    setWasVisible(visible);
  }, [visible, wasVisible, anchor]);
  return Platform.OS === "ios" ? <SystemSheet {...props} /> : <DrawnSheet {...props} />;
}

/** The system needs its sheet removed first and its stack kept until the sheet has slid away. */
const SLIDE_AWAY = 600;
/** Before iOS 26 a sheet has no material of its own. */
const GLASS = Platform.OS === "ios" && parseInt(String(Platform.Version), 10) >= 26;

function SystemSheet(props: SheetProps) {
  const { visible, busy = false, onClose } = props;
  const { colors } = useTheme();
  const { height } = useWindowDimensions();
  const [mounted, setMounted] = useState(visible);
  useEffect(() => {
    if (visible) { setMounted(true); return; }
    const timer = setTimeout(() => setMounted(false), SLIDE_AWAY);
    return () => clearTimeout(timer);
  }, [visible]);
  if (!visible && !mounted) return null;
  return <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
    {/* While the sheet slides away, the page below already answers. */}
    <ScreenStack style={StyleSheet.absoluteFill} pointerEvents={visible ? "box-none" : "none"}>
      <ScreenStackItem screenId="page" activityState={2} headerConfig={{ hidden: true }} style={StyleSheet.absoluteFill} contentStyle={{ backgroundColor: "transparent" }}><View /></ScreenStackItem>
      {visible ? <ScreenStackItem screenId="sheet" activityState={2} headerConfig={{ hidden: true }} style={StyleSheet.absoluteFill} contentStyle={GLASS ? undefined : { backgroundColor: colors.bgPanel }}
        stackPresentation="formSheet" sheetAllowedDetents="fitToContents" sheetGrabberVisible gestureEnabled={!busy} onDismissed={onClose}>
        {/* Kept as a native view: the library resizes a scroll view it finds directly inside its sheet. */}
        <View collapsable={false} style={{ maxHeight: height * 0.86, paddingTop: space.s4 }}><Contents {...props} /></View>
      </ScreenStackItem> : null}
    </ScreenStack>
  </View>;
}

function DrawnSheet(props: SheetProps) {
  const { visible, busy = false, onClose } = props;
  const { colors } = useTheme();
  const still = useReducedMotion();
  const close = () => { if (!busy) onClose(); };
  return <Modal visible={visible} transparent animationType={still ? "none" : "slide"} onRequestClose={close}>
    <View style={{ flex: 1, justifyContent: "flex-end", backgroundColor: colors.overlay }}>
      <Pressable style={StyleSheet.absoluteFill} onPress={close} accessible={false} importantForAccessibility="no" />
      <SafeAreaView edges={["bottom"]} accessibilityViewIsModal style={{ width: "100%", maxWidth: 640, maxHeight: "86%", alignSelf: "center", paddingTop: space.s2, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, backgroundColor: colors.bgPanel }}>
        <Contents {...props} />
      </SafeAreaView>
    </View>
  </Modal>;
}

function Contents({ title, children, footer, busy, onBack, onClose }: SheetProps) {
  const { colors } = useTheme();
  return <>
    <View style={{ flexDirection: "row", alignItems: "center", gap: space.s2, paddingLeft: onBack ? space.s2 : 20, paddingRight: space.s2 }}>
      {onBack ? <IconButton icon={ChevronLeft} label="Back" disabled={busy} onPress={onBack} /> : null}
      <View style={{ flex: 1 }}><Copy role="title2" heading>{title}</Copy></View>
      <IconButton icon={X} label="Close" disabled={busy} onPress={onClose} />
    </View>
    <ScrollView style={{ flexGrow: 0, flexShrink: 1 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: space.s4, paddingHorizontal: 20, paddingTop: space.s2, paddingBottom: 20 }}>{children}</ScrollView>
    {footer ? <View style={{ gap: space.s2, paddingHorizontal: 20, paddingTop: space.s3, paddingBottom: space.s4, borderTopWidth: 1, borderColor: colors.border }}>{footer}</View> : null}
  </>;
}
