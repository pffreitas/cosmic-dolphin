import React, { useRef, useState } from "react";
import type { TextInput } from "react-native";
import { useRouter } from "expo-router";
import { AuthNotice, AuthScreen, useAuthTask } from "@/components/AuthScreen";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/TextField";
import { useAuth } from "@/contexts/AuthContext";

const SHORTEST_PASSWORD = 6;

export default function SignUp() {
  const { signUpWithEmail } = useAuth();
  const router = useRouter();
  const task = useAuthTask();
  const { busy, failure, setFailure, run } = task;
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [sentTo, setSentTo] = useState("");
  const passwordField = useRef<TextInput>(null);
  const address = email.trim();

  const signUp = async () => {
    setSentTo("");
    if (!address) return setFailure({ field: "email", message: "Enter your email" });
    if (password.length < SHORTEST_PASSWORD) return setFailure({ field: "password", message: `Use at least ${SHORTEST_PASSWORD} characters` });
    if (await run("sign-up", () => signUpWithEmail(address, password))) setSentTo(address);
  };

  return <AuthScreen title="Create your account" description="Save what catches your eye. Come back to a brief and a clear place to start." task={task}
    other={{ ask: "Already have an account?", action: "Sign in", onPress: () => router.replace("/(auth)/sign-in") }}>
    <TextField label="Email" value={email} onChangeText={value => { setEmail(value); setFailure(undefined); }} error={failure?.field === "email" ? failure.message : undefined}
      keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" textContentType="username"
      returnKeyType="next" submitBehavior="submit" onSubmitEditing={() => passwordField.current?.focus()} />
    <TextField ref={passwordField} label="Password" secure hint={`At least ${SHORTEST_PASSWORD} characters`} value={password} onChangeText={value => { setPassword(value); setFailure(undefined); }} error={failure?.field === "password" ? failure.message : undefined}
      autoCapitalize="none" autoCorrect={false} autoComplete="new-password" textContentType="newPassword" returnKeyType="go" onSubmitEditing={() => void signUp()} />
    <AuthNotice failure={failure} sent={sentTo && `Check ${sentTo} for a link to confirm your account. No email? You may already have an account, so try signing in.`} />
    <Button variant="primary" loading={busy === "sign-up"} disabled={!!busy} onPress={() => void signUp()}>Create account</Button>
  </AuthScreen>;
}
