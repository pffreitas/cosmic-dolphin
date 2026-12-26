import React, { useCallback, useRef, useState } from "react";
import { ScrollView, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { Archive, BookmarkCheck, Folder, Inbox, Plus } from "lucide-react-native";
import type { BookmarkLibraryCounts, Collection } from "@cosmic-dolphin/api-client";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/Button";
import { Copy } from "@/components/ui/Copy";
import { ListRow } from "@/components/ui/ListRow";
import { Notice } from "@/components/ui/Notice";
import { PageHeader } from "@/components/ui/PageHeader";
import { Sheet } from "@/components/ui/Sheet";
import { Skeleton } from "@/components/ui/Skeleton";
import { TextField } from "@/components/ui/TextField";
import { GUTTER, NAV_CLEARANCE } from "@/components/ui/theme";
import { MobileAPI } from "@/lib/mobile-api";
import { space } from "@/constants/theme";

export default function CollectionsScreen() {
  const router = useRouter();
  const [collections, setCollections] = useState<Collection[]>();
  const [counts, setCounts] = useState<BookmarkLibraryCounts>();
  const [failed, setFailed] = useState(false);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [nameError, setNameError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const newTopic = useRef<View>(null);
  const load = useCallback(async () => {
    setFailed(false);
    try {
      const [next, count] = await Promise.all([MobileAPI.collections(), MobileAPI.counts()]);
      setCollections(next);
      setCounts(count);
    } catch {
      setFailed(true);
    }
  }, []);
  useFocusEffect(useCallback(() => { void load(); }, [load]));
  const open = (scope: "all" | "inbox" | "archive", title: string, collectionId = "") =>
    router.push({ pathname: "/(tabs)/library", params: { scope, name: title, collectionId } });
  const create = async () => {
    const topic = name.trim();
    if (collections?.some(value => !value.parentId && value.name.toLowerCase() === topic.toLowerCase())) {
      setNameError(`You already have a topic called ${topic}.`);
      return;
    }
    setBusy(true);
    setNameError(undefined);
    try {
      await MobileAPI.createCollection(topic);
      setAdding(false);
      setName("");
      await load();
    } catch {
      setNameError("The topic could not be created. Try again.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <AppShell contained>
      <ScrollView contentContainerStyle={{ gap: space.s4, padding: GUTTER, paddingTop: space.s5, paddingBottom: NAV_CLEARANCE }}>
        <PageHeader title="Topics" description="An editable home for your saves." />
        {failed ? <Notice tone="error" action="Try again" onAction={load}>Your topics could not be loaded.</Notice> : null}
        {collections ? <View>
          <ListRow title="All saves" icon={BookmarkCheck} count={counts?.all} chevron onPress={() => open("all", "All saves")} />
          <ListRow title="Inbox" icon={Inbox} count={counts?.inbox} chevron onPress={() => open("inbox", "Inbox")} />
          <ListRow title="Archive" icon={Archive} count={counts?.archived} chevron onPress={() => open("archive", "Archive")} />
          {collections.map(collection => <ListRow key={collection.id} icon={Folder} chevron indent={Boolean(collection.parentId)}
            title={collection.parentId ? `${collections.find(parent => parent.id === collection.parentId)?.name || "Topic"} / ${collection.name}` : collection.name}
            count={counts?.collections.find(value => value.collectionId === collection.id)?.count}
            onPress={() => open("all", collection.name, collection.id)} />)}
        </View> : failed ? null : <Skeleton kind="rows" count={6} />}
        <Button ref={newTopic} icon={Plus} style={{ alignSelf: "flex-start" }} onPress={() => { setNameError(undefined); setAdding(true); }}>New topic</Button>
        <Copy role="meta" tone="tertiary">Cosmic suggests a topic for each save. When you move one, your choice stays.</Copy>
      </ScrollView>
      <Sheet title="New topic" visible={adding} busy={busy} anchor={newTopic} onClose={() => setAdding(false)}
        footer={<Button variant="primary" loading={busy} disabled={!name.trim()} onPress={() => void create()}>Create topic</Button>}>
        <TextField label="Topic name" placeholder="A place for your ideas" autoFocus value={name} error={nameError} onChangeText={value => { setName(value); setNameError(undefined); }} />
      </Sheet>
    </AppShell>
  );
}
