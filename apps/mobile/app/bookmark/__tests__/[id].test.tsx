import React from "react";
import { act, render, fireEvent, waitFor } from "@testing-library/react-native";
import { AccessibilityInfo, Alert } from "react-native";
import BookmarkDetailScreen from "../[id]";
import { MobileAPI } from "@/lib/mobile-api";
import { BookmarksAPI } from "@/lib/api";
import { useAuth } from "@/contexts/AuthContext";
import {
  cacheBookmarksInBackground,
  getCachedBookmark,
  removeCachedBookmark,
} from "@/lib/bookmark-cache";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("@/components/web-bookmark/Frame", () => ({
  DetailFrame: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
jest.mock("expo-router", () => ({
  useLocalSearchParams: () => ({ id: "123" }),
  useRouter: () => ({ back: jest.fn() }),
  useFocusEffect: (effect: () => void) =>
    require("react").useEffect(effect, [effect]),
}));

jest.mock("@/lib/mobile-api", () => ({
  MobileAPI: {
    bookmark: jest.fn(),
    progress: jest.fn(async () => null),
    saveProgress: jest.fn(async () => ({})),
    picks: jest.fn(async () => ({ items: [] })),
    comments: jest.fn(async () => ({ comments: [] })),
    content: jest.fn(async () => ({
      blocks: [],
      wordCount: 0,
      source: "extracted",
    })),
  },
}));

jest.mock("@/lib/api", () => ({
  BookmarksAPI: {
    findById: jest.fn(),
    like: jest.fn(),
    unlike: jest.fn(),
    share: jest.fn(),
  },
}));

jest.mock("@/contexts/AuthContext", () => ({
  useAuth: jest.fn(),
}));

jest.mock("@/lib/bookmark-cache", () => ({
  cacheBookmarksInBackground: jest.fn(),
  getCachedBookmark: jest.fn(),
  removeCachedBookmark: jest.fn(),
}));

jest.mock("react-native-markdown-display", () => {
  const React = require("react");
  const { Text } = require("react-native");
  return function MockMarkdown({ children }: { children: React.ReactNode }) {
    return <Text>{children}</Text>;
  };
});

describe("BookmarkDetailScreen Like Functionality", () => {
  const mockBookmark = {
    id: "123",
    title: "Test Bookmark",
    sourceUrl: "https://example.com",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    userId: "user-1",
    likeCount: 5,
    isLikedByCurrentUser: false,
    isPrivateLink: false,
    isPublic: false,
    processingStatus: "completed",
    metadata: {
      openGraph: {
        siteName: "Example",
        description: "Test description",
      },
    },
  };

  const mockLikedBookmark = {
    ...mockBookmark,
    likeCount: 6,
    isLikedByCurrentUser: true,
  };

  beforeEach(() => {
    jest.clearAllMocks();
    jest
      .spyOn(AccessibilityInfo, "isReduceMotionEnabled")
      .mockResolvedValue(false);
    jest.spyOn(console, "error").mockImplementation(() => {});
    jest.spyOn(Alert, "alert").mockImplementation(() => {});
    (useAuth as jest.Mock).mockReturnValue({
      user: { id: "user-1" },
    });
    (getCachedBookmark as jest.Mock).mockResolvedValue(null);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("renders the saved bookmark as the web's continuous brief and rich reader, rather than the Save form or old mode tabs", async () => {
    (MobileAPI.bookmark as jest.Mock).mockResolvedValue({
      ...mockBookmark,
      cosmicBriefSummary: "The short summary",
      cosmicSummary:
        "## Article reader sentinel\n\nFull saved article paragraph.",
    });
    const app = render(<BookmarkDetailScreen />);
    await app.findByText("Test Bookmark");
    expect(app.getByText(/Article reader sentinel/)).toBeTruthy();
    expect(app.queryAllByRole("tab")).toEqual([]);
    expect(app.getByRole("button", { name: "Mark as read" })).toBeTruthy();
    expect(app.queryByText("Move to topic")).toBeNull();
    expect(app.queryByRole("button", { name: "Mark done" })).toBeNull();
  });

  it("renders like button with correct count", async () => {
    (MobileAPI.bookmark as jest.Mock).mockResolvedValue(mockBookmark);

    const { getByText, getByTestId } = render(<BookmarkDetailScreen />);

    await waitFor(() => {
      expect(getByTestId("like-button")).toBeTruthy();
      expect(getByText("5")).toBeTruthy();
    });
  });

  it("caches online bookmark details in the background", async () => {
    (MobileAPI.bookmark as jest.Mock).mockResolvedValue(mockBookmark);

    const { getByText } = render(<BookmarkDetailScreen />);

    await waitFor(() => expect(getByText("Test Bookmark")).toBeTruthy());

    expect(cacheBookmarksInBackground).toHaveBeenCalledWith("user-1", [
      mockBookmark,
    ]);
  });

  it("renders cached bookmark details when the online fetch fails", async () => {
    const cachedBookmark = {
      ...mockBookmark,
      title: "Offline Bookmark",
    };
    (MobileAPI.bookmark as jest.Mock).mockRejectedValue(
      new Error("Network error"),
    );
    (getCachedBookmark as jest.Mock).mockResolvedValue(cachedBookmark);

    const { getByText, queryByText } = render(<BookmarkDetailScreen />);

    await waitFor(() => expect(getByText("Offline Bookmark")).toBeTruthy());

    expect(queryByText("Something went wrong")).toBeNull();
  });

  it("does not render cached bookmark details when the online fetch fails with an auth error", async () => {
    const authError = Object.assign(new Error("HTTP error! status: 401"), {
      status: 401,
    });
    (MobileAPI.bookmark as jest.Mock).mockRejectedValue(authError);
    (getCachedBookmark as jest.Mock).mockResolvedValue({
      ...mockBookmark,
      title: "Offline Bookmark",
    });

    const { getByText, queryByText } = render(<BookmarkDetailScreen />);

    await waitFor(() =>
      expect(getByText("HTTP error! status: 401")).toBeTruthy(),
    );

    expect(queryByText("Offline Bookmark")).toBeNull();
  });

  it("removes cached details when the bookmark no longer exists online", async () => {
    (MobileAPI.bookmark as jest.Mock).mockResolvedValue(null);

    const { getByText } = render(<BookmarkDetailScreen />);

    await waitFor(() => expect(getByText("Bookmark not found")).toBeTruthy());

    expect(removeCachedBookmark).toHaveBeenCalledWith("user-1", "123");
  });

  it("optimistically increments like count and calls like API", async () => {
    (MobileAPI.bookmark as jest.Mock).mockResolvedValue(mockBookmark);
    (BookmarksAPI.like as jest.Mock).mockResolvedValue({
      likeCount: 6,
      isLikedByCurrentUser: true,
    });

    const { getByText, findByTestId } = render(<BookmarkDetailScreen />);

    const likeButton = await findByTestId("like-button");
    expect(getByText("5")).toBeTruthy();

    await act(async () => {
      fireEvent.press(likeButton);
    });

    expect(getByText("6")).toBeTruthy();
    expect(BookmarksAPI.like).toHaveBeenCalledWith("123", "user-1");

    // Make sure unlike is not called
    expect(BookmarksAPI.unlike).not.toHaveBeenCalled();
  });

  it("optimistically decrements like count and calls unlike API when already liked", async () => {
    (MobileAPI.bookmark as jest.Mock).mockResolvedValue(mockLikedBookmark);
    (BookmarksAPI.unlike as jest.Mock).mockResolvedValue({
      likeCount: 5,
      isLikedByCurrentUser: false,
    });

    const { getByText, findByTestId } = render(<BookmarkDetailScreen />);

    const likeButton = await findByTestId("like-button");
    expect(getByText("6")).toBeTruthy();

    await act(async () => {
      fireEvent.press(likeButton);
    });

    expect(getByText("5")).toBeTruthy();
    expect(BookmarksAPI.unlike).toHaveBeenCalledWith("123", "user-1");
  });

  it("reverts like state and shows alert when API call fails", async () => {
    (MobileAPI.bookmark as jest.Mock).mockResolvedValue(mockBookmark);
    (BookmarksAPI.like as jest.Mock).mockRejectedValue(
      new Error("Network error"),
    );

    const { getByText, findByTestId } = render(<BookmarkDetailScreen />);

    const likeButton = await findByTestId("like-button");
    expect(getByText("5")).toBeTruthy();

    await act(async () => {
      fireEvent.press(likeButton);
    });

    await waitFor(() => {
      // Reverted to 5
      expect(getByText("5")).toBeTruthy();
      expect(Alert.alert).toHaveBeenCalledWith(
        "Error",
        "Failed to update like status. Please try again later.",
        [{ text: "OK" }],
      );
    });
  });
  it("requires an explicit publish action before creating a public link", async () => {
    (MobileAPI.bookmark as jest.Mock).mockResolvedValue(mockBookmark);
    (BookmarksAPI.share as jest.Mock).mockResolvedValue({
      isPublic: true,
      shareUrl: "https://example.com/shared",
    });
    const view = render(<BookmarkDetailScreen />);
    await waitFor(() => expect(view.getByLabelText("Share")).toBeTruthy());
    fireEvent.press(view.getByLabelText("Share"));
    expect(BookmarksAPI.share).not.toHaveBeenCalled();
    fireEvent.press(view.getByText("Make public & create link"));
    await waitFor(() =>
      expect(BookmarksAPI.share).toHaveBeenCalledWith("123", "user-1"),
    );
    expect(view.getByText("Copy public link")).toBeTruthy();
  });
});
