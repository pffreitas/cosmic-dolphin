import React, { useEffect, useState } from "react";
import { Platform, useWindowDimensions, View } from "react-native";
import { requireOptionalNativeModule } from "expo-modules-core";
import * as Clipboard from "expo-clipboard";
import { space } from "@/constants/theme";
import { Button } from "./ui/Button";
import { Copy } from "./ui/Copy";
import { TARGET, useTheme } from "./ui/theme";

/** Offers the link on the clipboard. Asks only whether there is one, and reads it only when you tap Paste. */
export function CopiedLink({ onPaste }: { onPaste: (value: string) => void }) {
  const [available, setAvailable] = useState(false);
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  useEffect(() => {
    if (Platform.OS === "ios" && !Clipboard.isPasteButtonAvailable) return;
    let active = true;
    const detect = async () => {
      const hasUrl = Platform.OS === "ios" ? await Clipboard.hasUrlAsync() : Platform.OS === "android" ? await requireOptionalNativeModule<{ hasUrl: () => Promise<boolean> }>("CosmicClipboardUrl")?.hasUrl() : false;
      if (active) setAvailable(hasUrl === true);
    };
    void detect().catch(() => {});
    const subscription = Clipboard.addClipboardListener?.(() => { void detect().catch(() => {}); });
    return () => { active = false; subscription?.remove(); };
  }, []);
  if (!available) return null;
  return <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: space.s3 }}>
    <Copy tone="secondary" style={{ flexShrink: 1 }}>Paste copied link</Copy>
    {Platform.OS === "ios"
      // Apple's own button: with it, iOS does not ask whether the app may read the clipboard.
      ? <Clipboard.ClipboardPasteButton accessibilityLabel="Paste" acceptedContentTypes={["url"]} foregroundColor={colors.accentFg} backgroundColor={colors.accentFill}
        style={{ width: 112 * Math.max(1, fontScale), height: TARGET * Math.max(1, fontScale) }} onPress={event => { if (event.type === "text") onPaste(event.text); }} />
      : <Button onPress={() => { void Clipboard.getStringAsync().then(onPaste).catch(() => {}); }}>Paste</Button>}
  </View>;
}
