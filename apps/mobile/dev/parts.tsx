import React, { useRef, useState } from "react";
import { Image, View } from "react-native";
import { Archive, BookmarkCheck, CircleCheck, Copy as CopyIcon, Ellipsis, Folder, Heart, Plus, RotateCcw, Share2, Trash2, WifiOff } from "lucide-react-native";
import { ActionMenu } from "@/components/ui/ActionMenu";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { confirm } from "@/components/ui/confirm";
import { Copy, type CopyRole } from "@/components/ui/Copy";
import { EmptyState } from "@/components/ui/EmptyState";
import { IconButton } from "@/components/ui/IconButton";
import { ListRow } from "@/components/ui/ListRow";
import { Notice } from "@/components/ui/Notice";
import { PageHeader } from "@/components/ui/PageHeader";
import { Segmented } from "@/components/ui/Segmented";
import { Sheet } from "@/components/ui/Sheet";
import { Skeleton } from "@/components/ui/Skeleton";
import { SourceCover } from "@/components/ui/SourceCover";
import { SourceMark } from "@/components/ui/SourceMark";
import { Tag } from "@/components/ui/Tag";
import { TextField } from "@/components/ui/TextField";
import { Toast } from "@/components/ui/Toast";

const nothing = () => {};
/** An icon that loads, none, and one that would not load. */
const SOURCES: [string, string, string?][] = [["icon", "cosmic-dolphin.com", Image.resolveAssetSource(require("@/assets/images/favicon.png"))?.uri], ["no icon", "sive.rs"], ["broken icon", "quantamagazine.org", "data:image/png;base64,broken"]];
const Across = ({ children }: { children: React.ReactNode }) => <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 12 }}>{children}</View>;
const ROLES: [CopyRole, string][] = [["page", "Page title"], ["title1", "A save’s title on its own page"], ["lead", "A story’s title on Home"], ["title2", "A save’s title in a list"], ["title3", "A title inside a part"], ["reader", "The article itself, in the reading face."], ["body", "Rows, form text and the brief"], ["bodySm", "Supporting text"], ["meta", "sive.rs · 2 min read"], ["section", "Section heading"], ["label", "Group label"]];

function TagStates() {
  const [filters, setFilters] = useState(["AI", "Unread"]);
  return <Across><Tag>Mathematics</Tag><Tag variant="neutral">9 min</Tag>{filters.map(filter => <Tag key={filter} variant="accent" onRemove={() => setFilters(filters.filter(value => value !== filter))}>{filter}</Tag>)}</Across>;
}
function IconButtonStates() {
  const [liked, setLiked] = useState(true);
  const [kept, setKept] = useState(false);
  return <Across>
    <IconButton icon={Ellipsis} label="More" onPress={nothing} /><IconButton icon={CopyIcon} label="Copy link" disabled onPress={nothing} />
    <IconButton icon={Heart} label="Like" tone="like" selected={liked} onPress={() => setLiked(!liked)} /><IconButton icon={Heart} label="Like Tide tables" text="48" onPress={nothing} /><IconButton icon={BookmarkCheck} label="Keep" selected={kept} onPress={() => setKept(!kept)} />
  </Across>;
}
function SegmentedStates() {
  const [show, setShow] = useState("all");
  const [when, setWhen] = useState("weekend");
  return <>
    <Segmented label="Show" options={[{ label: "All", value: "all" }, { label: "Unread", value: "unread" }, { label: "Read", value: "read" }]} value={show} onChange={setShow} />
    <Segmented label="Read when" options={[{ label: "Tonight, after dinner", value: "tonight" }, { label: "This weekend", value: "weekend" }, { label: "No rush", value: "none" }]} value={when} onChange={setWhen} />
  </>;
}
function TextFieldStates() {
  const [name, setName] = useState("");
  const [note, setNote] = useState("For the piece on numbers in the brain.");
  return <>
    <TextField label="Topic name" placeholder="A place for your ideas" hint="You can rename it later." value={name} onChangeText={setName} />
    <TextField label="Link" shape="pill" value="quantamagazine" error="That doesn’t look like a link. It needs a domain, like example.com." onChangeText={nothing} />
    <TextField label="Note" optional multiline maxLength={500} hint="Private to you." value={note} onChangeText={setNote} />
    <TextField label="Password" secure value="correct horse" onChangeText={nothing} />
    <TextField label="Email" disabled value="reader@example.com" onChangeText={nothing} />
  </>;
}
function ActionMenuStates() {
  const [open, setOpen] = useState(false);
  const button = useRef<View>(null);
  return <>
    <Button ref={button} onPress={() => setOpen(true)}>Open menu</Button>
    <ActionMenu title="Save actions" message="A calm reading list" visible={open} onClose={() => setOpen(false)} anchor={button} options={[
      { label: "Move to topic…", icon: Folder, onPress: nothing }, { label: "Mark as read", icon: CircleCheck, onPress: nothing },
      { label: "Archive save", icon: Archive, disabled: true, onPress: nothing }, { label: "Delete save", icon: Trash2, danger: true, onPress: nothing },
    ]} />
  </>;
}
function ConfirmStates() {
  const [answer, setAnswer] = useState<boolean>();
  return <>
    <Button onPress={() => void confirm({ title: "Delete this save?", message: "Its highlights, comments and likes go permanently. Archiving keeps it searchable instead.", action: "Delete", danger: true }).then(setAnswer)}>Ask first</Button>
    {answer === undefined ? null : <Copy>{answer ? "Deleted" : "Kept"}</Copy>}
  </>;
}
function SheetStates() {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState("");
  const button = useRef<View>(null);
  return <>
    <Button ref={button} onPress={() => setOpen(true)}>Open sheet</Button>
    <Sheet title="New topic" visible={open} busy={busy} anchor={button} onClose={() => setOpen(false)} footer={<>
      <Button variant="primary" loading={busy} disabled={!name.trim()} onPress={() => { setBusy(true); setTimeout(() => { setBusy(false); setOpen(false); }, 3000); }}>Create topic</Button>
    </>}>
      <TextField label="Topic name" placeholder="A place for your ideas" value={name} onChangeText={setName} />
    </Sheet>
  </>;
}
function ToastStates() {
  const [shown, setShown] = useState(false);
  return <><Button onPress={() => setShown(true)}>Archive</Button><Toast message={shown ? "Save archived" : undefined} action="Undo" onAction={() => setShown(false)} onClose={() => setShown(false)} /></>;
}

