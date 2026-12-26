import React, { useEffect, useMemo, useRef, useState } from "react";
import { Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, TextInput, useWindowDimensions, View } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { ScreenStack, ScreenStackItem } from "react-native-screens";
import { ChevronLeft, X } from "lucide-react-native";
import { radius, space } from "@/constants/theme";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { Copy } from "./Copy";
import { IconButton } from "./IconButton";
import { returnFocus, useKeyboardOpen, useTheme } from "./theme";

export type SheetProps = {
  title: string; visible: boolean;
  /** Called for the cross, a drag down, a tap outside and Android's Back on the first step. Never while `busy`. */
  onClose: () => void;
  children: React.ReactNode; footer?: React.ReactNode;
  /** Work is being saved: the sheet cannot be closed. */
  busy?: boolean;
  /** Names the step on show, in a sheet with several. A new step starts at its top, and one you go back to is where you left it. */
  step?: string;
  /** Shows Back beside the cross, for a second step. Android's Back does the same. */
  onBack?: () => void;
  /** The control that opened it. Screen readers return there. */
  anchor?: React.RefObject<View | null>;
  /** Called once it has left the screen. For a route that is only a sheet, so it can go back then. */
  onClosed?: () => void;
};

/** How long a sheet takes to leave, on both platforms. */
const LEAVES = 400;

/** A short task over the current screen. iOS draws the sheet itself; Android's is ours. */
export function Sheet(props: SheetProps) {
  const { visible, anchor, onClosed } = props;
  const closed = useRef(onClosed);
  closed.current = onClosed;
  const [wasVisible, setWasVisible] = useState(visible);
  useEffect(() => {
    if (wasVisible && !visible) returnFocus(anchor);
    setWasVisible(visible);
  }, [visible, wasVisible, anchor]);
  const shown = useRef(visible);
  useEffect(() => {
    if (visible) { shown.current = true; return; }
    if (!shown.current) return;
    shown.current = false;
    const timer = setTimeout(() => closed.current?.(), LEAVES);
    return () => clearTimeout(timer);
  }, [visible]);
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
  const { top } = useSafeAreaInsets();
  const keyboard = useKeyboardHeight();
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
        <View collapsable={false} style={{ maxHeight: Math.min(height * 0.86, height - keyboard - top - space.s4), paddingTop: space.s4 }}><Contents {...props} /></View>
      </ScreenStackItem> : null}
    </ScreenStack>
  </View>;
}

/** The system lifts a sheet above the keyboard, but only until it is full height. The rest is for the sheet to give up. */
function useKeyboardHeight() {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    const listeners = [
      Keyboard.addListener("keyboardWillShow", event => setHeight(event.endCoordinates.height)),
      Keyboard.addListener("keyboardWillHide", () => setHeight(0)),
    ];
    return () => listeners.forEach(listener => listener.remove());
  }, []);
  return height;
}

function DrawnSheet(props: SheetProps) {
  const { visible, busy = false, onClose, onBack } = props;
  const { colors } = useTheme();
  const still = useReducedMotion();
  const typing = useKeyboardOpen();
  const close = () => { if (!busy) onClose(); };
  return <Modal visible={visible} transparent animationType={still ? "none" : "slide"} onRequestClose={() => { if (onBack && !busy) onBack(); else close(); }}>
    {/* The window reaches behind Android's keyboard, so the sheet makes room itself. */}
    <KeyboardAvoidingView behavior="padding" enabled={typing} style={{ flex: 1, justifyContent: "flex-end", backgroundColor: colors.overlay }}>
      <Pressable style={StyleSheet.absoluteFill} onPress={close} accessible={false} importantForAccessibility="no" />
      <SafeAreaView edges={["bottom"]} accessibilityViewIsModal style={{ width: "100%", maxWidth: 640, maxHeight: "86%", alignSelf: "center", paddingTop: space.s2, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, backgroundColor: colors.bgPanel }}>
        <Contents {...props} />
      </SafeAreaView>
    </KeyboardAvoidingView>
  </Modal>;
}

function Contents({ title, children, footer, busy, step, onBack, onClose }: SheetProps) {
  const { colors } = useTheme();
  const scroll = useRef<ScrollView>(null);
  const content = useRef<View>(null);
  const tall = useRef(0);
  const places = useRef(new Map<string | undefined, number>());
  const start = useMemo(() => ({ x: 0, y: places.current.get(step) ?? 0 }), [step]);
  /** Less room than before means the keyboard came up. Keep the field you are in on the screen. */
  const keepFieldVisible = (height: number) => {
    const less = height < tall.current;
    tall.current = height;
    const field = TextInput.State.currentlyFocusedInput();
    if (less && field && content.current) field.measureLayout(content.current, (_x, y, _width, tallField) => scroll.current?.scrollTo({ y: Math.max(0, y + tallField + space.s4 - height) }), () => {});
  };
  return <>
    <View style={{ flexDirection: "row", alignItems: "center", gap: space.s2, paddingLeft: onBack ? space.s2 : 20, paddingRight: space.s2 }}>
      {onBack ? <IconButton icon={ChevronLeft} label="Back" disabled={busy} onPress={onBack} /> : null}
      <View style={{ flex: 1 }}><Copy role="title2" heading>{title}</Copy></View>
      <IconButton icon={X} label="Close" disabled={busy} onPress={onClose} />
    </View>
    <ScrollView key={step} ref={scroll} contentOffset={start} scrollEventThrottle={100} onScroll={event => { places.current.set(step, event.nativeEvent.contentOffset.y); }} onLayout={event => keepFieldVisible(event.nativeEvent.layout.height)} style={{ flexGrow: 0, flexShrink: 1 }} keyboardShouldPersistTaps="handled">
      <View ref={content} style={{ gap: space.s4, paddingHorizontal: 20, paddingTop: space.s2, paddingBottom: 20 }}>{children}</View>
    </ScrollView>
    {footer ? <View style={{ gap: space.s2, paddingHorizontal: 20, paddingTop: space.s3, paddingBottom: space.s4, borderTopWidth: 1, borderColor: colors.border }}>{footer}</View> : null}
  </>;
}
