import { Suspense } from "react";
import { LibraryShell } from "@/features/library/library-shell";
import { NavigationGuardProvider } from "next-navigation-guard";

export default function LibraryLayout({ children }: LayoutProps<"/library">) {
  return (
    <Suspense fallback={<p role="status">Opening library...</p>}>
      <NavigationGuardProvider>
        <LibraryShell>{children}</LibraryShell>
      </NavigationGuardProvider>
    </Suspense>
  );
}
