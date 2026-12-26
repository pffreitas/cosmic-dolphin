import { LogOut } from "lucide-react-native";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "./ui/Button";
import { Copy } from "./ui/Copy";
import { Notice } from "./ui/Notice";

/** The same revocation state is visible in Profile and Settings. */
export function SignOutControl() {
  const { user, signOut, signOutBusy, signOutError } = useAuth();
  if (!user) return <Copy tone="secondary">You’re signed out.</Copy>;
  return signOutError
    ? <Notice tone="error" action="Try again" onAction={() => { void signOut(); }}>{signOutError}</Notice>
    : <Button icon={LogOut} loading={signOutBusy} onPress={() => { void signOut(); }}>{signOutBusy ? "Finishing sign out…" : "Sign out"}</Button>;
}
