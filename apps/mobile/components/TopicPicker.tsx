import React, { useCallback, useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { Folder, Inbox } from "lucide-react-native";
import type { Collection } from "@cosmic-dolphin/api-client";
import { MobileAPI } from "@/lib/mobile-api";
import { Copy } from "./ui/Copy";
import { ListRow } from "./ui/ListRow";
import { Notice } from "./ui/Notice";
import { Sheet } from "./ui/Sheet";
import { Skeleton } from "./ui/Skeleton";

/** Chooses the topic a save belongs to. Reads the topics each time it opens. */
export function TopicPicker({ visible, onClose, onPick, owner, current, busy = false, error, anchor }: {
  visible: boolean; onClose: () => void;
  /** No id means the Inbox. */
  onPick: (id?: string, name?: string) => void;
  /** The account whose topics these are. A reply for another account is dropped. */
  owner?: string;
  /** The topic it is in now. Leave it out when you do not know; `null` is the Inbox. */
  current?: string | null; busy?: boolean; error?: string; anchor?: React.RefObject<View | null>;
}) {
  const [topics, setTopics] = useState<Collection[]>();
  const [failed, setFailed] = useState(false);
  const request = useRef(0);
  const drop = useCallback(() => { request.current += 1; }, []);
  const load = useCallback(() => {
    const token = ++request.current;
    setFailed(false);
    MobileAPI.collections(owner).then(
      value => { if (token === request.current) setTopics(value); },
      () => { if (token === request.current) setFailed(true); },
    );
  }, [owner]);
  useEffect(() => {
    if (!visible) return;
    setTopics(undefined);
    load();
    return drop;
  }, [visible, load, drop]);
  const title = (topic: Collection) => topic.parentId ? `${topics?.find(parent => parent.id === topic.parentId)?.name || "Topic"} / ${topic.name}` : topic.name;
  return <Sheet title="Move to topic" visible={visible} busy={busy} anchor={anchor} onClose={onClose}>
    <Copy tone="secondary">Your placement stays. Cosmic won’t move this save again.</Copy>
    {error ? <Notice tone="error">{error}</Notice> : null}
    {failed ? <Notice tone="error" action="Try again" onAction={load}>Topics could not be loaded.</Notice> : null}
    <View>
      <ListRow title="Inbox" icon={Inbox} selected={current === null} disabled={busy} last={!topics?.length} onPress={() => onPick()} />
      {topics?.map((topic, index) => <ListRow key={topic.id} title={title(topic)} icon={Folder} indent={!!topic.parentId} selected={current === topic.id} disabled={busy} last={index === topics.length - 1} onPress={() => onPick(topic.id, topic.name)} />)}
    </View>
    {!topics && !failed ? <Skeleton kind="rows" /> : null}
  </Sheet>;
}
