import React from "react";
import { Text, View } from "react-native";
import { Segmented } from "@/components/ui/Segmented";
import { useTheme } from "@/components/ui/theme";
import { radius, space } from "@/constants/theme";
import { usePreferences } from "@/contexts/PreferencesContext";
import { READING_SIZE, READING_SIZES } from "@/lib/reading-size";
import { readerText } from "./Reader";

/** Sets the size of article text, with a line of real article text to judge it by. */
export function ReadingSizeControl() {
  const { colors } = useTheme();
  const { readingSize, update } = usePreferences();
  return <View style={{ gap: space.s2 }}>
    <Segmented label="Reading text size" options={READING_SIZES} value={readingSize} onChange={value => update({ readingSize: value })} />
    <View style={{ paddingHorizontal: space.s4, paddingVertical: space.s4, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, backgroundColor: colors.bgSubtle }}>
      <Text style={[readerText(READING_SIZE[readingSize]), { color: colors.fg }]}>Give the good things the time they need.</Text>
    </View>
  </View>;
}
