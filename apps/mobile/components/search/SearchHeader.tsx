import React, { useState } from "react";
import {
  Keyboard,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Search, X } from "lucide-react-native";
import Animated, {
  useAnimatedStyle,
  type SharedValue,
} from "react-native-reanimated";
import {
  FIELD_HEIGHT,
  HeaderBack,
  HeaderFrame,
  HeaderMark,
  headerStyles,
} from "@/components/AppHeader";
import { CONTROL_SCALE, ICON_STROKE, TARGET, textCursor } from "@/components/ui/theme";
import { useTheme } from "@/hooks/useTheme";
import { useNativeSearch } from "@/contexts/SearchContext";
import { normalizeSearchQuery } from "@/lib/search-history";
import { colors as palette, radius, space } from "@/constants/theme";
import { sansFont, textStyle } from "@/constants/fonts";

const backLabels: Record<string, string> = {
  home: "Back to Home",
  library: "Back to Library",
};

type SearchHeaderProps = {
  inputRef: React.RefObject<TextInput>;
  onBack: () => void;
  onReady?: () => void;
  /** The page whose header this one takes over. */
  from?: string;
  progress: SharedValue<number>;
};

/** The shared header with a field to type in, so only the mark changes on the way in. */
export function SearchHeader({
  onReady,
  onBack,
  from = "",
  progress,
  inputRef,
}: SearchHeaderProps) {
  return (
    <HeaderFrame
      onLayout={onReady}
      leading={
        <SearchLeading
          label={backLabels[from] ?? "Go back"}
          replacesMark={from === "home"}
          onBack={onBack}
          progress={progress}
        />
      }
    >
      <SearchField inputRef={inputRef} />
    </HeaderFrame>
  );
}

function SearchLeading({
  label,
  replacesMark,
  onBack,
  progress,
}: {
  label: string;
  replacesMark: boolean;
  onBack: () => void;
  progress: SharedValue<number>;
}) {
  const markStyle = useAnimatedStyle(() => ({ opacity: 1 - progress.value }));
  const backStyle = useAnimatedStyle(() => ({
    opacity: replacesMark ? progress.value : 1,
    transform: [
      { translateX: replacesMark ? space.s2 * (1 - progress.value) : 0 },
    ],
  }));
  return (
    <>
      {replacesMark ? (
        <Animated.View
          pointerEvents="none"
          testID="search-mark"
          style={[styles.mark, markStyle]}
        >
          <HeaderMark />
        </Animated.View>
      ) : null}
      <Animated.View testID="search-back" style={backStyle}>
        <HeaderBack label={label} onPress={onBack} />
      </Animated.View>
    </>
  );
}

function SearchField({ inputRef }: { inputRef: React.RefObject<TextInput> }) {
  const { colors } = useTheme();
  const { state, controller } = useNativeSearch();
  const [focused, setFocused] = useState(false);
  const normalized = normalizeSearchQuery(state.draft);
  const showFind =
    !!normalized && (!state.intent || normalized !== state.intent.query);
  return (
    <>
      <View
        style={[
          headerStyles.field,
          headerStyles.glass,
          headerStyles.fieldContent,
          {
            borderColor: focused ? colors.borderStrong : colors.skyFieldBorder,
          },
        ]}
      >
        <Search size={18} strokeWidth={ICON_STROKE} color={colors.skyMuted} />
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
          maxFontSizeMultiplier={CONTROL_SCALE}
          // The field sits on the night sky in both themes, so it takes the dark accent.
          {...textCursor(palette.dark.accent)}
          style={[
            textStyle("title3"),
            headerStyles.fieldText,
            styles.fieldText,
            { color: colors.skyFg },
          ]}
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
              <X size={14} strokeWidth={2} color={colors.skyBg} />
            </View>
          </Pressable>
        ) : null}
      </View>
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
              backgroundColor: pressed ? palette.dark.navSheen : "transparent",
            },
          ]}
        >
          <Text maxFontSizeMultiplier={CONTROL_SCALE} style={[textStyle("body"), styles.findText, { color: colors.skyFg }]}>Find</Text>
        </Pressable>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  mark: { position: "absolute", left: space.s3, top: 0 },
  fieldText: { flex: 1, minWidth: 0, minHeight: FIELD_HEIGHT - 2, padding: 0 },
  clear: {
    width: TARGET,
    height: TARGET,
    alignItems: "center",
    justifyContent: "center",
  },
  clearBadge: {
    width: 24,
    height: 24,
    borderRadius: radius.pill,
    backgroundColor: palette.dark.skyMuted,
    alignItems: "center",
    justifyContent: "center",
  },
  find: {
    minWidth: TARGET,
    minHeight: TARGET,
    marginLeft: 6,
    paddingHorizontal: 4,
    borderRadius: radius.masthead,
    alignItems: "center",
    justifyContent: "center",
  },
  findText: { fontFamily: sansFont(600), lineHeight: 20 },
});
