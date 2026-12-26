import React from "react";
import {
  Image,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { ChevronLeft, Search } from "lucide-react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BrandMark } from "@/components/BrandMark";
import { CONTROL_SCALE, ICON_STROKE, TARGET } from "@/components/ui/theme";
import { StarfieldHeaderTheme, useTheme } from "@/hooks/useTheme";
import { colors as palette, radius, space } from "@/constants/theme";
import { sansFont, textStyle } from "@/constants/fonts";
import { useNativeSearch } from "@/contexts/SearchContext";

const HEADER_HEIGHT = 72;
const MARK_SIZE = 44;
/** 46 on iPhone; Android needs the field to reach its 48dp target. */
export const FIELD_HEIGHT = Math.max(46, TARGET);

/** Where Search says it was opened from. Only Home owns the mark. */
export type HeaderPlace = "home" | "library";

/**
 * The star-field bar behind every page. The leading slot has a fixed width, so the
 * search field starts at the same point everywhere and stays put between pages.
 */
export function HeaderFrame({
  leading,
  children,
  trailing,
  onLayout,
}: {
  leading: React.ReactNode;
  children: React.ReactNode;
  trailing?: React.ReactNode;
  onLayout?: () => void;
}) {
  const insets = useSafeAreaInsets();
  return (
    <StarfieldHeaderTheme.Provider value>
      <View testID="app-header" style={headerStyles.header} onLayout={onLayout}>
        <View
          pointerEvents="none"
          accessible={false}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[headerStyles.plate, { top: -insets.top }]}
        >
          <Image
            source={require("@/assets/images/header-starfield.webp")}
            resizeMode="cover"
            fadeDuration={0}
            style={headerStyles.sky}
          />
        </View>
        <View style={headerStyles.leading}>{leading}</View>
        {children}
        {trailing}
      </View>
    </StarfieldHeaderTheme.Provider>
  );
}

export function HeaderMark() {
  return <BrandMark size={MARK_SIZE} />;
}

export function HeaderBack({
  label,
  onPress,
}: {
  label: string;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={space.s2}
      style={({ pressed }) => [
        headerStyles.back,
        { opacity: pressed ? 0.6 : 1 },
      ]}
    >
      <ChevronLeft size={24} strokeWidth={ICON_STROKE} color={colors.skyFg} />
    </Pressable>
  );
}

/** The header for every signed-in page: the mark or Back, then search. */
export function AppHeader({
  place,
  onBack,
  backLabel = "Go back",
  title,
  trailing,
}: {
  place?: HeaderPlace;
  onBack: () => void;
  backLabel?: string;
  /** Replaces search where there is no Library to search, such as signed out. */
  title?: string;
  trailing?: React.ReactNode;
}) {
  useFocusEffect(
    React.useCallback(() => {
      const entry = StatusBar.pushStackEntry({
        barStyle: "light-content",
        backgroundColor: palette.light.skyBg,
        translucent: false,
      });
      return () => StatusBar.popStackEntry(entry);
    }, []),
  );
  return (
    <HeaderFrame
      leading={
        place === "home" ? (
          <HeaderMark />
        ) : (
          <HeaderBack label={backLabel} onPress={onBack} />
        )
      }
      trailing={trailing}
    >
      {title ? <HeaderTitle>{title}</HeaderTitle> : <SearchLink from={place} />}
    </HeaderFrame>
  );
}

function HeaderTitle({ children }: { children: string }) {
  const { colors } = useTheme();
  return (
    <Text
      accessibilityRole="header"
      maxFontSizeMultiplier={CONTROL_SCALE}
      style={[textStyle("title3"), headerStyles.title, { color: colors.skyFg }]}
    >
      {children}
    </Text>
  );
}

/** Looks like the Search page's field, which takes its place when pressed. */
function SearchLink({ from = "page" }: { from?: HeaderPlace | "page" }) {
  const { colors } = useTheme();
  const router = useRouter();
  const { controller } = useNativeSearch();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Search all your saves"
      onPress={() => {
        controller.fresh();
        router.push({ pathname: "/search", params: { from } });
      }}
      style={({ pressed }) => [
        headerStyles.field,
        headerStyles.glass,
        headerStyles.fieldContent,
        { borderColor: colors.skyFieldBorder },
        pressed && { backgroundColor: palette.dark.navSheen },
      ]}
    >
      <Search size={18} strokeWidth={ICON_STROKE} color={colors.skyMuted} />
      <Text
        numberOfLines={1}
        maxFontSizeMultiplier={CONTROL_SCALE}
        style={[
          textStyle("title3"),
          headerStyles.fieldText,
          headerStyles.placeholder,
          { color: colors.skyMuted },
        ]}
      >
        Search your saves
      </Text>
    </Pressable>
  );
}

export const headerStyles = StyleSheet.create({
  header: {
    zIndex: 30,
    minHeight: HEADER_HEIGHT,
    flexDirection: "row",
    alignItems: "center",
    paddingRight: space.s3,
  },
  plate: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: palette.light.skyBg,
    borderBottomLeftRadius: radius.masthead,
    borderBottomRightRadius: radius.masthead,
    overflow: "hidden",
  },
  sky: { width: "100%", height: "100%" },
  leading: {
    width: MARK_SIZE + space.s3 + space.s2,
    paddingLeft: space.s3,
    flexShrink: 0,
  },
  back: {
    width: MARK_SIZE,
    height: MARK_SIZE,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    flex: 1,
    fontFamily: sansFont(600),
    lineHeight: 22,
  },
  field: { flex: 1, minWidth: 0, minHeight: FIELD_HEIGHT },
  glass: {
    backgroundColor: palette.dark.navPill,
    borderWidth: 1,
    borderRadius: radius.masthead,
  },
  fieldContent: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.s2,
    paddingLeft: 14,
    paddingRight: space.s2,
  },
  fieldText: {
    fontFamily: sansFont(),
    lineHeight: 21.6,
  },
  placeholder: { flexShrink: 1 },
});
