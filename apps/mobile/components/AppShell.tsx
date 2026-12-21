import React from "react";
import { View } from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { AppHeader, type HeaderPlace } from "@/components/AppHeader";
import { useTheme } from "@/hooks/useTheme";

/**
 * The frame every signed-in page sits in. Pages choose what goes inside it, never the
 * header itself. Search is the one exception: it types into the same HeaderFrame.
 */
export function AppShell({
  children,
  place,
  backLabel,
  title,
  trailing,
  contained = false,
}: {
  children: React.ReactNode;
  /** Names the page for Search. Home shows the mark instead of Back. */
  place?: HeaderPlace;
  backLabel?: string;
  title?: string;
  trailing?: React.ReactNode;
  /** Keeps the page in one readable column on wide screens. */
  contained?: boolean;
}) {
  const { colors } = useTheme();
  const router = useRouter();
  const back = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/(tabs)");
  };
  return (
    <SafeAreaView
      edges={["top", "left", "right"]}
      style={{ flex: 1, backgroundColor: colors.bg }}
    >
      <AppHeader
        place={place}
        onBack={back}
        backLabel={backLabel}
        title={title}
        trailing={trailing}
      />
      {contained ? (
        <View
          style={{
            flex: 1,
            width: "100%",
            maxWidth: 760,
            alignSelf: "center",
          }}
        >
          {children}
        </View>
      ) : (
        children
      )}
    </SafeAreaView>
  );
}
