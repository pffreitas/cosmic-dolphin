import {
  DarkTheme,
  DefaultTheme,
  ThemeProvider,
  type Theme,
} from "@react-navigation/native";
import { isRunningInExpoGo } from "expo";
import { useFonts } from "expo-font";
import { Stack, useRouter, useSegments, usePathname } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useRef, useState } from "react";
import "react-native-reanimated";
import { ShareIntentProvider, useShareIntentContext } from "expo-share-intent";
import { KeyboardAvoidingView, View, Platform } from "react-native";

import { LaunchSplash } from "@/components/LaunchSplash";
import { radius } from "@/constants/theme";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { useTheme } from "@/hooks/useTheme";
import { useKeyboardOpen } from "@/components/ui/theme";
import { CaptureProvider, useCaptures } from "@/contexts/CaptureContext";
import { PreferencesProvider } from "@/contexts/PreferencesContext";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { extractSharedUrl } from "@/lib/shareIntent";
import { androidShares, type AndroidShare } from "@/modules/share-queue";
import { saveQueue } from "@/lib/save-queue";
import { SearchProvider } from "@/contexts/SearchContext";

// The React splash takes over only after it has a frame to display.
void SplashScreen.preventAutoHideAsync().catch(() => {});
if (!isRunningInExpoGo()) SplashScreen.setOptions({ duration: 0, fade: false });

