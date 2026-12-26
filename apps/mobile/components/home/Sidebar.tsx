import React, { useContext, useEffect, useRef, useState } from "react";
import { Animated, Easing, Platform, Pressable, ScrollView, StatusBar, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Archive, ChevronsUpDown, Clock3, Compass, Folder, Home, Inbox, Layers, LogOut, Plus, UserRound, X, type LucideIcon } from "lucide-react-native";
import type { BookmarkLibraryCounts, Collection } from "@cosmic-dolphin/api-client";
import { NavigationBrandSignature } from "@/components/BrandMark";
import { Avatar } from "@/components/ui/Avatar";
import { Copy } from "@/components/ui/Copy";
import { IconButton } from "@/components/ui/IconButton";
import { ListRow } from "@/components/ui/ListRow";
import { Notice } from "@/components/ui/Notice";
import { Segmented } from "@/components/ui/Segmented";
import { Sheet } from "@/components/ui/Sheet";
import { Skeleton } from "@/components/ui/Skeleton";
import { CONTROL_SCALE, ICON_STROKE, sansFont, TARGET, textStyle, useTheme } from "@/components/ui/theme";
import { motion, radius, space, effects } from "@/constants/theme";
import { useAuth } from "@/contexts/AuthContext";
import { usePreferences } from "@/contexts/PreferencesContext";
import { HomeFeedFixtureContext } from "@/hooks/HomeFeedFixtureContext";
import { useControlFocus } from "@/hooks/useControlFocus";
import { MobileAPI } from "@/lib/mobile-api";
import { sidebarCollections, sidebarLibraryRows, type SidebarLibraryQuery } from "./sidebar-data";

const WIDTH = 288;
const ICONS = { all: Layers, inbox: Inbox, "read-later": Clock3, archive: Archive };
const THEMES = [{ label: "System", value: "system" }, { label: "Light", value: "light" }, { label: "Dark", value: "dark" }] as const;

type Props = {
  counts: BookmarkLibraryCounts | null; reducedMotion?: boolean; homeActive?: boolean; onClose: () => void;
  onDestination: (destination: "/" | "/explore" | "/search" | "/profile" | "/save") => void;
  onLibrary: (query: SidebarLibraryQuery) => void;
};

/** The web sidebar, as a drawer. Keyed by account, so nothing of one reader is seen by the next. */
export function HomeSidebar(props: Props) {
  const { user } = useAuth();
  return <SidebarContent key={user?.id ?? "signed-out"} {...props} />;
}

