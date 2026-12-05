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
import { SafeAreaView } from "react-native-safe-area-context";
import {
  useFocusEffect,
  useLocalSearchParams,
  useNavigation,
  useRouter,
} from "expo-router";
import type { SearchHitV2, SearchScopeV2 } from "@cosmic-dolphin/api-client";
import { useNativeSearch } from "@/contexts/SearchContext";
import { useAuth } from "@/contexts/AuthContext";
import { normalizeSearchQuery } from "@/lib/search-history";
import { useTheme } from "@/hooks/useTheme";
import { textStyle } from "@/constants/fonts";
import { radius, space } from "@/constants/theme";
import { TopBar, TopBarAction } from "@/components/TopBar";
import { SearchSheets } from "@/components/search/SearchSheets";
import { SearchAnswer } from "@/components/search/SearchAnswer";
import {
  SearchControl as Control,
  SearchCopy as Copy,
  SearchRow,
  searchStyles as styles,
  searchErrorMessage,
} from "@/components/search/SearchUI";

export default function SearchScreen() {
  const { controller } = useNativeSearch();
  const params = useLocalSearchParams<{ q?: string }>();
  const entry = useRef({
    owner: controller.owner,
    generation: controller.generation,
    query: params.q,
  });
  return (
    <SearchRoute
      key={`${controller.owner}:${controller.generation}`}
      prefill={
        entry.current.owner === controller.owner &&
        entry.current.generation === controller.generation
          ? entry.current.query
          : undefined
      }
    />
  );
}
function SearchRoute({ prefill }: { prefill?: string }) {
  const { controller, state } = useNativeSearch();
  const { user, isLoading, requireSignIn } = useAuth();
  const { colors } = useTheme();
  const router = useRouter();
  const navigation = useNavigation();
  const input = useRef<TextInput>(null);
  const list = useRef<FlatList<SearchHitV2>>(null);
  const filtersButton = useRef<View>(null);
  const [filters, setFilters] = useState<SearchScopeV2>();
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
    return false;
  };
  const back = () => {
    if (!consumeBack()) {
      controller.stop();
      router.back();
    }
  };
  useEffect(() => {
    const subscription = BackHandler.addEventListener(
      "hardwareBackPress",
      () => {
        if (consumeBack()) return true;
        controller.stop();
        return false;
      },
    );
    const unsubscribe = navigation.addListener("beforeRemove", (event) => {
      if (keyboard.current || filters || state.preview) {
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
  const scopeCopy = (s: SearchScopeV2) =>
    [
      s.collectionId
        ? state.facets.collections
            .find((c) => c.id === s.collectionId)
            ?.path?.join(" / ") || "Selected collection"
        : "All your saves",
      s.tag,
      s.readStatus === "all" ? undefined : s.readStatus,
      s.dateRange === "any" ? undefined : `Past ${s.dateRange}`,
      s.archive === "all"
        ? "Including Archive"
        : s.archive === "active"
          ? "Active saves"
          : "Archive",
    ]
      .filter(Boolean)
      .join(" · ");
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
      edges={["top", "bottom", "left", "right"]}
      style={[styles.fill, { backgroundColor: colors.bg }]}
    >
      <KeyboardAvoidingView
        accessibilityElementsHidden={!!(filters || state.preview)}
        importantForAccessibility={
          filters || state.preview ? "no-hide-descendants" : "auto"
        }
        style={styles.fill}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <TopBar title="Search" onBack={back} bordered={false} />
        <View style={local.queryRow}>
          <View
            style={[
              local.queryBox,
              {
                borderColor: colors.borderStrong,
                backgroundColor: colors.bgPanel,
              },
            ]}
          >
            <TextInput
              ref={input}
              accessibilityLabel="Search all your saves"
              placeholder="Find a saved idea"
              placeholderTextColor={colors.fgTertiary}
              value={state.draft}
              onChangeText={(text) => controller.draft(text)}
              onSubmitEditing={() => {
                Keyboard.dismiss();
                controller.submit();
              }}
              returnKeyType="search"
              autoCorrect={false}
              autoCapitalize="none"
              style={[
                textStyle("body"),
                local.input,
                { color: colors.fg, outlineColor: colors.focus },
              ]}
            />
            {state.draft ? (
              <TopBarAction
                icon="close"
                label="Clear search"
                onPress={() => controller.clear()}
              />
            ) : null}
          </View>
          <Control
            title="Find"
            primary
            onPress={() => {
              Keyboard.dismiss();
              controller.submit();
            }}
          />
        </View>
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
            <View style={{ gap: space.s4 }}>
              <View style={{ gap: space.s2 }}>
                <Copy>{scopeCopy(state.scope)}</Copy>
                <View style={styles.wrap}>
                  <Control
                    buttonRef={filtersButton}
                    title="Filters"
                    onPress={() => {
                      Keyboard.dismiss();
                      setFilters({ ...state.scope });
                      void controller.loadFacets();
                    }}
                  />
                  <Control
                    title={
                      changedDraft ? "Submit search first" : "Ask your saves"
                    }
                    disabled={!canAsk}
                    onPress={() => {
                      Keyboard.dismiss();
                      void controller.ask();
                    }}
                  />
                </View>
              </View>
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
                    Only cached saves are searched. Results may be incomplete or
                    out of date.
                  </Copy>
                  <Copy>
                    Cached {new Date(state.offline.cachedAt).toLocaleString()}.
                    Notes and article text are searched online.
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
                    {["RESULTS_CHANGED", "CURSOR_EXPIRED"].includes(state.error)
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
              <SearchAnswer canAsk={canAsk} scope={scopeCopy(state.scope)} />
              {state.phase === "idle" ? (
                <>
                  <View style={{ gap: space.s3, paddingVertical: space.s5 }}>
                    <Copy heading>Find a saved idea</Copy>
                    <Copy>
                      Search a title, phrase, note or URL. Find comes first. Ask
                      when you want an answer from original articles.
                    </Copy>
                  </View>
                  {state.recents.length ? (
                    <>
                      <View style={styles.wrap}>
                        <Copy heading>Recent searches</Copy>
                        <Control
                          title="Clear recent searches"
                          onPress={() => void controller.removeHistory()}
                        />
                      </View>
                      {state.recents.map((r) => (
                        <View
                          key={JSON.stringify(r.intent)}
                          style={styles.wrap}
                        >
                          <Control
                            title={r.intent.query}
                            onPress={() => controller.replay(r.intent)}
                          />
                          <Control
                            title={`Remove ${r.intent.query}`}
                            onPress={() =>
                              void controller.removeHistory(r.intent)
                            }
                          />
                          <Copy>{scopeCopy(r.intent.scope)}</Copy>
                        </View>
                      ))}
                    </>
                  ) : null}
                </>
              ) : null}
              {state.phase === "ready" ? (
                <Copy>
                  {state.hits.length}{" "}
                  {state.hits.length === 1 ? "match" : "matches"} loaded for “
                  {state.intent?.query}”
                </Copy>
              ) : null}
              {state.phase === "ready" && !state.hits.length ? (
                <View style={{ paddingVertical: space.s5, gap: space.s3 }}>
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
                      : "Try different words or adjust your filters."}
                  </Copy>
                </View>
              ) : null}
            </View>
          }
          ListFooterComponent={
            <View style={{ gap: space.s3, paddingVertical: space.s5 }}>
              {state.page?.hasMore ||
              (state.offline &&
                state.hits.length < state.offline.hits.length) ? (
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
      </KeyboardAvoidingView>
      <SearchSheets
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
  queryRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.s2,
    paddingHorizontal: space.s5,
    paddingBottom: space.s3,
  },
  queryBox: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: radius.md,
    minHeight: 48,
  },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: 48,
    paddingHorizontal: space.s3,
    paddingVertical: space.s2,
  },
});
