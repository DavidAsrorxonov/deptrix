import { Suspense } from "react";
import { LibraryShell } from "@/features/library/library-shell";
import { NavigationGuardProvider } from "next-navigation-guard";
import type { ReactNode } from "react";

export default function WorkspaceLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<p role="status">Opening library...</p>}>
      <NavigationGuardProvider>
        <LibraryShell>{children}</LibraryShell>
      </NavigationGuardProvider>
    </Suspense>
  );
}
