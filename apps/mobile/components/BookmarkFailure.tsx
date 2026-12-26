import React, { useState } from "react";
import { View } from "react-native";
import { ClipboardPaste, ExternalLink } from "lucide-react-native";
import type { ProcessingFailureCode } from "@cosmic-dolphin/api-client";
import { space } from "@/constants/theme";
import { openOriginal, ORIGINAL_NOT_OPENED } from "@/lib/open-original";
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

/** Why Cosmic has no brief for a save, and the ways to get one. */
export function BookmarkFailure({ code, url, page, privateLink, busy, onPaste, onRetry }: {
  code?: ProcessingFailureCode | null; url: string;
  /** On the save's own page, which already offers the original above. */
  page?: boolean; privateLink?: boolean; busy?: boolean;
  onPaste: () => void; onRetry: () => void;
}) {
  const [notOpened, setNotOpened] = useState(false);
  const reason = code && reasons[code];
  if (!reason) return <Notice tone="error" action="Retry" busy={busy} onAction={onRetry}>The brief could not be prepared. Your original link is still available.</Notice>;
  const size = page ? "normal" : "small";
  return <View style={{ gap: space.s3 }} accessibilityLiveRegion="polite">
    <Copy tone="secondary">{`Cosmic couldn't read this page because ${reason}. Your link is safe.`}</Copy>
    {page ? <Copy tone="secondary">Nothing is guessed from the headline.</Copy> : null}
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.s3 }}>
      {page ? null : <Button size={size} icon={ExternalLink} onPress={() => { setNotOpened(false); void openOriginal(url).then(opened => setNotOpened(!opened)); }}>Open original</Button>}
      {code === "provider" ? <Button size={size} loading={busy} onPress={onRetry}>Try again</Button> : !privateLink ? <Button size={size} icon={ClipboardPaste} onPress={onPaste}>Paste the text</Button> : null}
    </View>
    {notOpened ? <Notice tone="error">{ORIGINAL_NOT_OPENED}</Notice> : null}
  </View>;
}
