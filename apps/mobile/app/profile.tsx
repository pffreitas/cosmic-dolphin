import React, { useCallback, useRef, useState } from "react";
import { ScrollView, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { Lock } from "lucide-react-native";
import type { Profile } from "@cosmic-dolphin/api-client";
import { SignOutControl } from "@/components/SignOutControl";
import { BookmarkCard } from "@/components/BookmarkCard";
import { AppShell } from "@/components/AppShell";
import { TopBarAction } from "@/components/TopBar";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Copy } from "@/components/ui/Copy";
import { EmptyState } from "@/components/ui/EmptyState";
import { ListRow } from "@/components/ui/ListRow";
import { Notice } from "@/components/ui/Notice";
import { PageHeader } from "@/components/ui/PageHeader";
import { Sheet } from "@/components/ui/Sheet";
import { Skeleton } from "@/components/ui/Skeleton";
import { TextField } from "@/components/ui/TextField";
import { GUTTER, NAV_CLEARANCE } from "@/components/ui/theme";
import { useAuth } from "@/contexts/AuthContext";
import { MobileAPI, nativeBookmark } from "@/lib/mobile-api";
import type { Bookmark } from "@/lib/api";
import { space } from "@/constants/theme";
export default function ProfileScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const [profile, setProfile] = useState<Profile>();
  const [saves, setSaves] = useState<Bookmark[]>([]);
  const [cursor, setCursor] = useState<string>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);
  const [editError, setEditError] = useState("");
  const [name, setName] = useState("");
  const [handle, setHandle] = useState("");
  const [busy, setBusy] = useState(false);
  const edit = useRef<View>(null);
  const load = useCallback(async () => {
    setError("");
    try {
      const next = await MobileAPI.profile();
      setProfile(next);
      setName(next.name || "");
      setHandle(next.handle || "");
      if (next.handle) {
        const page = await MobileAPI.publicSaves(next.handle);
        setSaves(page.bookmarks.map(nativeBookmark));
        setCursor(page.nextCursor);
      }
    } catch {
      setError("Your profile could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, []);
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );
  const displayName =
    profile?.name ||
    user?.user_metadata?.full_name ||
    user?.email?.split("@")[0] ||
    "Your profile";
  const save = async () => {
    setBusy(true);
    setEditError("");
    try {
      const next = await MobileAPI.updateProfile(name.trim(), handle.trim() !== profile?.handle ? handle.trim() : undefined);
      setProfile(next);
      setEditing(false);
      await load();
    } catch {
      setEditError("Your profile could not be updated. Check the name and handle, then try again.");
    } finally {
      setBusy(false);
    }
  };
  const more = async () => {
    if (!profile?.handle || !cursor) return;
    setBusy(true);
    setError("");
    try {
      const page = await MobileAPI.publicSaves(profile.handle, cursor);
      setSaves((previous) => [...previous, ...page.bookmarks.map(nativeBookmark)]);
      setCursor(page.nextCursor);
    } catch {
      setError("More saves could not be loaded.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <AppShell contained trailing={<TopBarAction appearance="starfield" icon="settings-outline" label="Settings" onPress={() => router.push("/settings")} />}>
      <ScrollView contentContainerStyle={{ gap: space.s5, padding: GUTTER, paddingTop: space.s5, paddingBottom: NAV_CLEARANCE }}>
        {loading ? <Skeleton /> : <>
          <View style={{ gap: space.s3 }}>
            <Avatar size={64} name={displayName} uri={profile?.pictureUrl || undefined} />
            <PageHeader title={displayName} description={profile?.handle ? `@${profile.handle}` : user?.email} />
          </View>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.s2 }}>
            <Button ref={edit} onPress={() => { setEditError(""); setEditing(true); }}>Edit profile</Button>
            <SignOutControl />
          </View>
          <ListRow title="Your private library" icon={Lock} chevron onPress={() => router.push("/(tabs)/library")} />
          <View style={{ gap: 6 }}>
            <Copy role="section">Public saves</Copy>
            <Copy tone="secondary">Only the saves you explicitly publish appear on your profile. Your library and highlights stay private.</Copy>
          </View>
        </>}
        {error ? <Notice tone="error" action="Try again" onAction={cursor && saves.length ? more : load}>{error}</Notice> : null}
        {saves.length ? <View>{saves.map((bookmark) => <BookmarkCard key={bookmark.id} bookmark={bookmark} onPress={(value) => router.push(`/bookmark/${value.id}`)} />)}</View> : null}
        {!loading && !saves.length && !error ? <EmptyState title="Share something worth reading" description="Your public saves will appear here when you choose to share them." /> : null}
        {cursor && profile?.handle ? <Button loading={busy && !editing} style={{ alignSelf: "flex-start" }} onPress={() => void more()}>More public saves</Button> : null}
      </ScrollView>
      <Sheet title="Edit profile" visible={editing} busy={busy} anchor={edit} onClose={() => setEditing(false)}
        footer={<Button variant="primary" loading={busy} onPress={() => void save()}>Save profile</Button>}>
        <TextField label="Display name" value={name} onChangeText={setName} />
        <TextField label="Handle" autoCapitalize="none" autoCorrect={false} value={handle} onChangeText={setHandle} />
        {editError ? <Notice tone="error">{editError}</Notice> : null}
      </Sheet>
    </AppShell>
  );
}
