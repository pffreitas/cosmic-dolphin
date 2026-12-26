import React, { useEffect, useState } from "react";
import { Image, View } from "react-native";
import { ImageOff } from "lucide-react-native";
import { Copy } from "@/components/ui/Copy";
import { ICON_STROKE, useTheme } from "@/components/ui/theme";
import { radius } from "@/constants/theme";

/** A picture from the article. Its frame never changes size, so the text below never jumps. */
export function ReaderImage({ image }: { image: { url: string; title?: string; description?: string } }) {
  const { colors } = useTheme();
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [image.url]);
  return <View style={{ gap: 6 }}>
    <View style={{ width: "100%", aspectRatio: 16 / 9, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, overflow: "hidden", backgroundColor: colors.bgSubtle }}>
      {failed ? <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 6 }}>
        <ImageOff size={20} strokeWidth={ICON_STROKE} color={colors.fgTertiary} />
        <Copy tone="tertiary">{"This picture couldn't load."}</Copy>
      </View> : <Image source={{ uri: image.url }} accessible accessibilityRole="image" accessibilityLabel={image.description || image.title || "Picture from the article"}
        onError={() => setFailed(true)} style={{ width: "100%", height: "100%" }} resizeMode="cover" />}
    </View>
    {image.title ? <Copy role="meta" tone="secondary">{image.title}</Copy> : null}
  </View>;
}
