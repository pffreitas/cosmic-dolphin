import React, { useState } from "react";
import { View } from "react-native";
import { useRouter } from "expo-router";
import { BookmarkPlus, BookOpen, Circle, CircleCheck, Clock, EyeOff, Folder } from "lucide-react-native";
import type { FeedItem } from "@cosmic-dolphin/api-client";
import { bookmarkRoute } from "@/lib/bookmark-route";
import type { BookmarkActions } from "@/lib/bookmark-actions";
import { laterTimeDetail, nightLabel, readWhen, stillAhead, type LaterOption } from "@/lib/read-when";
import { TopicPicker } from "./TopicPicker";
import { ActionMenu, type MenuOption } from "./ui/ActionMenu";
import { ListRow } from "./ui/ListRow";
import { Sheet } from "./ui/Sheet";

export type ActionSheet = { item: FeedItem; mode: "menu" | "later" | "move"; anchor?: React.RefObject<View | null> };
const LATER: Record<LaterOption, (now: Date) => string> = { Tonight: nightLabel, Tomorrow: () => "Tomorrow morning", "This weekend": () => "This weekend", "Next week": () => "Next week" };

/** What you can do with one story, and the two choices that need a second step. */
export function BookmarkActionSheets({ selection, controller, onChange, onClose, accountId }: {
  accountId?: string; selection?: ActionSheet; controller: BookmarkActions; onChange: (selection: ActionSheet) => void; onClose: () => void;
}) {
  const router = useRouter();
  // A closing sheet still shows its story, and needs the button to return to.
  const [last, setLast] = useState(selection);
  if (selection && selection !== last) setLast(selection);
  const { item, anchor } = selection ?? last ?? {};
  const mode = selection?.mode;
  // One clock for the names, the order and the times, and the time on the row is the one sent.
  const now = new Date();
  const later = (Object.keys(LATER) as LaterOption[]).map(option => ({ option, title: LATER[option](now), when: readWhen(option, now)! })).sort((a, b) => a.when.getTime() - b.when.getTime());
  const bookmark = item?.bookmark && controller.view(item.bookmark);
  const own = item?.type === "own_save" || item?.type === "pending";
  const then = (act: () => void) => () => { act(); onClose(); };
  const go = (mode: "later" | "move") => () => { if (selection) onChange({ ...selection, mode }); };
  const reject: MenuOption = { label: "Not for me", icon: EyeOff, onPress: () => { if (item) controller.reject(item); } };
  const open: MenuOption = { label: "Open", icon: BookOpen, onPress: () => {
    if (item?.digest) router.push({ pathname: "/topic", params: { id: `digest:${item.digest.id}` } });
    else if (item) router.push(bookmarkRoute(item));
  } };
  const options = !bookmark ? [open] : own ? [open,
    bookmark.readAt ? { label: "Mark as unread", icon: Circle, onPress: () => controller.done(bookmark) } : { label: "Mark as read", icon: CircleCheck, onPress: () => controller.done(bookmark) },
    { label: "Later…", icon: Clock, onPress: go("later") },
    { label: "Move to topic…", icon: Folder, onPress: go("move") },
    reject,
  ] : [open, { label: "Save to Library", icon: BookmarkPlus, onPress: () => { if (item) controller.save(item); } }, reject];
  return <>
    <ActionMenu title="Save actions" message={bookmark?.title ?? item?.digest?.title} visible={mode === "menu"} anchor={anchor} onClose={onClose} options={options} />
    <Sheet title="Bring this back" visible={mode === "later"} anchor={anchor} onClose={onClose}>
      <View>
        {later.map(({ option, title, when }) => <ListRow key={option} title={title} detail={laterTimeDetail(when)}
          onPress={then(() => { if (bookmark) controller.later(bookmark, stillAhead(when) ?? readWhen(option)!); })} />)}
        <ListRow title="Not for me" detail="Archives it. Cosmic won’t pick it again." last onPress={then(reject.onPress)} />
      </View>
    </Sheet>
    <TopicPicker visible={mode === "move"} owner={accountId} current={bookmark?.collectionId ?? null} anchor={anchor} onClose={onClose}
      onPick={(id, name) => { if (bookmark) controller.move(bookmark, id, name); onClose(); }} />
  </>;
}
