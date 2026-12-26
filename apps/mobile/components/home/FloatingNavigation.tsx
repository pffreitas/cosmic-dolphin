import React, { useCallback, useContext, useEffect, useRef, useState } from "react";
import { AccessibilityInfo, findNodeHandle, Keyboard, Modal, Platform, Pressable, View } from "react-native";
import { BlurView } from "expo-blur";
import { Menu } from "lucide-react-native";
import Animated, { Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { useFocusEffect, useNavigation, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { BookmarkLibraryCounts } from "@cosmic-dolphin/api-client";
import { motion, radius, space, effects } from "@/constants/theme";
import { useAuth } from "@/contexts/AuthContext";
import { HomeFeedFixtureContext } from "@/hooks/HomeFeedFixtureContext";
import { useControlFocus } from "@/hooks/useControlFocus";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { NavigationMark } from "@/components/BrandMark";
import { MobileAPI } from "@/lib/mobile-api";
import { HomeSidebar } from "./Sidebar";
import { useKeyboardOpen } from "@/components/ui/theme";
import { useTheme } from "@/hooks/useTheme";

type Props = { counts?: BookmarkLibraryCounts | null; homeActive?: boolean; /** On Home, choosing Home again goes to the top. */ onHome?: () => void; /** Distance from the parent's bottom edge, where the parent already clears the OS insets. */ bottom?: number };

/** One compact navigation door, with a contrasting fill and OS insets. */
export function FloatingNavigation(props: Props) {
  const { user } = useAuth();
  return <NavigationControl key={user?.id ?? "signed-out"} {...props} />;
}

function NavigationControl({ counts, homeActive = true, onHome, bottom }: Props) {
  const { colors, scheme } = useTheme();
  const { user } = useAuth();
  const fixture = useContext(HomeFeedFixtureContext);
  const router = useRouter();
  const rootNavigation = useNavigation("/");
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const navButton = useRef<View>(null);
  const { focusStyle: navRing, ...navFocusEvents } = useControlFocus();
  const { focusStyle: homeRing, ...homeFocusEvents } = useControlFocus();
  const ring = navRing.outlineWidth ? navRing : homeRing;
  const homeProgress = useSharedValue(0);
  const homeSegmentStyle = useAnimatedStyle(() => ({
    width: homeProgress.value * (space.s7 + 1),
    opacity: homeProgress.value,
  }));
  const [menu, setMenu] = useState(false);
  // Android's screens shrink to sit above the keyboard, which would bring the button up over the field in use.
  // A screen that sets `bottom` has already made a place for it.
  const typing = useKeyboardOpen() && Platform.OS === "android" && bottom === undefined;
  const [loadedCounts, setLoadedCounts] = useState<BookmarkLibraryCounts | null>(null);
  useFocusEffect(useCallback(() => () => setMenu(false), []));
  useEffect(() => {
    if (!menu || counts !== undefined || fixture || !user?.id) return;
    let current = true;
    void MobileAPI.counts().then(value => { if (current) setLoadedCounts(value); }).catch(() => {});
    return () => { current = false; };
  }, [menu, counts, fixture, user?.id]);
  useEffect(() => {
    if (homeActive) return;
    homeProgress.value = withTiming(1, { duration: motion.duration, easing: Easing.bezier(...motion.easing), reduceMotion: ReduceMotion.System });
  }, [homeActive, homeProgress]);
  const closeMenu = () => {
    setMenu(false);
    requestAnimationFrame(() => {
      navButton.current?.focus();
      const node = findNodeHandle(navButton.current);
      if (node) AccessibilityInfo.setAccessibilityFocus(node);
    });
  };
  /** Land on the Home that was left. A save can push a second set of tabs, so close every screen before choosing Home. */
  const goHome = () => {
    Keyboard.dismiss();
    if (router.canDismiss()) router.dismissAll();
    router.navigate("/");
  };
  const go = (href: "/" | "/search" | "/profile" | "/explore" | "/save") => {
    setMenu(false);
    if (href === "/") { if (homeActive && onHome) onHome(); else goHome(); }
    else if (href === "/profile") rootNavigation.navigate("profile" as never);
    else router.push(href);
  };
  return <>
    {typing ? null : <View style={[{ position: "absolute", left: insets.left + space.s4, bottom: bottom ?? insets.bottom + space.s4, zIndex: 40, borderRadius: radius.pill, boxShadow: effects[scheme].shadowFloatingNav }, ring, { outlineColor: colors.focus }]}>
      <BlurView intensity={20} tint={scheme === "dark" ? "dark" : "light"} style={{ borderRadius: radius.pill, overflow: "hidden" }}>
        <View style={{ flexDirection: "row", alignItems: "center", backgroundColor: colors.navSurface }}>
          <Pressable ref={navButton} {...navFocusEvents} accessibilityRole="button" accessibilityLabel="Open navigation" accessibilityState={{ expanded: menu }}
            onPress={() => { Keyboard.dismiss(); setMenu(true); }}
            style={({ pressed }) => ({ width: space.s7, height: space.s7, alignItems: "center", justifyContent: "center", borderRadius: radius.pill, backgroundColor: pressed ? colors.accentHover : "transparent" })}>
            <Menu size={20} strokeWidth={1.8} color={colors.accentFg} />
          </Pressable>
          {homeActive === false ? (
            <Animated.View style={[{ flexDirection: "row", alignItems: "center", overflow: "hidden" }, homeSegmentStyle]}>
              <View style={{ width: 1, height: 22, backgroundColor: colors.accentFg, opacity: 0.2 }} />
              <Pressable {...homeFocusEvents} accessibilityRole="button" accessibilityLabel="Go to Home"
                onPress={goHome}
                style={({ pressed }) => ({ width: space.s7, height: space.s7, alignItems: "center", justifyContent: "center", borderRadius: radius.pill, backgroundColor: pressed ? colors.accentHover : "transparent" })}>
                <NavigationMark on="chrome" width={space.s5} />
              </Pressable>
            </Animated.View>
          ) : null}
        </View>
      </BlurView>
    </View>}
    <Modal visible={menu} transparent animationType="none" onRequestClose={closeMenu}>
      <View style={{ flex: 1, flexDirection: "row" }}>
        {/* The scrim is for a finger. VoiceOver has the drawer's own Close button, so it is told of one. */}
        <Pressable accessible={Platform.OS !== "ios"} accessibilityLabel="Close navigation" onPress={closeMenu} style={{ position: "absolute", width: "100%", height: "100%", backgroundColor: colors.overlay }} />
        {menu ? <HomeSidebar homeActive={homeActive} counts={counts ?? fixture?.counts ?? loadedCounts} reducedMotion={reducedMotion} onClose={closeMenu} onDestination={go}
          onLibrary={query => { setMenu(false); router.push({ pathname: "/library", params: query }); }} /> : null}
      </View>
    </Modal>
  </>;
}
