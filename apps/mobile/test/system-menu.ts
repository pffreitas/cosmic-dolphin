import { act } from "@testing-library/react-native";
import { ActionSheetIOS } from "react-native";

type Shown = Parameters<typeof ActionSheetIOS.showActionSheetWithOptions>;

/** iOS draws the action menu itself, so a test cannot find it on the screen. This stands in for it. Call it before each test. */
export function systemMenu() {
  let shown: Shown | undefined;
  jest.spyOn(ActionSheetIOS, "showActionSheetWithOptions").mockImplementation((...menu) => { shown = menu; });
  jest.spyOn(ActionSheetIOS, "dismissActionSheet").mockImplementation(() => { shown = undefined; });
  return {
    /** What it offers, without Cancel. Empty while no menu is open. */
    get options() { return shown?.[0].options.slice(0, -1) ?? []; },
    get message() { return shown?.[0].message; },
    choose(label: string) {
      const index = shown?.[0].options.indexOf(label) ?? -1;
      if (!shown || index < 0) throw new Error(`The menu does not offer "${label}". It offers: ${this.options.join(", ") || "nothing, it is closed"}`);
      const [, chosen] = shown;
      shown = undefined;
      act(() => { chosen(index); });
    },
  };
}
