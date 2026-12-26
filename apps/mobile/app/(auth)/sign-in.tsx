import React, { useRef, useState } from "react";
import type { TextInput } from "react-native";
import { useRouter } from "expo-router";
import { AuthNotice, AuthScreen, useAuthTask } from "@/components/AuthScreen";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { TextField } from "@/components/ui/TextField";
import { useAuth } from "@/contexts/AuthContext";

export default function SignIn() {
  const { signInWithEmail, sendMagicLink, linkFailure } = useAuth();
  const router = useRouter();
  const task = useAuthTask();
  const { busy, failure, setFailure, run } = task;
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [sentTo, setSentTo] = useState("");
  const passwordField = useRef<TextInput>(null);
  const address = email.trim();

  const signIn = () => {
    setSentTo("");
    if (!address) return setFailure({ field: "email", message: "Enter your email" });
    if (!password) return setFailure({ field: "password", message: "Enter your password" });
    void run("sign-in", () => signInWithEmail(address, password));
  };
  const sendLink = async () => {
    setSentTo("");
    if (!address) return setFailure({ field: "email", message: "Enter your email, then ask for the link" });
    if (await run("link", () => sendMagicLink(address))) setSentTo(address);
  };

  return <AuthScreen title="Welcome back" description="Your next good read is waiting." task={task}
    other={{ ask: "Not a member?", action: "Create an account", onPress: () => router.push("/(auth)/sign-up") }}>
    {linkFailure && <Notice tone="error">{linkFailure.message}</Notice>}
    <TextField label="Email" value={email} onChangeText={value => { setEmail(value); setFailure(undefined); }} error={failure?.field === "email" ? failure.message : undefined}
      keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" textContentType="username"
      returnKeyType="next" submitBehavior="submit" onSubmitEditing={() => passwordField.current?.focus()} />
    <TextField ref={passwordField} label="Password" secure value={password} onChangeText={value => { setPassword(value); setFailure(undefined); }} error={failure?.field === "password" ? failure.message : undefined}
      autoCapitalize="none" autoCorrect={false} autoComplete="current-password" textContentType="password" returnKeyType="go" onSubmitEditing={signIn} />
    <AuthNotice failure={failure} sent={sentTo && `We sent a sign-in link to ${sentTo}. Open it on this phone.`} />
    <Button variant="primary" loading={busy === "sign-in"} disabled={!!busy} onPress={signIn}>Sign in</Button>
    <Button loading={busy === "link"} disabled={!!busy} onPress={() => void sendLink()}>Email me a sign-in link</Button>
  </AuthScreen>;
}
