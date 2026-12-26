import React, { useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { BrandSignature } from "@/components/BrandMark";
import { GoogleMark } from "@/components/GoogleMark";
import { Button } from "@/components/ui/Button";
import { Copy } from "@/components/ui/Copy";
import { Notice } from "@/components/ui/Notice";
import { PageHeader } from "@/components/ui/PageHeader";
import { GUTTER, useTheme } from "@/components/ui/theme";
import { space } from "@/constants/theme";
import { useAuth } from "@/contexts/AuthContext";
import { authFailure, type AuthFailure, type AuthTask } from "@/lib/auth-errors";

/** Runs one request at a time, and keeps what went wrong until the reader acts again. */
export function useAuthTask() {
  const running = useRef(false);
  const [busy, setBusy] = useState<AuthTask>();
  const [failure, setFailure] = useState<AuthFailure>();
  const run = async (task: AuthTask, work: () => Promise<void>) => {
    if (running.current) return false;
    running.current = true;
    setBusy(task);
    setFailure(undefined);
    try {
      await work();
      return true;
    } catch (error) {
      setFailure(authFailure(error, task));
      return false;
    } finally {
      running.current = false;
      setBusy(undefined);
    }
  };
  return { busy, failure, setFailure, run };
}

/** What came of a request, when it is not about one field. It goes above the buttons, where the keyboard never covers it. */
export function AuthNotice({ failure, sent }: { failure?: AuthFailure; sent?: string }) {
  if (failure) return failure.field ? null : <Notice tone="error">{failure.message}</Notice>;
  return sent ? <Notice tone="success">{sent}</Notice> : null;
}

/** The frame both account screens share: brand, title, form, Google, and the way to the other screen. */
export function AuthScreen({ title, description, task, other, children }: {
  title: string; description: string; task: ReturnType<typeof useAuthTask>;
  other: { ask: string; action: string; onPress: () => void };
  children: React.ReactNode;
}) {
  const { colors } = useTheme();
  const { signInWithGoogle } = useAuth();
  const { busy, run } = task;
  const line = <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />;
  return <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, justifyContent: "center", padding: GUTTER, paddingVertical: space.s5 }}>
        <View style={{ width: "100%", maxWidth: 400, alignSelf: "center", gap: space.s5 }}>
          <BrandSignature />
          <PageHeader title={title} description={description} />
          <View style={{ gap: space.s4 }}>{children}</View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: space.s3 }}>{line}<Copy role="meta" tone="tertiary">or</Copy>{line}</View>
          <Button icon={GoogleMark} loading={busy === "google"} disabled={!!busy} onPress={() => void run("google", signInWithGoogle)}>Continue with Google</Button>
          <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "center" }}>
            <Copy tone="secondary">{other.ask}</Copy>
            <Button variant="ghost" size="small" onPress={other.onPress}>{other.action}</Button>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  </SafeAreaView>;
}
