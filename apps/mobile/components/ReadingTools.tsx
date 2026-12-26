import React, { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { ALargeSmall, Highlighter } from "lucide-react-native";
import type { Highlight } from "@cosmic-dolphin/api-client";
import { radius, space } from "@/constants/theme";
import { MobileAPI } from "@/lib/mobile-api";
import { Button } from "./ui/Button";
import { confirm } from "./ui/confirm";
import { Copy } from "./ui/Copy";
import { EmptyState } from "./ui/EmptyState";
import { IconButton } from "./ui/IconButton";
import { Notice } from "./ui/Notice";
import { Sheet } from "./ui/Sheet";
import { TextField } from "./ui/TextField";
import { useTheme } from "./ui/theme";

/** What you can do while reading the saved text. Highlights are private, apart from comments and the note. */
export function ReadingTools({ id, userId, body, onTextSize }: { id: string; userId?: string; body: string; onTextSize: () => void }) {
  const { colors } = useTheme();
  const [highlights, setHighlights] = useState<Highlight[]>([]);
  const [open, setOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [quote, setQuote] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [removing, setRemoving] = useState<string>();
  const [quoteError, setQuoteError] = useState<string>();
  const [problem, setProblem] = useState<string>();
  const button = useRef<View>(null);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => {
    let active = true;
    setHighlights([]);
    if (userId) void MobileAPI.highlights(id).then(value => { if (active) setHighlights(value); }).catch(() => {});
    return () => { active = false; };
  }, [id, userId]);
  const start = () => { setQuote(""); setNote(""); setQuoteError(undefined); setProblem(undefined); setAdding(true); };
  const back = () => { setProblem(undefined); setAdding(false); };
  const save = async () => {
    if (!body.includes(quote.trim())) { setQuoteError("These words aren't in the saved text. Copy them from the article."); return; }
    setSaving(true); setProblem(undefined);
    try {
      const created = await MobileAPI.highlight(id, quote.trim(), note.trim() || undefined);
      if (alive.current) { setHighlights(previous => [...previous, created]); setAdding(false); }
    } catch {
      if (alive.current) setProblem("Couldn't save that highlight. Try again.");
    } finally {
      if (alive.current) setSaving(false);
    }
  };
  const remove = async (highlight: Highlight) => {
    if (!await confirm({ title: "Remove this highlight?", message: highlight.note ? "Its note goes too." : undefined, action: "Remove", danger: true }) || !alive.current) return;
    setRemoving(highlight.id); setProblem(undefined);
    try {
      await MobileAPI.removeHighlight(highlight.id);
      if (alive.current) setHighlights(previous => previous.filter(value => value.id !== highlight.id));
    } catch {
      if (alive.current) setProblem("Couldn't remove that highlight. Try again.");
    } finally {
      if (alive.current) setRemoving(undefined);
    }
  };
  const failure = problem ? <Notice tone="error">{problem}</Notice> : null;
  return <>
    <View style={{ flexDirection: "row", marginRight: highlights.length ? -6 : -12 }}>
      <IconButton icon={ALargeSmall} label="Text size" onPress={onTextSize} />
      {userId ? <IconButton ref={button} icon={Highlighter} label="Your highlights" text={highlights.length ? String(highlights.length) : undefined} onPress={() => { setProblem(undefined); setAdding(false); setOpen(true); }} /> : null}
    </View>
    <Sheet title={adding ? "Highlight a passage" : "Your highlights"} visible={open} busy={saving} anchor={button} step={adding ? "add" : "list"} onBack={adding ? back : undefined} onClose={() => setOpen(false)}
      footer={adding ? <Button variant="primary" loading={saving} disabled={!quote.trim()} onPress={() => { void save(); }}>Save highlight</Button>
        : highlights.length ? <Button onPress={start}>Highlight a passage</Button> : undefined}>
      {adding ? <>
        <TextField label="Passage" hint="Copy it from the article, then paste it here. Your highlights are private." multiline disabled={saving} value={quote} error={quoteError} onChangeText={text => { setQuote(text); setQuoteError(undefined); }} />
        <TextField label="Note" optional placeholder="A note to return to" multiline disabled={saving} value={note} onChangeText={setNote} />
        {failure}
      </> : <>
        {failure}
        {highlights.length ? highlights.map(highlight => <View key={highlight.id} style={{ gap: space.s2, paddingHorizontal: space.s4, paddingTop: space.s4, paddingBottom: space.s2, borderWidth: 1, borderColor: colors.hlLine, borderRadius: radius.md, backgroundColor: colors.hlBg }}>
          <Copy role="reader" selectable>{highlight.quote}</Copy>
          {highlight.note ? <Copy tone="secondary" selectable>{highlight.note}</Copy> : null}
          <Button size="small" variant="ghost" about={highlight.quote.slice(0, 60)} loading={removing === highlight.id} disabled={!!removing} style={{ alignSelf: "flex-start", marginLeft: -10 }} onPress={() => { void remove(highlight); }}>Remove</Button>
        </View>) : <EmptyState icon={Highlighter} title="Keep what stays with you" description="Copy a passage from the saved text and keep it here, with a note if you like. Only you see it." action="Highlight a passage" actionVariant="secondary" onAction={start} />}
      </>}
    </Sheet>
  </>;
}
