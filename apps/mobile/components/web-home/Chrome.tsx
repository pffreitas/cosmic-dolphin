import React from "react";
import { StatusBar, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { BrandMark } from "@/components/BrandMark";
import { TopBarAction } from "@/components/TopBar";
import { useNativeSearch } from "@/contexts/SearchContext";
import { StarfieldHeaderTheme, useWebTheme } from "./theme";
import { StarfieldHeaderBackground } from "./StarfieldHeaderBackground";

export function HomeToolbar(_props: { onError: (message: string) => void }) {
  return (
    <StarfieldHeaderTheme.Provider value>
      <ToolbarControls />
    </StarfieldHeaderTheme.Provider>
  );
}
function ToolbarControls() {
  const { colors } = useWebTheme();
  const router = useRouter();
  const { controller } = useNativeSearch();
  useFocusEffect(
    React.useCallback(() => {
      const entry = StatusBar.pushStackEntry({
        barStyle: "light-content",
        backgroundColor: colors.skyBg,
        translucent: false,
      });
      return () => StatusBar.popStackEntry(entry);
    }, [colors.skyBg]),
  );
  return (
    <View
      style={{
        minHeight: 72,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        paddingHorizontal: 12,
        zIndex: 30,
      }}
    >
      <StarfieldHeaderBackground />
      <BrandMark size={32} />
      <TopBarAction
        icon="search-outline"
        label="Search all your saves"
        appearance="starfield"
        onPress={() => {
          controller.fresh();
          router.push("/search");
        }}
      />
    </View>
  );
}
