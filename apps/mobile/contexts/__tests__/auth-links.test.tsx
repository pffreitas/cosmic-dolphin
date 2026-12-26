import React from "react";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import { AccessibilityInfo, Platform } from "react-native";

import SignIn from "@/app/(auth)/sign-in";
import { redirectSystemPath } from "@/app/+native-intent";
import { AuthProvider, useAuth } from "../AuthContext";

const mockAuth = {
  getSession: jest.fn(), onAuthStateChange: jest.fn(), setSession: jest.fn(),
  signInWithOtp: jest.fn(), signInWithOAuth: jest.fn(),
};
jest.mock("@/lib/supabase", () => ({ supabase: { get auth() { return mockAuth; } } }));
jest.mock("@/lib/share-key-client", () => ({ shareKeys: { activate: jest.fn(), ensure: jest.fn(async () => {}) } }));
jest.mock("expo-auth-session", () => ({ makeRedirectUri: () => "cosmicdolphin://auth/callback" }));
jest.mock("expo-web-browser", () => ({ maybeCompleteAuthSession: jest.fn(), openAuthSessionAsync: jest.fn() }));
let mockInitialUrl: string | null = null;
let mockListeners: ((event: { url: string }) => void)[] = [];
jest.mock("expo-linking", () => ({
  addEventListener: (_: string, listener: (event: { url: string }) => void) => {
    mockListeners.push(listener);
    return { remove: () => { mockListeners = mockListeners.filter(l => l !== listener); } };
  },
  getInitialURL: async () => mockInitialUrl,
}));
jest.mock("expo-router", () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);

const EXPIRED = "That link has expired or was already used. Sign in below, or ask for a new link.";
const REFUSED = "That link was not accepted. Sign in below, or ask for a new link.";
const BROKEN = "That link is incomplete. Open it again from the email, or ask for a new one.";
const OFFLINE = "We couldn't reach Cosmic Dolphin. Check your connection, then open the link again.";
const CALLBACK = "cosmicdolphin://auth/callback";
const expiredUrl = (n: string) => `${CALLBACK}#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired&n=${n}`;
const jwt = (exp: number) => `h.${Buffer.from(JSON.stringify({ exp })).toString("base64url")}.s`;
const now = () => Math.floor(Date.now() / 1000);
const tokens = (exp: number, n: string) => `${CALLBACK}#access_token=${jwt(exp)}&refresh_token=secret-${n}`;

let logged: unknown[][] = [];
beforeEach(() => {
  jest.clearAllMocks();
  mockInitialUrl = null; mockListeners = []; logged = [];
  for (const level of ["log", "warn", "error"] as const) jest.spyOn(console, level).mockImplementation((...args) => { logged.push(args); });
  jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(() => {});
  mockAuth.getSession.mockResolvedValue({ data: { session: null } });
  mockAuth.onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: jest.fn() } } });
  mockAuth.setSession.mockResolvedValue({ data: { session: null }, error: null });
  mockAuth.signInWithOtp.mockResolvedValue({ error: null });
});
afterEach(() => jest.restoreAllMocks());

let auth!: ReturnType<typeof useAuth>;
function Probe() { auth = useAuth(); return null; }
const start = async () => {
  const view = render(<AuthProvider><Probe /><SignIn /></AuthProvider>);
  await act(async () => {});
  return view;
};
const open = (url: string) => act(async () => { mockListeners.forEach(listener => listener({ url })); });
const signedIn = () => mockAuth.getSession.mockResolvedValue({ data: { session: { user: { id: "reader" } } } });

