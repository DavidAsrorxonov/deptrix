"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";

export function CopyCodeButton({ code }: { code: string }) {
  const [status, setStatus] = useState("");

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setStatus("Code copied");
    } catch {
      setStatus("Copy was blocked. Select the code and copy it manually.");
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button type="button" size={"sm"} variant={"outline"} onClick={copy}>
        Copy code
      </Button>
      <span role="status" className="text-xs text-muted-foreground">
        {status}
      </span>
    </div>
  );
}
