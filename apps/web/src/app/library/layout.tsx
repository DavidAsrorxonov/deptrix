import { Suspense } from "react";
import { LibraryShell } from "@/features/library/library-shell";

export default function LibraryLayout({ children }: LayoutProps<"/library">) {
  return (
    <Suspense fallback={<p role="status">Opening library...</p>}>
      <LibraryShell>{children}</LibraryShell>
    </Suspense>
  );
}