function RootLayoutNav({ onReady, launchVisible }: { onReady: () => void; launchVisible: boolean }) {
  const { scheme, colors } = useTheme();
  const reduceMotion = useReducedMotion();
  const router = useRouter();
  const pathname = usePathname();
  const segments = useSegments();
  const devGallery = __DEV__ && (pathname === "/dev/home" || pathname === "/dev/parts");
  const { session, isLoading, isReauthenticating, linkFailure } = useAuth();
  const skyHeader = pathname === "/dev/home" || (!isLoading && segments[0] !== "(auth)" && pathname !== "/dev/parts");
  const statusBarStyle = skyHeader || scheme === "dark" ? "light" : "dark";

  // React Navigation's own theme, fed from Signal so screen transitions and
  // native chrome do not flash a colour the palette does not contain.
  const base = scheme === "dark" ? DarkTheme : DefaultTheme;
  const navigationTheme: Theme = {
    ...base,
    colors: {
      ...base.colors,
      primary: colors.accent,
      background: colors.bg,
      card: colors.bg,
      text: colors.fg,
      border: colors.border,
      notification: colors.danger,
    },
  };

  const { drain } = useCaptures();
  const { hasShareIntent, shareIntent, error, resetShareIntent } = useShareIntentContext();
  const owner = useRef(session?.user.id);
  owner.current = session?.user.id;
  const bridge = androidShares();
  const consuming = useRef(false);
  const [arrival, setArrival] = useState<{ captureId?: string; noUrl?: boolean; queued?: string; error?: string }>();
  const [publicResult, setPublicResult] = useState(false);
  const [nativeReady, setNativeReady] = useState(!bridge);
  const [persisting, setPersisting] = useState(false);
  const openingShare = useRef(false);
  const [navigationLaidOut, setNavigationLaidOut] = useState(false);
  const typing = useKeyboardOpen();
  const waitingForShare = Platform.OS === "android" && !bridge && hasShareIntent && !consuming.current;

  // Capture before resolving/auth-routing. Consume this delivery only after the
  // durable write; clearing the OS intent allows a later same-URL share.
  useEffect(() => {
    if (Platform.OS !== "android" || bridge || !hasShareIntent || consuming.current) return;
    consuming.current = true;
    setPersisting(true);
    const url = extractSharedUrl(shareIntent);
    void (async () => {
      try {
        const entry = url ? await saveQueue.enqueue({ sourceUrl: url,
          captureSource: "android_share", capturePlatform: "android" }, session?.user.id) : undefined;
        setArrival(entry ? { captureId: entry.id } : { noUrl: true });
        resetShareIntent();
        if (entry) void drain().catch(() => {});
      } catch {
        setArrival({ error: "Couldn't save on this phone. Try again." });
      } finally { setPersisting(false); }
    })();
  }, [hasShareIntent, shareIntent, resetShareIntent, session, drain, bridge]);
  useEffect(() => {
    if (!bridge) return;
    let mounted = true;
    let lane = Promise.resolve();
    const refresh = () => {
      lane = lane.then(async () => {
        setPersisting(true);
        try {
          const deliveries: AndroidShare[] = JSON.parse(await bridge.readAndroidShares());
          for (const delivery of deliveries) {
            if (mounted) setPublicResult(false);
            const url = extractSharedUrl({ text: delivery.text });
            const entry = url ? await saveQueue.enqueue({ sourceUrl: url,
              captureSource: "android_share", capturePlatform: "android" }, owner.current, delivery) : undefined;
            await bridge.removeAndroidShares([delivery.id]);
            if (mounted) setArrival(entry ? { captureId: entry.id, queued: delivery.offline ? "1" : undefined } : { noUrl: true });
            if (entry) void drain().catch(() => {});
          }
        } catch { if (mounted) setArrival({ error: "Couldn't save on this phone. Try again." }); }
        finally { if (mounted) { setPersisting(false); setNativeReady(true); } }
      });
    };
    const subscription = bridge.addListener("onAndroidShare", refresh);
    refresh();
    return () => { mounted = false; subscription.remove(); };
  }, [bridge, drain]);
  useEffect(() => { if (!hasShareIntent) consuming.current = false; }, [hasShareIntent]);

  useEffect(() => {
    if (!devGallery && (isLoading || persisting || !nativeReady || waitingForShare)) return;
    if (devGallery) {
      if (navigationLaidOut) onReady();
      return;
    }
    if (arrival && (session || arrival.noUrl || arrival.error || arrival.queued)) {
      setPublicResult(!!(arrival.noUrl || arrival.error || arrival.queued));
      openingShare.current = true;
      router.replace({ pathname: "/share", params: { ...arrival, noUrl: arrival.noUrl ? "1" : undefined } });
      setArrival(undefined);
      return;
    }
    // Expo commits navigation asynchronously. Keep the auth effect from
    // overriding a result route while its durable arrival is opening.
    if (openingShare.current) {
      if (pathname !== "/share") return;
      openingShare.current = false;
      if (navigationLaidOut) onReady();
      return;
    }
    const inAuthGroup = segments[0] === "(auth)";
    if (!session && !inAuthGroup && !(pathname === "/share" && publicResult)) {
      router.replace("/(auth)/sign-in");
    } else if (session && inAuthGroup && !arrival && !isReauthenticating) {
      router.replace("/(tabs)");
    } else if (navigationLaidOut) {
      onReady();
    }
  }, [session, segments, isLoading, isReauthenticating, persisting, arrival, pathname, publicResult, nativeReady, router, devGallery, waitingForShare, navigationLaidOut, onReady]);

  // A link that failed is explained on sign-in, also to a reader who had moved on to another screen.
  const shownPath = useRef(pathname);
  shownPath.current = pathname;
  useEffect(() => {
    if (linkFailure && !isLoading && !session && shownPath.current !== "/sign-in") router.replace("/(auth)/sign-in");
  }, [linkFailure]); // eslint-disable-line react-hooks/exhaustive-deps -- once for each failed link

  // Log any errors with share intent
  useEffect(() => {
    if (error) {
      console.error("❌ Share Intent Error:", error);
    }
  }, [error]);

  // The launch splash covers this until the session is known.
  if (isLoading && !devGallery) return <View style={{ flex: 1, backgroundColor: colors.bg }} />;

  return (
    <ThemeProvider value={navigationTheme}>
      {/* Android draws edge to edge, so the keyboard covers the window. Every screen gets its room here; iOS screens make their own. */}
      <KeyboardAvoidingView behavior="padding" enabled={Platform.OS === "android" && typing} style={{ flex: 1 }} onLayout={() => setNavigationLaidOut(true)}>
        {!launchVisible && (
          <StatusBar
            style={statusBarStyle}
            backgroundColor={colors.bg}
            translucent={false}
          />
        )}
        <Stack screenOptions={{ headerShown: false, animation: reduceMotion ? "none" : "default" }}>
          <Stack.Screen name="(auth)" options={{ headerShown: false }} />
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen
            name="bookmark/[id]"
            options={{
              headerShown: false,
              presentation: "card",
              animation: reduceMotion ? "none" : "slide_from_right",
            }}
          />
          <Stack.Screen
            name="search"
            options={({ route }) => {
              // The shared header stays in place, so only the page below it changes.
              const inPlace = route.params && "from" in route.params && !!route.params.from;
              return {
                headerShown: false,
                presentation: "card",
                animation: inPlace || reduceMotion ? "none" : "slide_from_right",
              };
            }}
          />
          <Stack.Screen
            name="share"
            options={{
              headerShown: false,
              presentation: "modal",
              animation: reduceMotion ? "none" : "slide_from_bottom",
              sheetCornerRadius: radius.lg,
            }}
          />
          <Stack.Screen
            name="save"
            options={{ headerShown: false, presentation: "transparentModal", animation: "none" }}
          />
          <Stack.Screen name="topic" options={{ headerShown: false }} />
          <Stack.Screen name="collections" options={{ headerShown: false }} />
          <Stack.Screen name="reader/[id]" options={{ headerShown: false }} />
          <Stack.Screen name="profile" options={{ headerShown: false }} />
          <Stack.Screen name="settings" options={{ headerShown: false }} />
          <Stack.Screen name="+not-found" />
        </Stack>
      </KeyboardAvoidingView>
    </ThemeProvider>
  );
}

