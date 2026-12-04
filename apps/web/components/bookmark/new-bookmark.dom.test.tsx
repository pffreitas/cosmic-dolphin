import * as React from "react";
import { createRoot, type Root } from "react-dom/client";
import { act } from "react-dom/test-utils";
import { fireEvent, screen, waitFor } from "@testing-library/dom";
import { Provider } from "react-redux";
import { afterEach, expect, it, vi } from "vitest";
import { FeedItemFromJSON } from "@cosmic-dolphin/api-client";
import cases from "../../../mobile/dev/home-row-cases.json";
import { makeStore } from "@/lib/store";
import { accountObserved } from "@/lib/store/slices/homeSlice";
import { BookmarksClientAPI } from "@/lib/api/bookmarks-client";
import NewBookmarkButton from "./new-bookmark";

const announce = vi.hoisted(() => vi.fn());
vi.mock("./capture-toast", () => ({ useCaptureToast: () => announce }));
vi.mock("@/lib/api/bookmarks-client", () => ({ BookmarksClientAPI: { preview: vi.fn(), create: vi.fn() } }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | undefined;
afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; vi.clearAllMocks(); });
function setup() {
  const store = makeStore(); store.dispatch(accountObserved("account-a"));
  root = createRoot(document.body.appendChild(document.createElement("div")));
  act(() => root!.render(<Provider store={store}><NewBookmarkButton showTrigger={false} /></Provider>));
  return store;
}
function open(url: string, privateLink = true) {
  act(() => { window.dispatchEvent(new CustomEvent("cd:open-save-dialog", { detail: { url, privateLink } })); });
}

it("clears an active private form on A to B and fences its late preview", async () => {
  let complete!: (value: unknown) => void;
  vi.mocked(BookmarksClientAPI.preview).mockImplementation(() => new Promise(resolve => { complete = resolve as typeof complete; }));
  const store = setup(); open("https://example.invalid/account-a-private");
  act(() => fireEvent.input(screen.getByLabelText("Brief description"), { target: { value: "A private note" } }));
  act(() => store.dispatch(accountObserved("account-b")));
  expect(screen.queryByRole("dialog")).toBeNull();
  await act(async () => complete({ metadata: { title: "A private preview" } }));
  open("https://example.invalid/account-b-private");
  expect((screen.getByLabelText("Brief description") as HTMLTextAreaElement).value).toBe("");
  expect(document.body.textContent).not.toContain("A private note");
  expect(document.body.textContent).not.toContain("A private preview");
});

it("does not publish A's save confirmation after switching to B", async () => {
  vi.mocked(BookmarksClientAPI.preview).mockResolvedValue({ scrapable: false, metadata: { url: "https://example.invalid/account-a-save", title: "Fictional title" } });
  let complete!: (value: unknown) => void;
  vi.mocked(BookmarksClientAPI.create).mockImplementation(() => new Promise(resolve => { complete = resolve as typeof complete; }));
  const store = setup(); open("https://example.invalid/account-a-save", false);
  act(() => fireEvent.click(screen.getByRole("button", { name: /^Save$/ })));
  await waitFor(() => expect(BookmarksClientAPI.create).toHaveBeenCalled());
  act(() => store.dispatch(accountObserved("account-b")));
  const bookmark = { ...FeedItemFromJSON(cases.rows[0].item).bookmark!, userId: "account-a" };
  await act(async () => complete({ bookmark, alreadySaved: false }));
  expect(announce).not.toHaveBeenCalled();
  expect(screen.queryByRole("dialog")).toBeNull();
});
