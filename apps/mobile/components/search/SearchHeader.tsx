import React, { useState } from "react";
import {
  Image,
  Keyboard,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  type SharedValue,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BrandMark } from "@/components/BrandMark";
import { useNativeSearch } from "@/contexts/SearchContext";
import { normalizeSearchQuery } from "@/lib/search-history";
import { colors as palette, radius, space } from "@/constants/theme";
import { StarfieldHeaderTheme, useWebTheme } from "@/components/web-home/theme";

const HOME_HEIGHT = 72;
const FIELD_HEIGHT = 46;

type SearchHeaderProps = {
  inputRef: React.RefObject<TextInput>;
  filtersRef: React.RefObject<View>;
  onBack: () => void;
  onReady?: () => void;
  backLabel?: string;
  onFilters: () => void;
  filterCount: number;
  progress: SharedValue<number>;
};

export function SearchHeader(props: SearchHeaderProps) {
  return (
    <StarfieldHeaderTheme.Provider value>
      <SearchHeaderControls {...props} />
    </StarfieldHeaderTheme.Provider>
  );
}

function SearchHeaderControls({
  inputRef,
  filtersRef,
  onReady,
  onBack,
  backLabel = "Back to Home",
  onFilters,
  filterCount,
  progress,
}: SearchHeaderProps) {
  const { colors } = useWebTheme();
  const { state, controller } = useNativeSearch();
  const insets = useSafeAreaInsets();
  const [focused, setFocused] = useState(false);
  const height = useSharedValue(FIELD_HEIGHT + 5 + 44 + space.s2);
  const plateStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: (HOME_HEIGHT - height.value) * (1 - progress.value) },
    ],
  }));
  const barStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: space.s2 * (1 - progress.value) }],
  }));
  const logoStyle = useAnimatedStyle(() => ({
    opacity: 1 - progress.value,
    transform: [
      { translateX: space.s1 - space.s2 * progress.value },
      { scale: 1 - 0.08 * progress.value },
    ],
  }));
  const backStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateX: space.s2 * (1 - progress.value) }],
  }));
  const fieldStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: 10 * (1 - progress.value) }],
  }));
  const glassStyle = useAnimatedStyle(() => ({
    transform: [{ scaleX: 0.97 + 0.03 * progress.value }],
    transformOrigin: "left center",
  }));
  const scopeStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateY: -space.s2 * (1 - progress.value) }],
  }));

  const normalized = normalizeSearchQuery(state.draft);
  const showFind =
    !!normalized && (!state.intent || normalized !== state.intent.query);

  return (
    <View
      style={styles.header}
      onLayout={({ nativeEvent }) => {
        height.value = nativeEvent.layout.height;
        onReady?.();
      }}
    >
      <Animated.View
        pointerEvents="none"
        accessible={false}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={[
          { backgroundColor: colors.skyBg, top: -insets.top },
          styles.plate,
          plateStyle,
        ]}
      >
        <Image
          source={require("@/assets/images/header-starfield.webp")}
          resizeMode="cover"
          fadeDuration={0}
          style={styles.fill}
        />
      </Animated.View>
      <Animated.View style={[styles.bar, barStyle]}>
        <View style={styles.slot}>
          <Animated.View style={[styles.slotFill, logoStyle]}>
            <BrandMark size={32} />
          </Animated.View>
          <Animated.View
            testID="search-back"
            style={[styles.slotFill, backStyle]}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={backLabel}
              onPress={onBack}
              hitSlop={space.s2}
              style={styles.slotPressable}
            >
              <Ionicons name="chevron-back" size={24} color={colors.skyFg} />
            </Pressable>
          </Animated.View>
        </View>
        <Animated.View style={[styles.field, fieldStyle]}>
          <Animated.View
            style={[
              styles.glass,
              glassStyle,
              {
                borderColor: focused
                  ? colors.borderStrong
                  : colors.skyFieldBorder,
              },
            ]}
          />
          <View style={styles.fieldContent}>
            <Ionicons name="search-outline" size={20} color={colors.skyMuted} />
            <TextInput
              ref={inputRef}
              accessibilityLabel="Search all your saves"
              placeholder="Search your saves"
              placeholderTextColor={colors.skyMuted}
              value={state.draft}
              onChangeText={(text) => controller.draft(text)}
              onSubmitEditing={() => {
                Keyboard.dismiss();
                controller.submit();
              }}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              returnKeyType="search"
              autoCorrect={false}
              autoCapitalize="none"
              style={[styles.fieldText, { color: colors.skyFg }]}
            />
            {state.draft ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Clear search"
                onPress={() => {
                  controller.clear();
                  inputRef.current?.focus();
                }}
                style={styles.clear}
              >
                <View style={styles.clearBadge}>
                  <Ionicons name="close" size={16} color={colors.skyBg} />
                </View>
              </Pressable>
            ) : null}
          </View>
        </Animated.View>
        {showFind ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Find"
            onPress={() => {
              Keyboard.dismiss();
              controller.submit();
            }}
            style={({ pressed }) => [
              styles.find,
              {
                backgroundColor: pressed
                  ? palette.dark.navSheen
                  : "transparent",
              },
            ]}
          >
            <Text style={[styles.findText, { color: colors.skyFg }]}>Find</Text>
          </Pressable>
        ) : null}
      </Animated.View>
      <Animated.View testID="search-scope" style={[styles.scope, scopeStyle]}>
        <View style={styles.scopeLabel}>
          {filterCount ? (
            <Text style={[styles.scopeStrong, { color: colors.skyFg }]}>
              {filterCount} filter{filterCount === 1 ? "" : "s"} applied
            </Text>
          ) : (
            <>
              <Text style={[styles.scopeStrong, { color: colors.skyFg }]}>
                All your saves
              </Text>
              <Text style={[styles.scopeText, { color: colors.skyMuted }]}>
                Including Archive
              </Text>
            </>
          )}
        </View>
        <Pressable
          ref={filtersRef}
          accessibilityRole="button"
          accessibilityLabel={
            filterCount ? `Filters, ${filterCount} applied` : "Filters"
          }
          onPress={onFilters}
          style={({ pressed }) => [
            styles.filters,
            { opacity: pressed ? 0.7 : 1 },
          ]}
        >
          <Ionicons name="options-outline" size={18} color={colors.skyFg} />
          <Text style={[styles.filtersText, { color: colors.skyFg }]}>
            Filters
          </Text>
          {filterCount ? (
            <View style={[styles.badge, { backgroundColor: colors.skyFg }]}>
              <Text style={[styles.badgeText, { color: colors.skyBg }]}>
                {filterCount}
              </Text>
            </View>
          ) : null}
        </Pressable>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    position: "relative",
    zIndex: 30,
    paddingTop: 5,
    paddingRight: space.s3,
    paddingBottom: space.s2,
  },
  plate: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    borderBottomLeftRadius: radius.masthead,
    borderBottomRightRadius: radius.masthead,
    overflow: "hidden",
  },
  fill: { width: "100%", height: "100%" },
  bar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 0,
    minHeight: FIELD_HEIGHT,
  },
  slot: { width: 46, height: 46, flexShrink: 0 },
  slotFill: {
    position: "absolute",
    inset: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  slotPressable: {
    width: 46,
    height: 46,
    alignItems: "center",
    justifyContent: "center",
  },
  field: { flex: 1, minWidth: 0, minHeight: FIELD_HEIGHT },
  glass: {
    position: "absolute",
    inset: 0,
    backgroundColor: palette.dark.navPill,
    borderWidth: 1,
    borderRadius: radius.masthead,
  },
  fieldContent: {
    minHeight: FIELD_HEIGHT,
    flexDirection: "row",
    alignItems: "center",
    gap: space.s2,
    paddingLeft: 14,
    paddingRight: space.s2,
  },
  fieldText: {
    flex: 1,
    minWidth: 0,
    minHeight: FIELD_HEIGHT,
    padding: 0,
    fontFamily: "Inter",
    fontSize: 17,
    lineHeight: 21.6,
    includeFontPadding: false,
  },
  clear: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  clearBadge: {
    width: 30,
    height: 30,
    borderRadius: radius.pill,
    backgroundColor: palette.dark.skyMuted,
    alignItems: "center",
    justifyContent: "center",
  },
  find: {
    minWidth: 44,
    minHeight: 44,
    marginLeft: 6,
    paddingHorizontal: 4,
    borderRadius: radius.masthead,
    alignItems: "center",
    justifyContent: "center",
  },
  findText: { fontFamily: "InterSemibold", fontSize: 15, lineHeight: 20 },
  scope: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.s2,
    minHeight: 44,
    paddingLeft: space.s4,
  },
  scopeLabel: { flex: 1, paddingVertical: space.s1 },
  scopeText: {
    flexShrink: 1,
    fontFamily: "Inter",
    fontSize: 12.5,
    lineHeight: 17.5,
    includeFontPadding: false,
  },
  scopeStrong: { fontFamily: "InterSemibold", fontSize: 13.5, lineHeight: 19 },
  filters: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 8,
  },
  filtersText: {
    fontFamily: "InterSemibold",
    fontSize: 13.5,
    lineHeight: 20.93,
    includeFontPadding: false,
  },
  badge: {
    minWidth: 18,
    minHeight: 18,
    borderRadius: radius.pill,
    paddingHorizontal: 5,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: {
    fontFamily: "InterSemibold",
    fontSize: 11,
    lineHeight: 13,
    includeFontPadding: false,
  },
});
