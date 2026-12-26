import { useRouter } from "expo-router";
import { Compass } from "lucide-react-native";
import { AppShell } from "@/components/AppShell";
import { EmptyState } from "@/components/ui/EmptyState";

export default function NotFoundScreen() {
  const router = useRouter();
  return <AppShell contained>
    <EmptyState icon={Compass} title="This page isn't here" description="The link may be old, or it may have been typed wrong." action="Go to Home" onAction={() => router.replace("/(tabs)")} />
  </AppShell>;
}