/** Every part in every state. A test fails when a file in components/ui is missing here. */
export const PARTS: Record<string, () => React.ReactNode> = {
  Copy: () => <>{ROLES.map(([role, text]) => <Copy key={role} role={role} heading={false}>{text}</Copy>)}<Across>{(["primary", "secondary", "tertiary", "accent", "danger"] as const).map(tone => <Copy key={tone} tone={tone}>{tone}</Copy>)}</Across></>,
  Button: () => <>
    <Across><Button variant="primary" onPress={nothing}>Save link</Button><Button icon={Plus} onPress={nothing}>New topic</Button><Button variant="ghost" onPress={nothing}>Reset filters</Button></Across>
    <Across><Button size="small" variant="primary" onPress={nothing}>Save</Button><Button size="small" icon={Folder} onPress={nothing}>Topics</Button><Button size="small" variant="ghost" onPress={nothing}>Undo</Button><Button size="small" variant="ghost" about="Tide tables" expanded={false} onPress={nothing}>Brief</Button></Across>
    <Across><Button variant="primary" loading onPress={nothing}>Saving</Button><Button variant="primary" disabled onPress={nothing}>Create topic</Button><Button disabled onPress={nothing}>Sign out</Button></Across>
  </>,
  IconButton: () => <IconButtonStates />,
  Tag: () => <TagStates />,
  Segmented: () => <SegmentedStates />,
  TextField: () => <TextFieldStates />,
  ListRow: () => <View>
    <ListRow title="All saves" icon={BookmarkCheck} count={128} chevron onPress={nothing} /><ListRow title="Science / Mathematics" icon={Folder} count={9} chevron indent onPress={nothing} />
    <ListRow title="AI" icon={Folder} selected onPress={nothing} /><ListRow title="Share original link" icon={Share2} onPress={nothing} />
    <ListRow title="Restore hidden Home topics" detail="None hidden" icon={RotateCcw} disabled onPress={nothing} /><ListRow title="Delete save" icon={Trash2} danger last onPress={nothing} />
  </View>,
  ActionMenu: () => <ActionMenuStates />,
  confirm: () => <ConfirmStates />,
  Sheet: () => <SheetStates />,
  PageHeader: () => <><PageHeader title="All saves" description="Your private archive." /><PageHeader title="Settings" /></>,
  Notice: () => <><Notice icon={WifiOff}>You’re offline. Previously saved links are shown.</Notice><Notice tone="error" action="Try again" onAction={nothing}>Your topics could not be loaded.</Notice><Notice tone="success">Public link is on.</Notice></>,
  Toast: () => <ToastStates />,
  EmptyState: () => <><EmptyState icon={BookmarkCheck} title="Your library starts here" description="Save a link from any app with Share, or paste one now." action="Save a link" onAction={nothing} /><EmptyState icon={CircleCheck} title="Nothing unread in Science" description="You have read everything here." action="Show all" actionVariant="secondary" onAction={nothing} /></>,
  Skeleton: () => <><Skeleton count={2} /><Skeleton kind="rows" /><Skeleton kind="text" /></>,
  Avatar: () => <Across><Avatar name="Maya Ortiz" size={22} /><Avatar name="Jon Bell" /><Avatar name="Ines Duarte" size={64} /></Across>,
  SourceMark: () => <>{SOURCES.map(([state, domain, uri]) => <Across key={state}><SourceMark domain={domain} uri={uri} /><SourceMark domain={domain} uri={uri} size={22} /><Copy role="meta">{`${domain} · ${state}`}</Copy></Across>)}</>,
  SourceCover: () => <Across>
    <View style={{ width: 220, aspectRatio: 16 / 9 }}><SourceCover domain="quantamagazine.org" name="Quanta Magazine" /></View>
    <View style={{ width: 96, aspectRatio: 1 }}><SourceCover domain="sive.rs" /></View>
    <View style={{ width: 96, aspectRatio: 1 }}><SourceCover domain="" /></View>
  </Across>,
};
