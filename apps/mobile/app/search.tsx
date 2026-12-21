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
  StyleSheet,
  Text,
  TextInput,
  View,
  findNodeHandle,
} from "react-native";
import { SearchX } from "lucide-react-native";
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
import { useTheme } from "@/hooks/useTheme";
import { textStyle } from "@/constants/fonts";
import { motion, radius, space } from "@/constants/theme";
import { AppShell } from "@/components/AppShell";
import { FloatingNavigation } from "@/components/web-home/FloatingNavigation";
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
  SearchControl as Control,
  SearchCopy as Copy,
  SearchRow,
  searchStyles as styles,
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
  const focusFilters = () =>
    requestAnimationFrame(() => {
      const node = findNodeHandle(filtersButton.current);
      if (node) AccessibilityInfo.setAccessibilityFocus(node);
    });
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
  const closeFilters = () => {
    setFilters(undefined);
    focusFilters();
  };
  const closePreview = () => {
    const node = controller.previewReturnNode();
    controller.closePreview();
    requestAnimationFrame(() => {
      if (node) AccessibilityInfo.setAccessibilityFocus(node);
    });
  };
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
      closePreview();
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
  if (isLoading || !user || state.phase === "auth")
    return (
      <AppShell title="Search">
        <View style={styles.body}>
          <Copy heading>
            {isLoading
              ? "Checking your account"
              : "Sign in to search your saves"}
          </Copy>
          {!isLoading ? (
            <Control
              title="Sign in"
              onPress={() => {
                requireSignIn();
                router.replace("/(auth)/sign-in");
              }}
            />
          ) : null}
        </View>
      </AppShell>
    );
  return (
    <SafeAreaView
      edges={["bottom", "left", "right"]}
      style={[
        styles.fill,
        { backgroundColor: colors.bg, paddingTop: insets.top },
      ]}
    >
      <KeyboardAvoidingView
        accessibilityElementsHidden={modalVisible}
        importantForAccessibility={
          modalVisible ? "no-hide-descendants" : "auto"
        }
        style={styles.fill}
        behavior="padding"
      >
        <SearchHeader
          onReady={() => setHeaderReady(true)}
          inputRef={input}
          onBack={back}
          from={from}
          progress={progress}
        />
        {/* The menu is placed in this box, which ends above the keyboard. */}
        <View style={styles.fill}>
          <Animated.View style={[styles.fill, contentStyle]}>
            <FlatList
              ref={list}
              style={styles.fill}
              data={state.hits}
              renderItem={({ item }) => (
                <SearchRow
                  hit={item}
                  open={() => open(item.bookmarkId)}
                  preview={() => {
                    Keyboard.dismiss();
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
              contentContainerStyle={styles.body}
              ListHeaderComponent={
                <View style={{ gap: space.s2 }}>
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
                    <Copy>
                      Showing matches for “{state.intent!.query}”. Submit your new
                      search to Ask.
                    </Copy>
                  ) : null}
                  {state.historyError ? (
                    <View style={styles.notice}>
                      <Copy>{state.historyError}</Copy>
                      <Control
                        title="Retry erasing recent searches"
                        onPress={() => void controller.purgeHistory()}
                      />
                    </View>
                  ) : null}
                  {state.offline ? (
                    <View
                      style={[
                        styles.notice,
                        {
                          backgroundColor: colors.bgSubtle,
                          borderColor: colors.border,
                        },
                      ]}
                    >
                      <Copy heading>On this phone</Copy>
                      <Copy>
                        Only cached saves are searched. Results may be incomplete
                        or out of date.
                      </Copy>
                      <Copy>
                        Cached {new Date(state.offline.cachedAt).toLocaleString()}
                        . Notes and article text are searched online.
                      </Copy>
                      {state.offline.missingMetadata ? (
                        <Copy>
                          {state.offline.missingMetadata} cached saves excluded
                          because filter metadata is missing.
                        </Copy>
                      ) : null}
                      <Control title="Retry online Find" onPress={refresh} />
                    </View>
                  ) : null}
                  {state.phase === "loading" ? (
                    <SearchLoading reducedMotion={reducedMotion} />
                  ) : null}
                  {state.error ? (
                    <View style={styles.notice}>
                      <Copy heading>
                        {["RESULTS_CHANGED", "CURSOR_EXPIRED"].includes(
                          state.error,
                        )
                          ? "These matches may have changed"
                          : "Search is unavailable"}
                      </Copy>
                      <Copy>{searchErrorMessage(state.error)}</Copy>
                      <Control
                        title={
                          ["RESULTS_CHANGED", "CURSOR_EXPIRED"].includes(
                            state.error,
                          )
                            ? "Refresh results"
                            : "Retry Find"
                        }
                        onPress={
                          state.hits.length &&
                          !["RESULTS_CHANGED", "CURSOR_EXPIRED"].includes(
                            state.error,
                          )
                            ? () => void controller.more()
                            : refresh
                        }
                      />
                      {state.hits.length ? (
                        <Copy>Earlier matches remain visible.</Copy>
                      ) : null}
                    </View>
                  ) : null}
                  {state.page && state.page.coverage.literal !== "ok" ? (
                    <View style={local.incomplete}>
                      <View style={styles.fill}>
                        <Copy>
                          Some saves could not be searched in full, so matches may
                          be missing.
                        </Copy>
                      </View>
                      <Control title="Try again" onPress={refresh} />
                    </View>
                  ) : null}
                  {state.phase === "idle" ? <SearchSuggestions /> : null}
                  {activeAsk && !answerVisible ? (
                    <Control
                      title="Stop answer"
                      onPress={() => controller.stop()}
                    />
                  ) : null}
                  {state.phase === "ready" && !state.hits.length ? (
                    <View style={local.empty}>
                      <View
                        style={[
                          local.symbol,
                          { backgroundColor: colors.accentSoft },
                        ]}
                      >
                        <SearchX color={colors.accent} size={space.s5} />
                      </View>
                      <Copy heading>
                        {state.offline
                          ? "No cached matches on this phone"
                          : state.page?.coverage.status === "limited"
                            ? "No matches in the available search coverage"
                            : "No matches in this scope"}
                      </Copy>
                      <Copy>
                        {state.offline
                          ? "This does not mean your Library has no matches. Retry when connected."
                          : filterCount
                            ? "Try different words or remove your filters."
                            : "Try a different title, phrase, note or URL."}
                      </Copy>
                      <Control
                        primary
                        title={
                          filterCount ? "Reset filters" : "Try another search"
                        }
                        onPress={() => {
                          if (filterCount) controller.apply(globalSearchScope());
                          else {
                            controller.clear();
                            input.current?.focus();
                          }
                        }}
                      />
                    </View>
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
                    <Text
                      style={[
                        textStyle("meta"),
                        { color: colors.fgTertiary, textAlign: "center" },
                      ]}
                    >
                      {state.hits.length}{" "}
                      {state.hits.length === 1 ? "match" : "matches"}
                      {hasMore || state.page?.coverage.status === "limited"
                        ? " loaded"
                        : ""}
                      {coverageNote ? `\n${coverageNote}` : ""}
                    </Text>
                  ) : null}
                  {state.pageLoading ? (
                    <SearchLoading more reducedMotion={reducedMotion} />
                  ) : hasMore ? (
                    <Control
                      title="Load more matches"
                      disabled={
                        state.error === "RESULTS_CHANGED" ||
                        state.error === "CURSOR_EXPIRED"
                      }
                      onPress={() => void controller.more()}
                    />
                  ) : null}
                  {state.error &&
                  state.hits.length &&
                  !["RESULTS_CHANGED", "CURSOR_EXPIRED"].includes(state.error) ? (
                    <Control
                      title="Retry this page"
                      onPress={() => void controller.more()}
                    />
                  ) : null}
                </View>
              }
            />
            <SearchAskDock
              canAsk={canAsk}
              onShowAnswer={() => setShowAnswer(true)}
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
        closePreview={closePreview}
        open={open}
      />
    </SafeAreaView>
  );
}
const local = StyleSheet.create({
  empty: { alignItems: "center", paddingVertical: space.s7, gap: space.s3 },
  incomplete: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.s3,
    paddingVertical: space.s3,
  },
  symbol: { padding: space.s3, borderRadius: radius.md },
});
