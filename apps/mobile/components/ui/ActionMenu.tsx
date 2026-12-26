import React, { useEffect, useRef } from "react";
import { ActionSheetIOS, findNodeHandle, Platform, View } from "react-native";
import type { LucideIcon } from "lucide-react-native";
import { Copy } from "./Copy";
import { ListRow } from "./ListRow";
import { Sheet } from "./Sheet";
import { returnFocus, useTheme } from "./theme";

export type MenuOption = {
  label: string; onPress: () => void;
  /** iOS offers no icons and no tick, so say the current choice in `message` too. */
  icon?: LucideIcon; selected?: boolean; danger?: boolean; disabled?: boolean;
};

/** A short list of commands for one thing. The system's action sheet on iOS, our sheet on Android. */
export function ActionMenu({ title, message, options, visible, onClose, anchor }: {
  title: string; message?: string; options: MenuOption[]; visible: boolean; onClose: () => void;
  /** The button that opened it. The iOS menu grows from it, and screen readers return to it. */
  anchor?: React.RefObject<View | null>;
}) {
  const { scheme } = useTheme();
  const latest = useRef({ title, message, options, onClose, anchor, scheme });
  latest.current = { title, message, options, onClose, anchor, scheme };
  useEffect(() => {
    if (Platform.OS !== "ios" || !visible) return;
    const { options, title, message, anchor, scheme } = latest.current;
    let open = true;
    ActionSheetIOS.showActionSheetWithOptions({
      title, message, userInterfaceStyle: scheme, options: [...options.map(option => option.label), "Cancel"], cancelButtonIndex: options.length,
      destructiveButtonIndex: options.flatMap((option, index) => option.danger ? [index] : []),
      disabledButtonIndices: options.flatMap((option, index) => option.disabled ? [index] : []),
      anchor: (anchor?.current && findNodeHandle(anchor.current)) ?? undefined,
    }, index => {
      if (!open) return;
      open = false;
      latest.current.onClose();
      returnFocus(anchor);
      options[index]?.onPress();
    });
    return () => { if (open) { open = false; ActionSheetIOS.dismissActionSheet(); } };
  }, [visible]);
  if (Platform.OS === "ios") return null;
  return <Sheet title={title} visible={visible} onClose={onClose} anchor={anchor}>
    <View>
      {message ? <Copy role="meta" tone="tertiary">{message}</Copy> : null}
      {options.map(({ label, onPress, ...option }, index) => <ListRow key={label} title={label} {...option} last={index === options.length - 1} onPress={() => { onClose(); onPress(); }} />)}
    </View>
  </Sheet>;
}