function SidebarContent({ counts, reducedMotion = true, homeActive = true, onClose, onDestination, onLibrary }: Props) {
  const { colors, scheme } = useTheme();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const context = useContext(HomeFeedFixtureContext);
  const fixture = __DEV__ ? context : undefined;
  const [collections, setCollections] = useState<Collection[]>(fixture?.collections ?? []);
  const [loading, setLoading] = useState(!fixture);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [account, setAccount] = useState(false);
  const accountButton = useRef<View>(null);
  const { focusStyle: brandRing, ...brandFocus } = useControlFocus();
  const { focusStyle: accountRing, ...accountFocus } = useControlFocus();
  const slide = useRef(new Animated.Value(reducedMotion ? 0 : -WIDTH)).current;
  useEffect(() => {
    Animated.timing(slide, { toValue: 0, duration: reducedMotion ? 0 : 300, easing: Easing.bezier(...motion.easing), useNativeDriver: true }).start();
    return () => slide.stopAnimation();
  }, [slide, reducedMotion]);
  // The drawer covers the night-sky header, so the clock takes the drawer's ink. Android's drawer is in a window of its
  // own, which keeps the header's white icons, so there the sky stays behind them.
  useEffect(() => {
    if (Platform.OS === "android") return;
    const entry = StatusBar.pushStackEntry({ barStyle: scheme === "dark" ? "light-content" : "dark-content", animated: !reducedMotion });
    return () => { StatusBar.popStackEntry(entry); };
  }, [scheme, reducedMotion]);
  useEffect(() => {
    if (fixture) return;
    if (!user?.id) { setLoading(false); return; }
    let current = true;
    setLoading(true);
    setFailed(false);
    void MobileAPI.collections(user.id)
      .then(result => { if (current) setCollections(result); })
      .catch(() => { if (current) setFailed(true); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [user?.id, fixture, retry]);
  const name: string = fixture?.readerName ?? user?.user_metadata?.full_name ?? user?.user_metadata?.name ?? user?.email?.split("@")[0] ?? "You";
  const email = fixture?.readerEmail ?? user?.email;
  const picture = fixture ? undefined : (user?.user_metadata?.avatar_url ?? user?.user_metadata?.picture);
  const tree = sidebarCollections(fixture?.collections ?? collections, counts);
  return <>
    <Animated.View accessibilityViewIsModal={!account} onAccessibilityEscape={onClose} style={{
      width: WIDTH, maxWidth: "85%", height: "100%", paddingTop: insets.top, paddingBottom: insets.bottom,
      backgroundColor: colors.bgSubtle, borderRightWidth: 1, borderColor: colors.border, boxShadow: effects[scheme].shadowDialog, transform: [{ translateX: slide }],
    }}>
      {Platform.OS === "android" ? <View testID="drawer-status-sky" style={{ position: "absolute", top: 0, left: 0, right: 0, height: insets.top, backgroundColor: colors.skyBg }} /> : null}
      <View style={{ height: 56, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingLeft: space.s4, paddingRight: space.s1 }}>
        <Pressable {...brandFocus} accessibilityRole="button" accessibilityLabel="Cosmic Dolphin home" onPress={() => onDestination("/")}
          style={[{ flexShrink: 1, minHeight: TARGET, flexDirection: "row", alignItems: "center", paddingHorizontal: space.s2 }, brandRing]}>
          <NavigationBrandSignature />
        </Pressable>
        <IconButton icon={X} label="Close navigation" onPress={onClose} />
      </View>
      <ScrollView accessibilityLabel="Navigation" showsVerticalScrollIndicator={false} style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: space.s3, paddingTop: space.s1, paddingBottom: space.s5, gap: space.s4 }}>
        <View>
          <SidebarRow label="Home" icon={Home} active={homeActive} onPress={() => onDestination("/")} />
          <SidebarRow label="Explore" icon={Compass} onPress={() => onDestination("/explore")} />
          <SidebarRow label="Save a link" icon={Plus} onPress={() => onDestination("/save")} />
        </View>
        <Group title="Library">
          {sidebarLibraryRows(counts).map(row => <SidebarRow key={row.key} label={row.label} icon={ICONS[row.key]} count={row.count ?? "—"} onPress={() => onLibrary(row.query)} />)}
        </Group>
        <Group title="Topics">
          {loading ? <View style={{ paddingHorizontal: 10 }}><Skeleton kind="rows" count={3} /></View>
            : failed ? <Notice tone="error" action="Try again" onAction={() => setRetry(value => value + 1)}>Topics couldn’t load.</Notice>
              : tree.length ? tree.map(node => <View key={node.id}>
                <SidebarRow label={node.name} icon={Folder} count={counts ? node.count : "—"} onPress={() => onLibrary({ collectionId: node.id, name: node.name })} />
                {node.children.length ? <View style={{ marginLeft: 19, borderLeftWidth: 1, borderColor: colors.border, paddingLeft: space.s2 }}>
                  {node.children.map(child => <SidebarRow key={child.id} label={child.name} count={counts ? child.count : "—"} onPress={() => onLibrary({ collectionId: child.id, name: child.name })} />)}
                </View> : null}
              </View>)
                : <View style={{ paddingHorizontal: 10, paddingVertical: space.s1 }}><Copy role="meta" tone="tertiary">Topics appear here as Cosmic finds groupings worth keeping.</Copy></View>}
        </Group>
      </ScrollView>
      {user || fixture ? <View style={{ borderTopWidth: 1, borderColor: colors.border, padding: space.s2 }}>
        <Pressable ref={accountButton} {...accountFocus} accessibilityRole="button" accessibilityLabel={`${name} Account menu`} accessibilityState={{ expanded: account }} onPress={() => setAccount(true)}
          style={({ pressed }) => [{ minHeight: 52, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: space.s2, borderRadius: radius.sm, backgroundColor: account || pressed ? colors.bgInset : "transparent" }, accountRing]}>
          <Avatar name={name} uri={picture} />
          <View style={{ flex: 1 }}>
            <Label role="bodySm" strong>{name}</Label>
            {email ? <Label role="meta" tone="fgTertiary">{email}</Label> : null}
          </View>
          <ChevronsUpDown size={16} strokeWidth={ICON_STROKE} color={colors.fgTertiary} />
        </Pressable>
      </View> : null}
    </Animated.View>
    <AccountSheet visible={account} anchor={accountButton} onClose={() => setAccount(false)} onProfile={() => { setAccount(false); onDestination("/profile"); }} />
  </>;
}

function AccountSheet({ visible, anchor, onClose, onProfile }: { visible: boolean; anchor: React.RefObject<View | null>; onClose: () => void; onProfile: () => void }) {
  const { signOut, signOutBusy, signOutError } = useAuth();
  const { appearance, update } = usePreferences();
  return <Sheet title="Account" visible={visible} busy={signOutBusy} anchor={anchor} onClose={onClose}>
    <ListRow title="Your profile" icon={UserRound} chevron disabled={signOutBusy} onPress={onProfile} />
    <View style={{ gap: space.s2 }}>
      <Copy role="section">Theme</Copy>
      <Segmented label="Theme" options={THEMES} value={appearance} onChange={value => update({ appearance: value })} />
    </View>
    <ListRow title={signOutBusy ? "Signing out…" : "Sign out"} icon={LogOut} disabled={signOutBusy} last onPress={() => { void signOut().catch(() => {}); }} />
    {signOutError ? <Notice tone="error">{signOutError}</Notice> : null}
  </Sheet>;
}

/** The drawer is one control, so its words stop growing where a button's do. */
function Label({ children, role, tone = "fg", strong = false, heading = false, lines = 1 }: { children: string; role: "section" | "bodySm" | "meta"; tone?: "fg" | "fgSecondary" | "fgTertiary"; strong?: boolean; heading?: boolean; lines?: number }) {
  const { colors } = useTheme();
  return <Text accessibilityRole={heading ? "header" : undefined} numberOfLines={lines} maxFontSizeMultiplier={CONTROL_SCALE} style={[textStyle(role), strong && { fontFamily: sansFont(500) }, { flexShrink: 1, color: colors[tone] }]}>{children}</Text>;
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return <View style={{ gap: space.s1 }}>
    <View style={{ paddingHorizontal: 10 }}><Label role="section" heading>{title}</Label></View>
    <View>{children}</View>
  </View>;
}

/** A place to go, and how much is there. Rows touch, so no two of them share a tap. */
function SidebarRow({ label, icon: Icon, active = false, count, onPress }: { label: string; icon?: LucideIcon; active?: boolean; count?: number | string; onPress: () => void }) {
  const { colors } = useTheme();
  const { focusStyle, ...focusEvents } = useControlFocus();
  return <Pressable {...focusEvents} accessibilityRole="button" accessibilityLabel={label} accessibilityHint={typeof count === "number" ? `${count} ${count === 1 ? "save" : "saves"}` : undefined} accessibilityState={active ? { selected: true } : undefined} onPress={onPress}
    style={({ pressed }) => [{
      minHeight: TARGET, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.sm,
      backgroundColor: active ? colors.bgPanel : pressed ? colors.bgInset : "transparent", boxShadow: active ? `inset 0 0 0 1px ${colors.border}` : undefined,
    }, focusStyle]}>
    {Icon ? <Icon size={18} strokeWidth={ICON_STROKE} color={active ? colors.accent : colors.fgTertiary} /> : null}
    <View style={{ flex: 1 }}><Label role="bodySm" lines={2} strong={active} tone={active ? "fg" : "fgSecondary"}>{label}</Label></View>
    {count === undefined ? null : <Label role="meta" tone="fgTertiary">{String(count)}</Label>}
  </Pressable>;
}
