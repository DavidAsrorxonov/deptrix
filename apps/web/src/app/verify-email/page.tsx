import { Suspense } from "react";
import { AuthScreen } from "@/features/auth/auth-screen";

export default function Page() {
  return (
    <Suspense fallback={<p role="status">Loading account…</p>}>
      <AuthScreen mode="verify-email" />
    </Suspense>
  );
}
