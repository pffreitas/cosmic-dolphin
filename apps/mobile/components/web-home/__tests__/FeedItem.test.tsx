import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { MobileAPI } from "@/lib/mobile-api";
import { NativeFeedItem } from "../FeedItem";

jest.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "reader" } }) }));
jest.mock("@/lib/mobile-api", () => ({ MobileAPI: { saveRecommendation: jest.fn() } }));
jest.mock("expo-router", () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock("@/components/SwipeableCard", () => ({ SwipeableCard: ({ children }: { children: React.ReactNode }) => children }));

it("reports a save that finishes after its row scrolled out of the list", async () => {
  let finish!: () => void;
  jest.mocked(MobileAPI.saveRecommendation).mockReturnValue(new Promise<void>(resolve => { finish = resolve; }) as never);
  const onSaved = jest.fn();
  const item = { type: "followed_save", bookmark: { id: "one", userId: "stranger", title: "Article one", sourceUrl: "https://one.example", processingStatus: "completed", createdAt: new Date(), updatedAt: new Date(), shareSlug: "slug" } };
  render(<NativeFeedItem item={item as never} heart={{ known: false, count: 0 }} onLike={jest.fn()} onError={jest.fn()} onSaved={onSaved} />);
  fireEvent.press(screen.getByRole("button", { name: "Save" }));
  screen.unmount();
  await act(async () => { finish(); });
  expect(onSaved).toHaveBeenCalledTimes(1);
});
