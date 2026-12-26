import React from "react";
import { useNavigationState } from "@react-navigation/native";
import { AppShell } from "@/components/AppShell";
import { FloatingNavigation } from "@/components/web-home/FloatingNavigation";
import { ThemePaletteScope } from "@/hooks/useTheme";

export function DetailFrame({ children }: { children: React.ReactNode }) {
  const fromSearch = useNavigationState(
    (state) => state.routes[state.index - 1]?.name === "search",
  );
  return (
    <ThemePaletteScope.Provider value="web">
      <AppShell backLabel={fromSearch ? "Back to search" : undefined}>
        {children}
        <FloatingNavigation homeActive={false} />
      </AppShell>
    </ThemePaletteScope.Provider>
  );
}
