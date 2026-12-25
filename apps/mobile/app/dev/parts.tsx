import React from "react";
import { ScrollView, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { Copy } from "@/components/ui/Copy";
import { Segmented } from "@/components/ui/Segmented";
import { GUTTER, NAV_CLEARANCE, useTheme } from "@/components/ui/theme";
import { usePreferences } from "@/contexts/PreferencesContext";
import { PARTS } from "../../dev/parts";

/** Development only. `/dev/parts` shows every shared part; `/dev/parts?part=Sheet` shows one. */
export default function PartsScreen() {
  const { part } = useLocalSearchParams<{ part?: string }>();
  const { colors } = useTheme();
  const { appearance, update } = usePreferences();
  if (!__DEV__) return <Copy>Not found</Copy>;
  const names = part && PARTS[part] ? [part] : Object.keys(PARTS);
  return <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 32, padding: GUTTER, paddingBottom: NAV_CLEARANCE }}>
      <Segmented label="Theme" value={appearance} onChange={value => update({ appearance: value })} options={[{ label: "System", value: "system" }, { label: "Light", value: "light" }, { label: "Dark", value: "dark" }]} />
      {names.map(name => <View key={name} style={{ gap: 12 }}><Copy role="label" tone="tertiary">{name}</Copy>{PARTS[name]()}</View>)}
    </ScrollView>
  </SafeAreaView>;
}
