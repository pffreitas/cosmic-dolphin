import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  AccessibilityInfo,
  BackHandler,
  FlatList,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  View,
  type TextInput,
} from "react-native";
import { CloudOff, SearchX } from "lucide-react-native";
import Animated, {
  Easing,
  ReduceMotion,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import {
  useFocusEffect,
  useLocalSearchParams,
  useNavigation,
  useRouter,
} from "expo-router";
import type { SearchHitV2, SearchScopeV2 } from "@cosmic-dolphin/api-client";
import { useNativeSearch } from "@/contexts/SearchContext";
import { useAuth } from "@/contexts/AuthContext";
import { globalSearchScope, normalizeSearchQuery } from "@/lib/search-history";
import { motion, space } from "@/constants/theme";
import { Button } from "@/components/ui/Button";
import { Copy } from "@/components/ui/Copy";
import { EmptyState } from "@/components/ui/EmptyState";
import { Notice } from "@/components/ui/Notice";
import { GUTTER, useTheme } from "@/components/ui/theme";
import { AppShell } from "@/components/AppShell";
import { FloatingNavigation } from "@/components/home/FloatingNavigation";
import { SearchHeader } from "@/components/search/SearchHeader";
import {
  activeFilterChips,
  SearchSuggestions,
  SearchFilterBar,
} from "@/components/search/SearchSuggestions";
import {
  findingSavesMessage,
  loadingMoreMatchesMessage,
  SearchLoading,
} from "@/components/search/SearchLoading";
import { SearchSheets } from "@/components/search/SearchSheets";
import {
  SearchAnswer,
  ASK_DOCK_SPACE,
  askDockShown,
  SearchAskDock,
} from "@/components/search/SearchAnswer";
import {
  SearchRow,
  relatedCoverageNote,
  searchErrorMessage,
} from "@/components/search/SearchUI";

export default function SearchScreen() {
  const { controller } = useNativeSearch();
  const params = useLocalSearchParams<{ q?: string; from?: string }>();
  const entry = useRef({
    owner: controller.owner,
    generation: controller.generation,
    query: params.q,
  });
  return (
    <SearchRoute
      key={`${controller.owner}:${controller.generation}`}
      from={params.from}
      prefill={
        entry.current.owner === controller.owner &&
        entry.current.generation === controller.generation
          ? entry.current.query
          : undefined
      }
    />
  );
}
function SearchRoute({ prefill, from }: { prefill?: string; from?: string }) {
  const { controller, state } = useNativeSearch();
  const { user, isLoading, requireSignIn } = useAuth();
  const { colors } = useTheme();
  const router = useRouter();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const [headerReady, setHeaderReady] = useState(false);
  const input = useRef<TextInput>(null);
  const list = useRef<FlatList<SearchHitV2>>(null);
  const filtersButton = useRef<View>(null);
  /** What opened the passage or the answer. */
  const opener = useRef<View | null>(null);
  const [filters, setFilters] = useState<SearchScopeV2>();
  const [showAnswer, setShowAnswer] = useState(false);
  const answerVisible = showAnswer && !!state.ask;
  const modalVisible = !!(filters || state.preview || answerVisible);
  const reducedMotion = useReducedMotion();
  const inPlace = !!from;
  const animateHeader = inPlace && !reducedMotion;
  const progress = useSharedValue(animateHeader ? 0 : 1);
  const contentStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateY: (1 - progress.value) * space.s3 }],
  }));
  const leaving = useRef(false);
  const keyboard = useRef(false);
  const initialized = useRef(false);
  const returning = useRef(false);
  useLayoutEffect(() => {
    if (!initialized.current) {
      initialized.current = true;
      controller.fresh(prefill || "");
    }
    const show = Keyboard.addListener("keyboardDidShow", () => {
      keyboard.current = true;
    });
    const hide = Keyboard.addListener("keyboardDidHide", () => {
      keyboard.current = false;
    });
    return () => {
      show.remove();
      hide.remove();
      controller.stop();
      controller.closePreview();
    };
  }, [controller, prefill]);
  const focusSearch = useCallback(() => {
    if (!leaving.current && !returning.current) input.current?.focus();
  }, []);
  useEffect(() => {
    if (!inPlace || !headerReady || !user?.id || isLoading) return;
    if (reducedMotion) {
      focusSearch();
      return;
    }
    progress.value = withTiming(
      1,
      {
        duration: motion.duration,
        easing: Easing.bezier(...motion.easing),
        reduceMotion: ReduceMotion.System,
      },
      (finished) => {
        if (finished) runOnJS(focusSearch)();
      },
    );
  }, [
    focusSearch,
    headerReady,
    inPlace,
    isLoading,
    progress,
    reducedMotion,
    user?.id,
  ]);
  useEffect(() => {
    if (
      !controller.owner ||
      state.phase !== "idle" ||
      state.draft ||
      state.facets.phase !== "idle"
    )
      return;
    const timer = setTimeout(
      () => void controller.loadFacets("suggestions"),
      250,
    );
    return () => clearTimeout(timer);
  }, [controller, state.phase, state.draft, state.facets.phase]);
  useEffect(() => {
    if (state.phase === "loading")
      list.current?.scrollToOffset({ offset: 0, animated: false });
  }, [state.phase, state.intent]);
  const pendingMessage =
    state.phase === "loading"
      ? findingSavesMessage
      : state.pageLoading
        ? loadingMoreMatchesMessage
        : undefined;
  const announcement =
    pendingMessage ??
    (state.ask
      ? `Answer ${state.ask.phase}`
      : state.phase === "ready"
        ? `${state.hits.length} ${state.hits.length === 1 ? "match" : "matches"} loaded${state.offline ? " on this phone" : ""}`
        : `Search ${state.phase}`);
  useEffect(() => {
    if (Platform.OS !== "android" || !pendingMessage) {
      AccessibilityInfo.announceForAccessibility(announcement);
    }
  }, [announcement, pendingMessage]);
  useFocusEffect(
    useCallback(() => {
      if (returning.current) {
        returning.current = false;
        requestAnimationFrame(() =>
          list.current?.scrollToOffset({
            offset: controller.getSnapshot().scrollOffset,
            animated: false,
          }),
        );
      }
      return () => {
        Keyboard.dismiss();
        controller.stop();
      };
    }, [controller]),
  );
  const closeFilters = () => setFilters(undefined);
  const consumeBack = () => {
    if (keyboard.current || Keyboard.isVisible()) {
      Keyboard.dismiss();
      return true;
    }
    if (filters) {
      closeFilters();
      return true;
    }
    if (state.preview) {
      controller.closePreview();
      return true;
    }
    if (answerVisible) {
      setShowAnswer(false);
      return true;
    }
    return false;
  };
  const finishBack = () => router.back();
  const back = () => {
    if (consumeBack() || leaving.current) return;
    controller.stop();
    if (!animateHeader || !user || state.phase === "auth") {
      finishBack();
      return;
    }
    leaving.current = true;
    progress.value = withTiming(
      0,
      {
        duration: motion.durationFast,
        easing: Easing.bezier(...motion.easing),
        reduceMotion: ReduceMotion.System,
      },
      (finished) => {
        if (finished) runOnJS(finishBack)();
      },
    );
  };
  useEffect(() => {
    const subscription = BackHandler.addEventListener(
      "hardwareBackPress",
      () => {
        if (returning.current) return false;
        back();
        return true;
      },
    );
    const unsubscribe = navigation.addListener("beforeRemove", (event) => {
      // The floating menu closes every screen at once. Only a step back stops here.
      if (event.data.action.type === "POP_TO_TOP") return;
      if (keyboard.current || modalVisible) {
        event.preventDefault();
        consumeBack();
      }
    });
    return () => {
      subscription.remove();
      unsubscribe();
    };
  });
  const open = (id: string) => {
    Keyboard.dismiss();
    returning.current = true;
    setShowAnswer(false);
    controller.closePreview();
    controller.stop();
    router.push(`/bookmark/${id}`);
  };
  const changedDraft =
    !!state.intent && normalizeSearchQuery(state.draft) !== state.intent.query;
  const activeAsk =
    state.ask?.phase === "starting" || state.ask?.phase === "streaming";
  const canAsk =
    !!state.intent &&
    !!state.page &&
    !state.offline &&
    !changedDraft &&
    state.capabilities?.ask === "ready" &&
    !activeAsk;
  const menuBottom =
    space.s4 + (askDockShown(state, canAsk) ? ASK_DOCK_SPACE : 0);
  const filterCount = activeFilterChips(state.scope, state.facets).length;
  const hasMore =
    state.page?.hasMore ||
    (state.offline && state.hits.length < state.offline.hits.length);
  const coverageNote = relatedCoverageNote(state.page?.coverage);
  const refresh = () => {
    controller.closePreview();
    controller.retry();
  };
  const changed = ["RESULTS_CHANGED", "CURSOR_EXPIRED"].includes(state.error ?? "");
  // A page that failed to load says so where the list ends. Anything else says so at the top.
  const failedBelow = !!state.error && state.hits.length > 0 && state.error !== "INVALID_QUERY";
  const problem = state.error ? (
    <Notice
      tone="error"
      action={changed ? "Refresh results" : "Try again"}
      onAction={failedBelow && !changed ? () => void controller.more() : refresh}
    >
      {changed || state.error === "INVALID_QUERY"
        ? searchErrorMessage(state.error)
        : `${failedBelow ? "More matches could not be loaded" : "Your saves could not be searched"}. ${searchErrorMessage(state.error)}`}
    </Notice>
  ) : null;
  const signIn = () => {
    requireSignIn();
    router.replace("/(auth)/sign-in");
  };
  if (isLoading || !user || state.phase === "auth")
    return (
      <AppShell title="Search">
        {isLoading ? (
          <View style={{ padding: GUTTER }}>
            <Copy tone="secondary">Checking your account…</Copy>
          </View>
        ) : (
          <EmptyState
            title="Sign in to search your saves"
            description="Your saves are kept in your account."
            action="Sign in"
            onAction={signIn}
          />
        )}
      </AppShell>
    );
  return (
    <SafeAreaView
      edges={["bottom", "left", "right"]}
      style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top }}
    >
      {/* Android gets its room from the root layout. */}
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <SearchHeader
          onReady={() => setHeaderReady(true)}
          inputRef={input}
          onBack={back}
          from={from}
          progress={progress}
        />
        {/* The menu is placed in this box, which ends above the keyboard. */}
        <View style={{ flex: 1 }}>
          <Animated.View style={[{ flex: 1 }, contentStyle]}>
            <FlatList
              ref={list}
              style={{ flex: 1 }}
              data={state.hits}
              renderItem={({ item }) => (
                <SearchRow
                  hit={item}
                  open={() => open(item.bookmarkId)}
                  preview={(button) => {
                    Keyboard.dismiss();
                    opener.current = button.current;
                    void controller.preview(
                      item.bookmarkId,
                      item.title,
                      item.domain,
                      item.evidence,
                    );
                  }}
                />
              )}
              keyExtractor={(item) => item.bookmarkId}
              keyboardShouldPersistTaps="handled"
              onScroll={(e) => controller.place(e.nativeEvent.contentOffset.y)}
              scrollEventThrottle={100}
              contentContainerStyle={{ paddingHorizontal: GUTTER }}
              ListHeaderComponent={
                <View style={{ gap: space.s3 }}>
                  {state.phase !== "idle" || filterCount ? (
                    <SearchFilterBar
                      filtersRef={filtersButton}
                      onFilters={() => {
                        Keyboard.dismiss();
                        setFilters({ ...state.scope });
                        void controller.loadFacets();
                      }}
                    />
                  ) : null}
                  {changedDraft ? (
                    <Copy tone="secondary">
                      Showing matches for “{state.intent!.query}”. Search again
                      to use your new words.
                    </Copy>
                  ) : null}
                  {state.historyError ? (
                    <Notice
                      tone="error"
                      action="Try again"
                      onAction={() => void controller.purgeHistory()}
                    >
                      {state.historyError}
                    </Notice>
                  ) : null}
                  {state.offline ? (
                    <Notice
                      icon={CloudOff}
                      action="Try again"
                      onAction={refresh}
                    >
                      {`These matches come from this phone, as it was on ${new Date(state.offline.cachedAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}. Notes and article text are searched online.${
                        state.offline.missingMetadata
                          ? ` ${state.offline.missingMetadata} ${state.offline.missingMetadata === 1 ? "save is" : "saves are"} left out, because this phone cannot tell if your filters apply.`
                          : ""
                      }`}
                    </Notice>
                  ) : null}
                  {state.phase === "loading" ? (
                    <SearchLoading reducedMotion={reducedMotion} />
                  ) : null}
                  {failedBelow ? null : problem}
                  {state.page && state.page.coverage.literal !== "ok" ? (
                    <Notice action="Try again" onAction={refresh}>
                      Some saves could not be searched in full, so matches may
                      be missing.
                    </Notice>
                  ) : null}
                  {state.phase === "idle" ? <SearchSuggestions /> : null}
                  {state.phase === "ready" && !state.hits.length ? (
                    <EmptyState
                      icon={SearchX}
                      title={
                        state.offline
                          ? "No matches on this phone"
                          : state.page?.coverage.status === "limited"
                            ? "No matches in what could be searched"
                            : filterCount
                              ? "No matches with these filters"
                              : "No matches"
                      }
                      description={
                        state.offline
                          ? "Your Library may still have some. Try again when you are online."
                          : filterCount
                            ? "Try different words or remove your filters."
                            : "Try a different title, phrase, note or URL."
                      }
                      action={
                        filterCount ? "Reset filters" : "Try another search"
                      }
                      onAction={() => {
                        if (filterCount) controller.apply(globalSearchScope());
                        else {
                          controller.clear();
                          input.current?.focus();
                        }
                      }}
                    />
                  ) : null}
                </View>
              }
              ListFooterComponent={
                <View
                  style={{
                    gap: space.s3,
                    paddingTop: space.s5,
                    paddingBottom: menuBottom + space.s7 + space.s4,
                  }}
                >
                  {state.phase === "ready" && state.hits.length ? (
                    <Copy role="meta" tone="tertiary" align="center">
                      {state.hits.length}{" "}
                      {state.hits.length === 1 ? "match" : "matches"}
                      {hasMore || state.page?.coverage.status === "limited"
                        ? " loaded"
                        : ""}
                      {coverageNote ? `\n${coverageNote}` : ""}
                    </Copy>
                  ) : null}
                  {failedBelow ? (
                    problem
                  ) : state.pageLoading ? (
                    <SearchLoading more reducedMotion={reducedMotion} />
                  ) : hasMore ? (
                    <Button onPress={() => void controller.more()}>
                      Load more matches
                    </Button>
                  ) : null}
                </View>
              }
            />
            <SearchAskDock
              canAsk={canAsk}
              onShowAnswer={(button) => {
                opener.current = button.current;
                setShowAnswer(true);
              }}
            />
          </Animated.View>
          <FloatingNavigation homeActive={false} bottom={menuBottom} />
        </View>
      </KeyboardAvoidingView>
      <SearchSheets
        answer={answerVisible ? <SearchAnswer canAsk={canAsk} /> : undefined}
        closeAnswer={() => setShowAnswer(false)}
        filters={filters}
        setFilters={setFilters}
        closeFilters={closeFilters}
        closePreview={() => controller.closePreview()}
        open={open}
        filtersAnchor={filtersButton}
        anchor={opener}
      />
    </SafeAreaView>
  );
}
