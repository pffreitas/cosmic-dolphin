import React, { useCallback, useEffect, useRef, useState } from "react";
import { AccessibilityInfo, BackHandler, Platform, ScrollView, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/Button";
import { Copy } from "@/components/ui/Copy";
import { GUTTER } from "@/components/ui/theme";
import { space } from "@/constants/theme";
import { useCaptures } from "@/contexts/CaptureContext";

/** Android receives a durable capture ID, never a second save or preview request. */
export default function ShareScreen() {
  const { captureId, noUrl, error, queued: phoneSaved } = useLocalSearchParams<{ captureId?: string; noUrl?: string; error?: string; queued?: string }>();
  const { captures, remove, retry } = useCaptures();
  const capture = captures.find(value => value.id === captureId);
  const queued = !!phoneSaved || !!capture && capture.entry.attempts > 0 &&
    ((capture.status === "failed" && capture.entry.failure === "retry") || capture.status === "queued");
  const [screenReader, setScreenReader] = useState(true);
  useEffect(() => {
    let mounted = true;
    void AccessibilityInfo.isScreenReaderEnabled().then(value => { if (mounted) setScreenReader(value); }).catch(() => {});
    const subscription = AccessibilityInfo.addEventListener("screenReaderChanged", setScreenReader);
    return () => { mounted = false; subscription.remove(); };
  }, []);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const closed = useRef(false);
  useEffect(() => { closed.current = false; }, [captureId, noUrl, error]);
  const close = useCallback(() => {
    if (closed.current) return;
    closed.current = true;
    clearTimeout(timer.current);
    if (Platform.OS === "android") BackHandler.exitApp();
  }, []);
  const rejected = capture?.entry.failure === "rejected";
  const message = noUrl ? "Cosmic Dolphin can only save links" : error ?? (rejected ? "Couldn't save this link" :
    (capture?.status === "saved" ? capture.alreadySaved ? "Already in your Library" : "Saved to Cosmic Dolphin" : queued ? "Saved on this phone. Cosmic reads it when you open the app." : "Saving…"));
  useEffect(() => {
    if (closed.current || Platform.OS !== "android" || screenReader || (capture?.status !== "saved" && !queued)) return;
    timer.current = setTimeout(close, 1500);
    return () => clearTimeout(timer.current);
  }, [capture?.status, captureId, queued, screenReader, close]);
  useEffect(() => {
    if (screenReader) AccessibilityInfo.announceForAccessibility(message);
  }, [message, screenReader]);
  return <AppShell place="home" title="Cosmic Dolphin" contained>
    <ScrollView contentContainerStyle={{ gap: space.s4, padding: GUTTER, paddingTop: space.s5, alignItems: "flex-start" }}>
      <View style={{ gap: space.s2, alignSelf: "stretch" }}>
        <View accessibilityLiveRegion="polite"><Copy role="page">{message}</Copy></View>
        {capture?.entry.url ? <Copy tone="secondary">{capture.entry.url}</Copy> : null}
        {capture?.status === "saved" && !capture.alreadySaved ? <Copy tone="secondary">You can close the tab now. Cosmic reads it next.</Copy> : null}
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.s2 }}>
        {capture?.status === "failed" && !rejected && captureId ? <Button variant="primary" onPress={() => retry(captureId)}>Try again</Button> : null}
        {(rejected || capture?.status === "failed") && captureId ? <Button onPress={() => remove(captureId)}>Remove</Button> : null}
        <Button onPress={close}>Close</Button>
      </View>
    </ScrollView>
  </AppShell>;
}
