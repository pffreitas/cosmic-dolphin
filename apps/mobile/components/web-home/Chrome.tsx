import React from "react";
import { Pressable, StatusBar, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import { TopBarAction } from "@/components/TopBar";
import { BrandMark } from "@/components/BrandMark";
import { useNativeSearch } from "@/contexts/SearchContext";
import { colors as palette, radius, space } from "@/constants/theme";
import { StarfieldHeaderTheme, useWebTheme } from "./theme";
import { StarfieldHeaderBackground } from "./StarfieldHeaderBackground";

type ToolbarProps = {
  reader?: "search" | "article";
  onError: (message: string) => void;
};
export function HomeToolbar({ reader }: ToolbarProps) {
  return (
    <StarfieldHeaderTheme.Provider value>
      <ToolbarControls reader={reader} />
    </StarfieldHeaderTheme.Provider>
  );
}
function ToolbarControls({ reader }: Pick<ToolbarProps, "reader">) {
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
        paddingHorizontal: space.s3,
        gap: space.s3,
        zIndex: 30,
      }}
    >
      <StarfieldHeaderBackground />
      {reader === "search" ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back to search"
          onPress={() => router.back()}
          style={({ pressed }) => ({
            minHeight: 44,
            flexDirection: "row",
            alignItems: "center",
            gap: space.s1,
            opacity: pressed ? 0.7 : 1,
          })}
        >
          <Ionicons name="chevron-back" size={22} color={colors.skyFg} />
          <Text
            style={{
              fontFamily: "InterSemibold",
              fontSize: 16,
              color: colors.skyFg,
            }}
          >
            Search
          </Text>
        </Pressable>
      ) : (
        <BrandMark size={32} />
      )}
      {reader ? (
        <View style={{ marginLeft: "auto" }}>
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
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Search all your saves"
          onPress={() => {
            controller.fresh();
            router.push({ pathname: "/search", params: { from: "home" } });
          }}
          style={({ pressed }) => ({
            flex: 1,
            minWidth: 0,
            height: 46,
            flexDirection: "row",
            alignItems: "center",
            gap: space.s2,
            paddingLeft: 14,
            paddingRight: space.s2,
            borderRadius: radius.masthead,
            borderWidth: 1,
            borderColor: colors.skyFieldBorder,
            backgroundColor: pressed
              ? palette.dark.navSheen
              : palette.dark.navPill,
          })}
        >
          <Ionicons name="search-outline" size={20} color={colors.skyFg} />
          <Text
            numberOfLines={1}
            style={{
              flexShrink: 1,
              fontFamily: "Inter",
              fontSize: 17,
              lineHeight: 21.6,
              includeFontPadding: false,
              color: colors.skyFg,
            }}
          >
            Search your saves
          </Text>
        </Pressable>
      )}
    </View>
  );
}
