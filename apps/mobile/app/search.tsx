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
import { motion, radius, space } from "@/constants/theme";
import { TopBar } from "@/components/TopBar";
import { SearchHeader } from "@/components/search/SearchHeader";
import {
  activeFilterChips,
  SearchSuggestions,
  SearchFilterChips,
} from "@/components/search/SearchSuggestions";
import { SearchSheets } from "@/components/search/SearchSheets";
import {
  SearchAnswer,
  SearchMatchHeader,
} from "@/components/search/SearchAnswer";
import {
  SearchControl as Control,
  SearchCopy as Copy,
  SearchRow,
  searchStyles as styles,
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
      fromHome={params.from === "home"}
      prefill={
        entry.current.owner === controller.owner &&
        entry.current.generation === controller.generation
          ? entry.current.query
          : undefined
      }
    />
  );
}
function SearchRoute({
  prefill,
  fromHome,
}: {
  prefill?: string;
  fromHome: boolean;
}) {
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
  const animateHeader = fromHome && !reducedMotion;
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
    if (!fromHome || !headerReady || !user?.id || isLoading) return;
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
    fromHome,
    headerReady,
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
  const announcement = state.ask
    ? `Answer ${state.ask.phase}`
    : state.phase === "ready"
      ? `${state.hits.length} ${state.hits.length === 1 ? "match" : "matches"} loaded${state.offline ? " on this phone" : ""}`
      : `Search ${state.phase}`;
  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(announcement);
  }, [announcement]);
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
  const filterCount = activeFilterChips(state.scope, state.facets).length;
  const hasMore =
    state.page?.hasMore ||
    (state.offline && state.hits.length < state.offline.hits.length);
  const refresh = () => {
    controller.closePreview();
    controller.retry();
  };
  if (isLoading || !user || state.phase === "auth")
    return (
      <SafeAreaView style={[styles.fill, { backgroundColor: colors.bg }]}>
        <TopBar title="Search" onBack={back} />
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
      </SafeAreaView>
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
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <SearchHeader
          onReady={() => setHeaderReady(true)}
          inputRef={input}
          filtersRef={filtersButton}
          onBack={back}
          backLabel={fromHome ? "Back to Home" : "Go back"}
          onFilters={() => {
            Keyboard.dismiss();
            setFilters({ ...state.scope });
            void controller.loadFacets();
          }}
          filterCount={filterCount}
          progress={progress}
        />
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
                {filterCount ? <SearchFilterChips /> : null}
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
                  <Copy>Finding your saves…</Copy>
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
                {state.page?.coverage.status === "limited" ? (
                  <View style={styles.notice}>
                    <Copy heading>Search is limited</Copy>
                    <Copy>
                      Literal: {state.page.coverage.literal}. Related:{" "}
                      {state.page.coverage.semantic}.{" "}
                      {state.page.coverage.unembeddedSaves} saves lack current
                      semantic coverage.
                    </Copy>
                    <Control title="Retry Find" onPress={refresh} />
                  </View>
                ) : null}
                {state.phase === "idle" ? <SearchSuggestions /> : null}
                {state.phase === "ready" && state.hits.length > 0 ? (
                  <SearchMatchHeader
                    partial={
                      !!hasMore || state.page?.coverage.status === "limited"
                    }
                    changedDraft={changedDraft}
                    canAsk={canAsk}
                    onShowAnswer={() => setShowAnswer(true)}
                  />
                ) : null}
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
              <View style={{ gap: space.s3, paddingVertical: space.s5 }}>
                {hasMore ? (
                  <Control
                    title={
                      state.pageLoading ? "Loading more…" : "Load more matches"
                    }
                    disabled={
                      state.pageLoading ||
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
        </Animated.View>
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
  symbol: { padding: space.s3, borderRadius: radius.md },
});