export default function RootLayout() {
  const [loaded, fontError] = useFonts({
    SpaceMono: require("../assets/fonts/SpaceMono-Regular.ttf"),
    Inter: require("../assets/fonts/Inter-400.ttf"),
    InterMedium: require("../assets/fonts/Inter-500.ttf"),
    InterSemibold: require("../assets/fonts/Inter-600.ttf"),
    SourceSerif: require("../assets/fonts/SourceSerif4-400.ttf"),
    SourceSerifSemibold: require("../assets/fonts/SourceSerif4-600.ttf"),
    CosmicReading16: require("../assets/fonts/CosmicReading16.ttf"),
    CosmicReading17: require("../assets/fonts/CosmicReading17.ttf"),
    CosmicReading19: require("../assets/fonts/CosmicReading19.ttf"),
    CosmicReading20: require("../assets/fonts/CosmicReading20.ttf"),
    CosmicReading23: require("../assets/fonts/CosmicReading23.ttf"),
    CosmicReading22: require("../assets/fonts/CosmicReading22.ttf"),
    CosmicReading26: require("../assets/fonts/CosmicReading26.ttf"),
    CosmicReading27: require("../assets/fonts/CosmicReading27.ttf"),
    CosmicReading28: require("../assets/fonts/CosmicReading28.ttf"),
    CosmicReading32: require("../assets/fonts/CosmicReading32.ttf"),
    CosmicReading43: require("../assets/fonts/CosmicReading43.ttf"),
    CosmicBoldItalic17: require("../assets/fonts/CosmicBoldItalic17.ttf"),
    CosmicBoldItalic20: require("../assets/fonts/CosmicBoldItalic20.ttf"),
    CosmicBoldItalic21: require("../assets/fonts/CosmicBoldItalic21.ttf"),
    CosmicBoldItalic23: require("../assets/fonts/CosmicBoldItalic23.ttf"),
    CosmicBoldItalic26: require("../assets/fonts/CosmicBoldItalic26.ttf"),
    CosmicBoldItalic27: require("../assets/fonts/CosmicBoldItalic27.ttf"),
    CosmicBoldItalic28: require("../assets/fonts/CosmicBoldItalic28.ttf"),
    CosmicBoldItalic35: require("../assets/fonts/CosmicBoldItalic35.ttf"),
    CosmicProse17: require("../assets/fonts/CosmicProse17.ttf"),
    CosmicProse23: require("../assets/fonts/CosmicProse23.ttf"),
    CosmicItalic17: require("../assets/fonts/CosmicItalic17.ttf"),
    CosmicItalic23: require("../assets/fonts/CosmicItalic23.ttf"),
    CosmicItalic21: require("../assets/fonts/CosmicItalic21.ttf"),
    CosmicItalic28: require("../assets/fonts/CosmicItalic28.ttf"),
    CosmicReading34: require("../assets/fonts/CosmicReading34.ttf"),
    CosmicReading35: require("../assets/fonts/CosmicReading35.ttf"),
    CosmicReading38: require("../assets/fonts/CosmicReading38.ttf"),
    CosmicReading46: require("../assets/fonts/CosmicReading46.ttf"),

  });

  const [ready, setReady] = useState(false);
  const [splashFinished, setSplashFinished] = useState(false);
  const onReady = useCallback(() => setReady(true), []);
  const onSplashFinished = useCallback(() => setSplashFinished(true), []);

  return (
    <View style={{ flex: 1 }}>
      {(loaded || fontError) && (
        <AuthProvider>
          <PreferencesProvider>
            <ShareIntentProvider options={{ debug: false, resetOnBackground: true }}>
              <CaptureProvider>
                <SearchProvider>
                  <RootLayoutNav onReady={onReady} launchVisible={!splashFinished} />
                </SearchProvider>
              </CaptureProvider>
            </ShareIntentProvider>
          </PreferencesProvider>
        </AuthProvider>
      )}
      {!splashFinished && <LaunchSplash ready={ready} onFinished={onSplashFinished} />}
    </View>
  );
}
