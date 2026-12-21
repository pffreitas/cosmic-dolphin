import { useRoute } from "@react-navigation/native";
import { Tabs, useNavigation } from "expo-router";
import React from "react";
import { FloatingNavigation } from "@/components/web-home/FloatingNavigation";

export default function TabLayout() {
  const route = useRoute();
  const opened = useNavigation().getState()?.routes[0]?.key !== route.key;
  return (
    <Tabs
      // Tabs pushed over a save lead back to it, not to a second Home.
      backBehavior={opened ? "none" : "firstRoute"}
      tabBar={props => props.state.routes[props.state.index].name === "index" ? null : <FloatingNavigation homeActive={false} />}
      screenOptions={{ headerShown: false }}
    >
      <Tabs.Screen name="index" options={{ title: "Home" }} />
      <Tabs.Screen name="capture" options={{ href: null }} />
      <Tabs.Screen name="library" options={{ title: "Library" }} />
      <Tabs.Screen name="profile" options={{ href: null }} />
      <Tabs.Screen name="explore" options={{ href: null }} />
    </Tabs>
  );
}
