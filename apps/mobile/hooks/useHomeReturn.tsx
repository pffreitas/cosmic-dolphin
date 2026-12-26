import React, { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef } from "react";
import { AccessibilityInfo, findNodeHandle, View, type FlatList, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent, type ViewProps } from "react-native";
import { useFocusEffect, useNavigation } from "expo-router";
import type { HomeBlock } from "@/components/web-home/placement";
import { survivor, type HomePlace } from "@/components/web-home/return-anchor";

interface Anchor { place: HomePlace; distance: number; opened: boolean }
type Measure = (key: string, y: number, height: number) => void;
const MeasureContext = createContext<Measure>(() => {});
/** Wraps the list, so its cells can report where they are. */
export const HomeMeasure = MeasureContext.Provider;

function HomeCell({ item, onLayout, ...props }: ViewProps & { item: HomeBlock }) {
  const measure = useContext(MeasureContext);
  return <View {...props} onLayout={(event: LayoutChangeEvent) => {
    onLayout?.(event);
    measure(item.key, event.nativeEvent.layout.y, event.nativeEvent.layout.height);
  }} />;
}

/**
 * Keeps the reader's place while Home is away and until they scroll again. The opened card, or the
 * first one on screen, stays at its distance from the top even when rows above it leave or change height.
 */
export function useHomeReturn(placed: HomeBlock[], visible: HomeBlock[]) {
  const list = useRef<FlatList<HomeBlock>>(null);
  const layouts = useRef(new Map<string, { y: number; height: number }>());
  const nodes = useRef(new Map<string, View>());
  const scrolled = useRef(0);
  const anchor = useRef<Anchor>();
  const focused = useRef(false);
  const shown = useRef(visible);
  const navigation = useNavigation();

  const settle = useCallback(() => {
    const held = anchor.current;
    const layout = held && layouts.current.get(held.place.block);
    if (!layout) return;
    const y = Math.max(0, layout.y - held.distance);
    if (Math.abs(y - scrolled.current) < 1) return;
    scrolled.current = y;
    list.current?.scrollToOffset({ offset: y, animated: false });
  }, []);
  const focusOpened = useCallback(() => {
    const held = anchor.current;
    if (!focused.current || !held?.opened) return;
    const node = findNodeHandle(nodes.current.get(held.place.card ?? held.place.block) ?? null);
    if (node) AccessibilityInfo.setAccessibilityFocus(node);
  }, []);
  const measure = useCallback<Measure>((key, y, height) => {
    layouts.current.set(key, { y, height });
    if (anchor.current?.place.block === key) settle();
  }, [settle]);

  useLayoutEffect(() => {
    const keys = new Set(visible.map(block => block.key));
    let gone = 0;
    // Native layout arrives after the first paint, so move what is below a removed block now.
    for (const { key } of shown.current) {
      const layout = layouts.current.get(key);
      if (!keys.has(key)) { gone += layout?.height ?? 0; layouts.current.delete(key); }
      else if (layout && gone) layouts.current.set(key, { ...layout, y: layout.y - gone });
    }
    shown.current = visible;
    const held = anchor.current;
    if (!held) return;
    const place = survivor(held.place, placed, visible);
    if (!place) { anchor.current = undefined; return; }
    const moved = place.block !== held.place.block || place.card !== held.place.card;
    anchor.current = { ...held, place };
    settle();
    if (moved) requestAnimationFrame(focusOpened);
  }, [placed, visible, settle, focusOpened]);

  useFocusEffect(useCallback(() => {
    focused.current = true;
    settle();
    const frame = requestAnimationFrame(focusOpened);
    return () => {
      cancelAnimationFrame(frame);
      focused.current = false;
      if (anchor.current || scrolled.current <= 0) return;
      const top = shown.current.find(({ key }) => { const layout = layouts.current.get(key); return layout && layout.y + layout.height > scrolled.current; });
      if (top) anchor.current = { place: { block: top.key }, distance: layouts.current.get(top.key)!.y - scrolled.current, opened: false };
    };
  }, [settle, focusOpened]));
  // A screen reader takes the first control again when the push animation ends.
  useEffect(() => (navigation.getParent() ?? navigation).addListener("transitionEnd" as never, focusOpened), [navigation, focusOpened]);

  const release = useCallback(() => { anchor.current = undefined; }, []);
  const refs = useRef(new Map<string, React.RefCallback<View>>());
  return {
    /** Call before a card opens. */
    leave: useCallback((place: HomePlace) => {
      anchor.current = { place, distance: (layouts.current.get(place.block)?.y ?? scrolled.current) - scrolled.current, opened: true };
    }, []),
    toTop: useCallback((animated: boolean) => { release(); list.current?.scrollToOffset({ offset: 0, animated }); }, [release]),
    cardRef: useCallback((key: string) => {
      let ref = refs.current.get(key);
      if (!ref) refs.current.set(key, ref = node => { if (node) nodes.current.set(key, node); else nodes.current.delete(key); });
      return ref;
    }, []),
    measure,
    listProps: {
      ref: list, CellRendererComponent: HomeCell, scrollEventThrottle: 16,
      onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => { scrolled.current = event.nativeEvent.contentOffset.y; },
      onScrollBeginDrag: release, onScrollToTop: release,
    },
  };
}
