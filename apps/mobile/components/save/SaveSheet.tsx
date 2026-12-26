import React from "react";
import { View } from "react-native";
import { Link, Lock } from "lucide-react-native";
import { radius, space } from "@/constants/theme";
import { CopiedLink } from "@/components/CopiedLink";
import { Button } from "@/components/ui/Button";
import { Copy } from "@/components/ui/Copy";
import { Notice } from "@/components/ui/Notice";
import { Segmented } from "@/components/ui/Segmented";
import { Sheet } from "@/components/ui/Sheet";
import { TextField } from "@/components/ui/TextField";
import { ICON_STROKE, useTheme } from "@/components/ui/theme";
import { nightLabel, type SaveReadWhen } from "@/lib/read-when";

export type SaveSheetProps = {
  stage: "link" | "private" | "confirmation"; visible?: boolean;
  url: string; description: string; note: string; when: SaveReadWhen;
  heading?: string; status?: string; timing?: string; busy?: boolean; previewTitle?: string;
  /** What is wrong with the field. */
  error?: string;
  /** Why it could not be saved. The words you typed are still right. */
  failure?: string;
  onUrl: (value: string) => void; onPaste: (value: string) => void;
  onDescription: (value: string) => void; onNote: (value: string) => void; onWhen: (value: SaveReadWhen) => void;
  onPrivate: () => void; onSave: () => void; onDone: () => void; onClose: () => void; onClosed?: () => void;
  clipboard?: boolean;
};

/** Save a link, or one behind a login. Then, if you like, say why and when. The link is safe before that second step. */
export function SaveSheet(props: SaveSheetProps) {
  const { stage, busy = false, error, failure } = props;
  const footer = stage === "confirmation" ? <Button variant="primary" loading={busy} onPress={props.onDone}>Done</Button> : <>
    <Button variant="primary" loading={busy} disabled={stage === "private" && !props.description.trim()} onPress={props.onSave}>Save</Button>
    {stage === "private" ? <Button variant="ghost" disabled={busy} onPress={props.onClose}>Cancel</Button> : <Button variant="ghost" icon={Lock} disabled={busy} onPress={props.onPrivate}>Behind a login</Button>}
  </>;
  return <Sheet title={stage === "confirmation" ? props.heading ?? "Saved" : stage === "private" ? "Save private link" : "Save a link"} step={stage} visible={props.visible ?? true} busy={busy} onClose={props.onClose} onClosed={props.onClosed} footer={footer}>
    {failure ? <Notice tone="error">{failure}</Notice> : null}
    {stage === "confirmation" ? <>
      <View style={{ gap: space.s1 }}>
        <Copy tone="secondary" lines={2}>{props.url}</Copy>
        {props.status ? <Copy role="meta" tone="tertiary">{props.status}</Copy> : null}
      </View>
      <View style={{ gap: space.s2 }}>
        <Copy>Read when</Copy>
        <Segmented label="Read when" options={[{ label: nightLabel(), value: "Tonight" }, { label: "This weekend", value: "This weekend" }, { label: "No rush", value: "No rush" }]} value={props.when} onChange={props.onWhen} />
        {props.timing ? <Copy role="meta" tone="tertiary">{props.timing}</Copy> : null}
      </View>
      <TextField label="Note" optional multiline maxLength={500} hint="Private to you." placeholder="Why you’re saving it" value={props.note} onChangeText={props.onNote} />
    </> : stage === "private" ? <>
      <Copy tone="secondary">Cosmic can’t read or summarise this page, but it can keep it at hand. Add a short note so you can find it later.</Copy>
      <PrivateLink title={props.previewTitle || props.url} />
      <TextField label="Brief description" multiline placeholder="What is this link, and why will you need it?" value={props.description} error={error} onChangeText={props.onDescription} />
    </> : <>
      <Copy tone="secondary">It appears in your library straight away. The summary catches up.</Copy>
      {props.clipboard !== false ? <CopiedLink onPaste={props.onPaste} /> : null}
      <TextField label="Link" shape="pill" autoFocus={props.clipboard !== false} placeholder="https://" value={props.url} error={error} onChangeText={props.onUrl} autoCapitalize="none" autoCorrect={false} keyboardType="url" textContentType="URL" returnKeyType="go" onSubmitEditing={props.onSave} />
    </>}
  </Sheet>;
}

function PrivateLink({ title }: { title: string }) {
  const { colors } = useTheme();
  return <View style={{ flexDirection: "row", alignItems: "center", gap: space.s2, paddingHorizontal: space.s3, paddingVertical: 10, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, backgroundColor: colors.bgSubtle }}>
    <Link size={16} strokeWidth={ICON_STROKE} color={colors.fgTertiary} />
    <View style={{ flex: 1 }}><Copy lines={2}>{title}</Copy></View>
  </View>;
}
