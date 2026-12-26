import React, { useState } from "react";
import type { View } from "react-native";
import * as Clipboard from "expo-clipboard";
import { Share } from "react-native";
import { Copy as CopyIcon, Check, Link2, Share as ShareIcon } from "lucide-react-native";
import { Button } from "@/components/ui/Button";
import { Copy } from "@/components/ui/Copy";
import { Notice } from "@/components/ui/Notice";
import { Sheet } from "@/components/ui/Sheet";
import { TextField } from "@/components/ui/TextField";
import { ReadingSizeControl } from "./ReadingSizeControl";

type Common = { visible: boolean; onClose: () => void; anchor?: React.RefObject<View | null> };
export const NOTE_LIMIT = 500;
export const ARTICLE_TEXT = { least: 200, most: 100_000 };
const count = (value: number) => value.toLocaleString("en-US");

/** Turns a save public, hands over its link, and turns it private again. */
export function ShareSheet({ isPublic, url, busy, error, onPublish, onUnpublish, ...sheet }: Common & {
  isPublic: boolean;
  /** Known once this phone has asked for the link. */
  url?: string; busy?: "publish" | "unpublish"; error?: string; onPublish: () => void; onUnpublish: () => void;
}) {
  const [copied, setCopied] = useState<string>();
  const copy = async () => {
    await Clipboard.setStringAsync(url!);
    setCopied(url);
    setTimeout(() => setCopied(undefined), 2000);
  };
  return <Sheet title="Share this save" busy={!!busy} {...sheet}>
    <Copy tone="secondary">{isPublic ? "Anyone with the link can read this save and its brief. Your note and highlights stay private." : "This save is private. A public link lets anyone who has it read the save and its brief. Your note and highlights stay private."}</Copy>
    {url ? <Copy role="meta" selectable>{url}</Copy> : null}
    {error ? <Notice tone="error">{error}</Notice> : null}
    {isPublic && url ? <>
      <Button variant="primary" icon={copied ? Check : CopyIcon} onPress={() => { void copy(); }}>{copied ? "Copied" : "Copy public link"}</Button>
      <Button icon={ShareIcon} onPress={() => { void Share.share({ url, message: url }).catch(() => {}); }}>Share via…</Button>
    </> : <Button variant="primary" icon={Link2} loading={busy === "publish"} disabled={!!busy} onPress={onPublish}>{isPublic ? "Get public link" : "Make public and get link"}</Button>}
    {isPublic ? <Button variant="ghost" loading={busy === "unpublish"} disabled={!!busy} onPress={onUnpublish}>Turn off public access</Button> : null}
  </Sheet>;
}

/** Why you saved it, for your eyes only. */
export function NoteSheet({ value, saved, onChange, onSave, ...sheet }: Common & { value: string; saved: boolean; onChange: (value: string) => void; onSave: (note: string | null) => void }) {
  const over = value.length - NOTE_LIMIT;
  return <Sheet title="Why you saved it" {...sheet} footer={<>
    <Button variant="primary" disabled={over > 0} onPress={() => onSave(value.trim() ? value : null)}>Save note</Button>
    {saved ? <Button variant="ghost" onPress={() => onSave(null)}>Clear note</Button> : null}
  </>}>
    <TextField label="Your note" multiline value={value} onChangeText={onChange} hint={`Private to you. ${count(value.length)} of ${NOTE_LIMIT}`} error={over > 0 ? `${count(over)} ${over === 1 ? "character" : "characters"} too long. A note holds ${NOTE_LIMIT}.` : undefined} />
  </Sheet>;
}

/** Your own words about a page that Cosmic cannot read. */
export function SummarySheet({ value, busy, error, onChange, onSave, ...sheet }: Common & { value: string; busy: boolean; error?: string; onChange: (value: string) => void; onSave: () => void }) {
  return <Sheet title="Your own summary" busy={busy} {...sheet} footer={<Button variant="primary" loading={busy} onPress={onSave}>Save summary</Button>}>
    <TextField label="Your summary" placeholder="What is worth remembering about this page?" multiline disabled={busy} value={value} onChangeText={onChange} error={error} />
  </Sheet>;
}

/** The article's text, from a reader who can see it. */
export function PasteSheet({ value, busy, failed, onChange, onSave, ...sheet }: Common & { value: string; busy: boolean; failed: boolean; onChange: (value: string) => void; onSave: () => void }) {
  const long = value.length > ARTICLE_TEXT.most;
  return <Sheet title="Paste the article text" {...sheet} footer={<Button variant="primary" loading={busy} disabled={value.length < ARTICLE_TEXT.least || long} onPress={onSave}>Write the brief</Button>}>
    <Copy tone="secondary">Copy the article where you can read it and paste it here. Cosmic writes the brief from this text only.</Copy>
    <TextField label="Article text" placeholder="Paste at least a few paragraphs" multiline disabled={busy} value={value} onChangeText={onChange}
      hint={value.length < ARTICLE_TEXT.least ? `${count(value.length)} characters. Cosmic needs at least ${ARTICLE_TEXT.least}.` : `${count(value.length)} characters`}
      error={long ? `This is ${count(value.length)} characters. Cosmic can read ${count(ARTICLE_TEXT.most)} at most.` : undefined} />
    {failed ? <Notice tone="error" action="Retry" busy={busy} onAction={onSave}>Change was not saved. Check your connection.</Notice> : null}
  </Sheet>;
}

/** The size of article text, on this phone. The page behind changes as you choose. */
export function TextSizeSheet(sheet: Common) {
  return <Sheet title="Text size" {...sheet}><ReadingSizeControl /></Sheet>;
}