describe("a sign-in link that does not work", () => {
  it.each([
    ["expired, in the fragment", expiredUrl("fragment"), EXPIRED],
    ["expired, in the query", `${CALLBACK}?error=access_denied&error_code=otp_expired&error_description=x`, EXPIRED],
    ["refused", `${CALLBACK}#error=access_denied&error_description=Signups+not+allowed`, REFUSED],
    ["refused with only a description", `${CALLBACK}?error_description=Nope`, REFUSED],
    ["empty", CALLBACK, BROKEN],
    ["cut off", `${CALLBACK}#access_tok`, BROKEN],
    ["missing its second half", `${CALLBACK}#access_token=${jwt(now() + 60)}`, BROKEN],
  ])("says what happened when it is %s and the app is open", async (_, url, message) => {
    const view = await start();
    await open(url);
    expect(view.getByText(message)).toBeTruthy();
  });

  it("says so when the link opened the app, once, even if the event reports it too", async () => {
    Platform.OS = "ios";
    mockInitialUrl = expiredUrl("cold");
    const view = await start();
    await open(mockInitialUrl);
    expect(view.getAllByText(EXPIRED)).toHaveLength(1);
    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledTimes(1);
  });

  it("does not report the link that opened the app again if the app's screens are rebuilt", async () => {
    mockInitialUrl = expiredUrl("remount");
    (await start()).unmount();
    mockListeners = [];
    const view = await start();
    expect(view.queryByText(EXPIRED)).toBeNull();
  });

  it.each([
    [{ code: "refresh_token_already_used" }, EXPIRED],
    [{ name: "AuthSessionMissingError" }, BROKEN],
    [{ code: "bad_jwt" }, REFUSED],
    [{ name: "AuthRetryableFetchError" }, OFFLINE],
  ])("turns a session refusal %j into words, and lets the reader try the same link again", async (error, message) => {
    mockAuth.setSession.mockResolvedValue({ data: { session: null }, error });
    const view = await start();
    const url = tokens(now() + 60, "refused");
    await open(url);
    expect(view.getByText(message)).toBeTruthy();
    await open(url);
    expect(mockAuth.setSession).toHaveBeenCalledTimes(2);
  });

  it("clears the message once the reader asks for a new link, and says where it went", async () => {
    const view = await start();
    await open(expiredUrl("new-link"));
    fireEvent.changeText(view.getByLabelText("Email"), "reader@example.com");
    fireEvent.press(view.getByRole("button", { name: "Email me a sign-in link" }));
    expect(await view.findByText("We sent a sign-in link to reader@example.com. Open it on this phone.")).toBeTruthy();
    expect(view.queryByText(EXPIRED)).toBeNull();
  });

  it("leaves a signed-in reader alone", async () => {
    signedIn();
    const view = await start();
    await open(expiredUrl("signed-in"));
    await open(CALLBACK);
    expect(view.queryByText(EXPIRED)).toBeNull();
    expect(view.queryByText(BROKEN)).toBeNull();
  });

  it("does not hand an old session to a signed-in reader, which would sign them out", async () => {
    signedIn();
    await start();
    await open(tokens(now() - 60, "stale"));
    expect(mockAuth.setSession).not.toHaveBeenCalled();
  });

  it("does not let an old link undo the session from a good one opened at the same moment", async () => {
    await start();
    let finish = () => {};
    mockAuth.setSession.mockImplementation(() => new Promise(resolve => {
      finish = () => { signedIn(); resolve({ data: { session: {} }, error: null }); };
    }));
    const good = tokens(now() + 60, "good");
    await act(async () => {
      for (const url of [good, tokens(now() - 60, "old")]) mockListeners.forEach(listener => listener({ url }));
    });
    await act(async () => finish());
    expect(mockAuth.setSession).toHaveBeenCalledTimes(1);
    expect(mockAuth.setSession).toHaveBeenCalledWith(expect.objectContaining({ refresh_token: "secret-good" }));
  });

  it("tells a signed-in reader who was asked to sign in again", async () => {
    signedIn();
    const view = await start();
    act(() => auth.requireSignIn());
    await open(expiredUrl("reauth"));
    expect(view.getByText(EXPIRED)).toBeTruthy();
  });

  it("ignores other deep links and a confirmation that carries only a message", async () => {
    const view = await start();
    for (const url of ["cosmicdolphin://save?url=https%3A%2F%2Fexample.com%2F%3Ferror%3D1", "cosmicdolphin://dataUrl=key?error=1", "cosmicdolphin:///", `${CALLBACK}#message=Confirmation+link+accepted`]) await open(url);
    expect(view.queryByText(/That link/)).toBeNull();
    expect(mockAuth.setSession).not.toHaveBeenCalled();
  });

  it("leaves a Google return to Google, so Android does not report it twice", async () => {
    const { openAuthSessionAsync } = jest.requireMock("expo-web-browser");
    const url = `${CALLBACK}#error=access_denied`;
    mockAuth.signInWithOAuth.mockResolvedValue({ data: { url: "https://accounts.example" }, error: null });
    openAuthSessionAsync.mockImplementation(async () => {
      mockListeners.forEach(listener => listener({ url }));
      return { type: "success", url };
    });
    const view = await start();
    fireEvent.press(view.getByRole("button", { name: "Continue with Google" }));
    await waitFor(() => expect(view.getByText("We couldn't sign you in with Google. Try again.")).toBeTruthy());
    expect(view.queryByText(REFUSED)).toBeNull();
  });

  it("keeps tokens, links and the link's own words out of the logs and the screen", async () => {
    mockAuth.setSession.mockRejectedValue(new Error("boom secret-thrown"));
    const view = await start();
    await open(tokens(now() + 60, "thrown"));
    await open(`${CALLBACK}?errorCode=secret-code#error=secret-error&error_description=secret-words`);
    expect(view.getByText(REFUSED)).toBeTruthy();
    expect(JSON.stringify(logged.map(args => args.map(String)))).not.toMatch(/secret|cosmicdolphin:|access_token/);
  });
});

describe("the router and a sign-in link", () => {
  it("does not open a page for it, and leaves every other link as it was", () => {
    for (const url of [`${CALLBACK}#access_token=a`, `${CALLBACK}?error=x`, "exp://10.0.0.1:8081/--/auth/callback", "/auth/callback"]) {
      expect(redirectSystemPath({ path: url, initial: false })).toBe("");
      expect(redirectSystemPath({ path: url, initial: true })).toBe("/");
    }
    for (const url of ["cosmicdolphin://save?url=https%3A%2F%2Fexample.com%2Fauth%2Fcallback", "cosmicdolphin://dataUrl=key", "/bookmark/1"]) {
      expect(redirectSystemPath({ path: url, initial: false })).toBe(url);
    }
  });
});
