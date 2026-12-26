import React from "react";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import SignIn from "../(auth)/sign-in";
import SignUp from "../(auth)/sign-up";
import { authFailure } from "@/lib/auth-errors";

const mockAuth = { signInWithEmail: jest.fn(), signUpWithEmail: jest.fn(), sendMagicLink: jest.fn(), signInWithGoogle: jest.fn() };
const mockRouter = { push: jest.fn(), replace: jest.fn() };
jest.mock("@/contexts/AuthContext", () => ({ useAuth: () => mockAuth }));
jest.mock("expo-router", () => ({ useRouter: () => mockRouter }));
jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
beforeEach(() => { [...Object.values(mockAuth), ...Object.values(mockRouter)].forEach(mock => mock.mockReset()); });

const press = (view: ReturnType<typeof render>, name: string) => fireEvent.press(view.getByRole("button", { name }));

describe("sign in", () => {
  it("offers only ways in that work, and tells password managers what each field is", () => {
    const view = render(<SignIn />);
    expect(view.getByRole("button", { name: "Continue with Google" })).toBeTruthy();
    expect(view.queryByRole("button", { name: /Apple|Facebook/ })).toBeNull();
    expect(view.getByLabelText("Email").props).toMatchObject({ textContentType: "username", autoComplete: "email" });
    expect(view.getByLabelText("Password").props).toMatchObject({ textContentType: "password", autoComplete: "current-password", secureTextEntry: true });
  });
  it("says which field is empty, beside it, and sends nothing", () => {
    const view = render(<SignIn />);
    press(view, "Sign in");
    expect(view.getByText("Enter your email")).toBeTruthy();
    fireEvent.changeText(view.getByLabelText("Email"), "reader@example.com");
    expect(view.queryByText("Enter your email")).toBeNull();
    press(view, "Sign in");
    expect(view.getByText("Enter your password")).toBeTruthy();
    expect(mockAuth.signInWithEmail).not.toHaveBeenCalled();
  });
  it("signs in once from the keyboard, without the spaces a keyboard adds, and holds every button meanwhile", async () => {
    let finish = () => {};
    mockAuth.signInWithEmail.mockReturnValue(new Promise<void>(resolve => { finish = resolve; }));
    const view = render(<SignIn />);
    fireEvent.changeText(view.getByLabelText("Email"), " reader@example.com ");
    fireEvent.changeText(view.getByLabelText("Password"), " pass word ");
    fireEvent(view.getByLabelText("Password"), "submitEditing");
    fireEvent(view.getByLabelText("Password"), "submitEditing");
    expect(mockAuth.signInWithEmail.mock.calls).toEqual([["reader@example.com", " pass word "]]);
    expect(view.getByRole("button", { name: "Sign in" }).props.accessibilityState.busy).toBe(true);
    expect(view.getByRole("button", { name: "Continue with Google" }).props.accessibilityState.disabled).toBe(true);
    await act(async () => finish());
    expect(view.getByRole("button", { name: "Sign in" }).props.accessibilityState.busy).toBe(false);
  });
  it("puts a wrong password under the password, and a lost connection beside the form", async () => {
    mockAuth.signInWithEmail.mockRejectedValueOnce({ code: "invalid_credentials" }).mockRejectedValueOnce({ name: "AuthRetryableFetchError" });
    const view = render(<SignIn />);
    fireEvent.changeText(view.getByLabelText("Email"), "reader@example.com");
    fireEvent.changeText(view.getByLabelText("Password"), "wrong");
    press(view, "Sign in");
    expect(await view.findByText("That email and password do not match")).toBeTruthy();
    expect(view.getByLabelText("Password").props.accessibilityHint).toBe("That email and password do not match");
    press(view, "Sign in");
    expect(await view.findByText("We couldn't reach Cosmic Dolphin. Check your connection, then try again.")).toBeTruthy();
    expect(view.queryByText("That email and password do not match")).toBeNull();
  });
  it("asks for an email before it sends a link, then says where the link went", async () => {
    const view = render(<SignIn />);
    press(view, "Email me a sign-in link");
    expect(view.getByText("Enter your email, then ask for the link")).toBeTruthy();
    fireEvent.changeText(view.getByLabelText("Email"), "reader@example.com");
    press(view, "Email me a sign-in link");
    expect(await view.findByText("We sent a sign-in link to reader@example.com. Open it on this phone.")).toBeTruthy();
    expect(mockAuth.sendMagicLink).toHaveBeenCalledWith("reader@example.com");
  });
  it("says so when Google fails, and says nothing when the reader closes Google", async () => {
    mockAuth.signInWithGoogle.mockRejectedValueOnce(new Error("no session"));
    const view = render(<SignIn />);
    press(view, "Continue with Google");
    expect(await view.findByText("We couldn't sign you in with Google. Try again.")).toBeTruthy();
    press(view, "Continue with Google");
    await waitFor(() => expect(view.getByRole("button", { name: "Continue with Google" }).props.accessibilityState.busy).toBe(false));
    expect(view.queryByText(/We couldn't/)).toBeNull();
  });
});

describe("sign up", () => {
  it("asks for one password, long enough, and keeps the form when it says to check email", async () => {
    const view = render(<SignUp />);
    expect(view.getByLabelText("Password").props).toMatchObject({ textContentType: "newPassword", autoComplete: "new-password" });
    fireEvent.changeText(view.getByLabelText("Email"), "new@example.com");
    fireEvent.changeText(view.getByLabelText("Password"), "short");
    press(view, "Create account");
    expect(view.getByText("Use at least 6 characters")).toBeTruthy();
    expect(mockAuth.signUpWithEmail).not.toHaveBeenCalled();
    fireEvent.changeText(view.getByLabelText("Password"), "long enough");
    press(view, "Create account");
    expect(await view.findByText("Check new@example.com for a link to confirm your account. No email? You may already have an account, so try signing in.")).toBeTruthy();
    expect(view.getByLabelText("Email").props.value).toBe("new@example.com");
  });
  it("points someone who already has an account to signing in", async () => {
    mockAuth.signUpWithEmail.mockRejectedValue({ code: "user_already_exists" });
    const view = render(<SignUp />);
    fireEvent.changeText(view.getByLabelText("Email"), "old@example.com");
    fireEvent.changeText(view.getByLabelText("Password"), "long enough");
    press(view, "Create account");
    expect(await view.findByText("This email already has an account. Sign in instead")).toBeTruthy();
    press(view, "Sign in");
    expect(mockRouter.replace).toHaveBeenCalledWith("/(auth)/sign-in");
  });
});

it("titles sign-up as the web does", () => {
  const view = render(<SignUp />);
  expect(view.getByRole("header", { name: "Create your account" })).toBeTruthy();
});

it("never shows the service's own words for an error it does not know", () => {
  expect(authFailure(new Error("AuthApiError: unexpected_failure at gotrue"), "sign-up")).toEqual({ message: "We couldn't create your account. Try again." });
  expect(authFailure(null, "link")).toEqual({ message: "We couldn't send the link. Try again." });
});
