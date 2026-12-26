import React, { useState } from "react";
import { ScrollView, View } from "react-native";
import { RotateCcw } from "lucide-react-native";
import { AppShell } from "@/components/AppShell";
import { SignOutControl } from "@/components/SignOutControl";
import { Copy } from "@/components/ui/Copy";
import { ListRow } from "@/components/ui/ListRow";
import { PageHeader } from "@/components/ui/PageHeader";
import { Segmented } from "@/components/ui/Segmented";
import { Toast } from "@/components/ui/Toast";
import { GUTTER, NAV_CLEARANCE } from "@/components/ui/theme";
import { ReadingSizeControl } from "@/components/web-bookmark/ReadingSizeControl";
import { usePreferences } from "@/contexts/PreferencesContext";
import { space } from "@/constants/theme";

const APPEARANCE = [{ label: "System", value: "system" }, { label: "Light", value: "light" }, { label: "Dark", value: "dark" }] as const;

export default function SettingsScreen() {
  const { appearance, hiddenTopics, update } = usePreferences();
  const [restored, setRestored] = useState<string[]>();
  return (
    <AppShell contained>
      <ScrollView contentContainerStyle={{ gap: 28, padding: GUTTER, paddingTop: space.s5, paddingBottom: NAV_CLEARANCE }}>
        <PageHeader title="Settings" description="Make yourself comfortable. Your reading preferences are kept on this device." />
        <View style={{ gap: space.s2 }}>
          <Copy role="section">Appearance</Copy>
          <Segmented label="Appearance" options={APPEARANCE} value={appearance} onChange={value => update({ appearance: value })} />
        </View>
        <View style={{ gap: space.s2 }}>
          <Copy role="section">Reading text size</Copy>
          <ReadingSizeControl />
        </View>
        <View style={{ gap: 6 }}>
          <Copy role="section">Your privacy</Copy>
          <Copy tone="secondary">New saves are private by default. A public link is created only when you choose to share a save. Highlights remain private.</Copy>
        </View>
        <ListRow title="Restore hidden Home topics" detail={hiddenTopics.length ? `${hiddenTopics.length} hidden` : "None hidden"} icon={RotateCcw} disabled={!hiddenTopics.length}
          onPress={() => { setRestored(hiddenTopics); update({ hiddenTopics: [] }); }} />
        <View style={{ alignItems: "flex-start" }}><SignOutControl /></View>
      </ScrollView>
      <Toast message={restored && "Hidden topics restored"} action="Undo" onAction={() => { update({ hiddenTopics: restored }); setRestored(undefined); }} onClose={() => setRestored(undefined)} />
    </AppShell>
  );
}
