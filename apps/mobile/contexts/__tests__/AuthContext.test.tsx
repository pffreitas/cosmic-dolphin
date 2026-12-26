import React from "react";
import { act, render, waitFor } from "@testing-library/react-native";

import { AuthProvider, useAuth } from "../AuthContext";
import { ShareKeyManager } from "@/lib/share-key";
import type { SharedShareKey } from "@/lib/share-key";
import { supabase } from "@/lib/supabase";
import { clearBookmarkCache } from "@/lib/bookmark-cache";
import { searchHistory, globalSearchScope } from "@/lib/search-history";

jest.mock("@/lib/bookmark-cache", () => ({
  clearBookmarkCache: jest.fn(),
}));

jest.mock("@/lib/supabase", () => ({
  supabase: {
    auth: {
      getSession: jest.fn(),
      onAuthStateChange: jest.fn(),
      signOut: jest.fn(),
      signInWithPassword: jest.fn(async () => ({ error: null })),
    },
  },
}));

jest.mock("expo-auth-session", () => ({
  makeRedirectUri: jest.fn(() => "cosmicdolphin://auth/callback"),
}));

jest.mock("expo-web-browser", () => ({
  maybeCompleteAuthSession: jest.fn(),
  openAuthSessionAsync: jest.fn(),
}));

jest.mock("expo-linking", () => ({
  addEventListener: jest.fn(() => ({ remove: jest.fn() })),
  getInitialURL: jest.fn(() => Promise.resolve(null)),
}));

const userId = "user-1";

function CaptureAuth({
  onValue,
}: {
  onValue: (value: ReturnType<typeof useAuth>) => void;
}) {
  const auth = useAuth();
  onValue(auth);
  return null;
}

describe("AuthProvider cache cleanup", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, "log").mockImplementation(() => {});
    jest.spyOn(console, "error").mockImplementation(() => {});

    (supabase.auth.getSession as jest.Mock).mockResolvedValue({
      data: {
        session: {
          user: {
            id: userId,
            email: "user@example.com",
          },
        },
      },
      error: null,
    });
    (supabase.auth.onAuthStateChange as jest.Mock).mockReturnValue({
      data: {
        subscription: {
          unsubscribe: jest.fn(),
        },
      },
    });
    (supabase.auth.signOut as jest.Mock).mockResolvedValue({ error: null });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("clears the signed-in user bookmark cache after sign out", async () => {
    let authValue: ReturnType<typeof useAuth> | undefined;

    let item: SharedShareKey | null = null;
    const shareKeys = new ShareKeyManager({
      apiBaseUrl: "https://fixture.invalid",
      api: {
        issue: async () => ({
          id: "fixture-key-id",
          key: `cdsk_${"a".repeat(43)}`,
        }),
        revoke: async () => {},
      },
      storage: {
        read: async () => item,
        write: async (value) => {
          item = value;
        },
        remove: async () => {
          item = null;
        },
        deviceId: async () => "fixture-installation",
      },
    });
    render(
      <AuthProvider shareKeys={shareKeys}>
        <CaptureAuth
          onValue={(value) => {
            authValue = value;
          }}
        />
      </AuthProvider>,
    );

    await waitFor(() => expect(authValue?.isLoading).toBe(false));
    await searchHistory.commit(
      userId,
      { query: "private recent", scope: globalSearchScope() },
      () => true,
    );

    await act(async () => {
      await authValue!.signOut();
    });

    expect(supabase.auth.signOut).toHaveBeenCalled();
    expect(clearBookmarkCache).toHaveBeenCalledWith(userId);
    expect(await searchHistory.load(userId)).toEqual([]);
  });

  it("retains continuing-session bootstrap history and erases it on an explicit same-owner sign-in", async () => {
    await searchHistory.commit(
      userId,
      { query: "prior session", scope: globalSearchScope() },
      () => true,
    );
    let authValue: ReturnType<typeof useAuth> | undefined;
    const shareKeys = new ShareKeyManager({
      apiBaseUrl: "https://fixture.invalid",
      api: {
        issue: async () => ({
          id: "fixture-key-id",
          key: `cdsk_${"a".repeat(43)}`,
        }),
        revoke: async () => {},
      },
      storage: {
        read: async () => null,
        write: async () => {},
        remove: async () => {},
        deviceId: async () => "fixture-installation",
      },
    });
    render(
      <AuthProvider shareKeys={shareKeys}>
        <CaptureAuth
          onValue={(value) => {
            authValue = value;
          }}
        />
      </AuthProvider>,
    );
    await waitFor(() => expect(authValue?.isLoading).toBe(false));
    expect(await searchHistory.load(userId)).toHaveLength(1);
    const generation = authValue!.ownerEpoch;
    act(() => authValue!.requireSignIn());
    expect(authValue!.isReauthenticating).toBe(true);
    await act(async () => {
      await authValue!.signInWithEmail(
        "fixture@example.invalid",
        "fixture-password",
      );
    });
    const callback = (supabase.auth.onAuthStateChange as jest.Mock).mock
      .calls[0][0];
    await act(async () => {
      await callback("SIGNED_IN", { user: { id: userId } });
    });
    expect(await searchHistory.load(userId)).toEqual([]);
    expect(authValue!.ownerEpoch).toBeGreaterThan(generation);
    expect(authValue!.isReauthenticating).toBe(false);
  });

  it("hands a failure to the screen that asked, treats a closed browser as no failure, and logs nothing about the reader", async () => {
    const { openAuthSessionAsync } = jest.requireMock("expo-web-browser");
    const auth = supabase.auth as unknown as Record<string, jest.Mock>;
    auth.signInWithOAuth = jest.fn(async () => ({ data: { url: "https://accounts.example" }, error: null }));
    auth.signInWithPassword.mockResolvedValueOnce({ error: { code: "invalid_credentials" } });
    let value!: ReturnType<typeof useAuth>;
    render(<AuthProvider><CaptureAuth onValue={next => { value = next; }} /></AuthProvider>);
    await waitFor(() => expect(value.isLoading).toBe(false));
    await expect(value.signInWithEmail("reader@example.com", "wrong")).rejects.toEqual({ code: "invalid_credentials" });
    openAuthSessionAsync.mockResolvedValueOnce({ type: "cancel" });
    await expect(value.signInWithGoogle()).resolves.toBeUndefined();
    openAuthSessionAsync.mockResolvedValueOnce({ type: "success", url: "cosmicdolphin://auth/callback?error=access_denied" });
    await expect(value.signInWithGoogle()).rejects.toThrow("Google returned no session");
    auth.setSession = jest.fn(async () => ({ data: { session: { user: { id: userId } } }, error: null }));
    openAuthSessionAsync.mockResolvedValueOnce({ type: "success", url: "cosmicdolphin://auth/callback#access_token=a&refresh_token=r" });
    await expect(value.signInWithGoogle()).resolves.toBeUndefined();
    expect(auth.setSession).toHaveBeenCalledWith({ access_token: "a", refresh_token: "r" });
    expect(console.log).not.toHaveBeenCalled();
  });
});
