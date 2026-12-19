import React, { useState } from "react";
import { useNavigationState } from "@react-navigation/native";
import { View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { HomeToolbar } from "@/components/web-home/Chrome";
import { FloatingNavigation } from "@/components/web-home/FloatingNavigation";
import { Copy } from "@/components/web-home/Primitives";
import { ThemePaletteScope } from "@/hooks/useTheme";
import { useWebTheme } from "@/components/web-home/theme";

export function DetailFrame({ children }: { children: React.ReactNode }) {
  const fromSearch = useNavigationState(
    (state) => state.routes[state.index - 1]?.name === "search",
  );
  const { colors } = useWebTheme();
  const [error, setError] = useState("");
  return (
    <ThemePaletteScope.Provider value="web">
      <SafeAreaView
        edges={["top"]}
        style={{ flex: 1, backgroundColor: colors.bg }}
      >
        <HomeToolbar
          onError={setError}
          reader={fromSearch ? "search" : "article"}
        />
        {error ? (
          <View accessibilityLiveRegion="polite" style={{ padding: 16 }}>
            <Copy style={{ color: colors.danger }}>{error}</Copy>
          </View>
        ) : null}
        {children}
        <FloatingNavigation homeActive={false} />
      </SafeAreaView>
    </ThemePaletteScope.Provider>
  );
}
