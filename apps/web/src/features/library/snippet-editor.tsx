"use client";

import Editor, { loader } from "@monaco-editor/react";
import { useTheme } from "next-themes";
import type { SnippetLanguage } from "@/gql/graphql";

loader.config({
  paths: { vs: new URL("/monaco/vs", window.location.origin).href },
});

type Props = {
  language: SnippetLanguage;
  value: string;
  readOnly: boolean;
  onChange: (value: string) => void;
};

export default function SnippetEditor({
  language,
  value,
  readOnly,
  onChange,
}: Props) {
  const { resolvedTheme } = useTheme();

  return (
    <div className="min-w-0 overflow-hidden rounded-md border border-border">
      <Editor
        height="22rem"
        language={language === "BASH" ? "shell" : language.toLowerCase()}
        theme={resolvedTheme === "dark" ? "vs-dark" : "vs"}
        value={value}
        onChange={(next) => onChange(next ?? "")}
        loading={<p role="status">Loading code editor…</p>}
        options={{
          ariaLabel: "Snippet source code",
          automaticLayout: true,
          minimap: { enabled: false },
          scrollBeyondLastLine: false,
          formatOnPaste: false,
          formatOnType: false,
          fontFamily: "var(--font-plex), monospace",
          readOnly,
        }}
      />
    </div>
  );
}
