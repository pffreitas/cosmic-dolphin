import React from "react";
import { Alert, View } from "react-native";
import { ClipboardPaste, ExternalLink } from "lucide-react-native";
import { openBrowserAsync } from "expo-web-browser";
import type { ProcessingFailureCode } from "@cosmic-dolphin/api-client";
import { space } from "@/constants/theme";
import { Button } from "./ui/Button";
import { Copy } from "./ui/Copy";
import { Notice } from "./ui/Notice";

const reasons: Record<ProcessingFailureCode, string> = {
  paywall: "it needs a subscription",
  auth: "it asks you to sign in",
  blocked: "the site didn't let Cosmic read it",
  empty: "the page had no article text",
  unsupported: "Cosmic can't read this kind of page yet",
  unavailable: "the page wasn't available",
  provider: "Cosmic couldn't reach it just now",
};
export function openOriginal(url: string) {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") throw new Error("Invalid source");
    void openBrowserAsync(url).catch(() => Alert.alert("Could not open original", "Please try again."));
  } catch { Alert.alert("Could not open original", "Please try again."); }
}
/** Why Cosmic has no brief for a save, and the ways to get one. */
export function BookmarkFailure({ code, url, page, privateLink, onPaste, onRetry }: {
  code?: ProcessingFailureCode | null; url: string; page?: boolean; privateLink?: boolean;
  onPaste: () => void; onRetry: () => void;
}) {
  const reason = code && reasons[code];
  if (!reason) return <Notice tone="error" action="Retry" onAction={onRetry}>The brief could not be prepared. Your original link is still available.</Notice>;
  const size = page ? "normal" : "small";
  const main = page ? "primary" : "secondary";
  return <View style={{ gap: space.s3 }} accessibilityLiveRegion="polite">
    <Copy tone="secondary">{`Cosmic couldn't read this page because ${reason}. Your link is safe.`}</Copy>
    {page ? <Copy tone="secondary">Nothing is guessed from the headline.</Copy> : null}
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.s3 }}>
      <Button size={size} icon={ExternalLink} variant={code === "provider" ? "secondary" : main} onPress={() => openOriginal(url)}>Open original</Button>
      {code === "provider" ? <Button size={size} variant={main} onPress={onRetry}>Try again</Button> : !privateLink ? <Button size={size} icon={ClipboardPaste} onPress={onPaste}>Paste the text</Button> : null}
    </View>
  </View>;
}
