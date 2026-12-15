"use client";

import Editor, { type BeforeMount, loader } from "@monaco-editor/react";
import { useTheme } from "next-themes";
import type { SnippetLanguage } from "@/gql/graphql";

loader.config({
  paths: { vs: new URL("/monaco/vs", window.location.origin).href },
});

const defineEditorThemes: BeforeMount = (monaco) => {
  monaco.editor.defineTheme("deptrix-light", {
    base: "vs",
    inherit: true,
    rules: [],
    colors: {
      "editor.background": "#ffffff",
      "editor.foreground": "#171717",
      "editorCursor.foreground": "#0f766e",
      "editorLineNumber.foreground": "#646464",
      "editor.selectionBackground": "#0f766e33",
    },
  });
  monaco.editor.defineTheme("deptrix-dark", {
    base: "vs-dark",
    inherit: true,
    rules: [],
    colors: {
      "editor.background": "#161616",
      "editor.foreground": "#fafafa",
      "editorCursor.foreground": "#5eead4",
      "editorLineNumber.foreground": "#b2b2b2",
      "editor.selectionBackground": "#5eead433",
    },
  });
};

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

  const keyboardHelp =
    "To leave the code editor with Tab, toggle Tab navigation with Control+Shift+M on Mac or Control+M on Windows and Linux.";

  return (
    <>
      <p className="text-xs text-muted-foreground">{keyboardHelp}</p>

      <div className="min-w-0 overflow-hidden rounded-md border border-border">
        <Editor
          height="22rem"
          language={language === "BASH" ? "shell" : language.toLowerCase()}
          beforeMount={defineEditorThemes}
          theme={resolvedTheme === "dark" ? "deptrix-dark" : "deptrix-light"}
          value={value}
          onChange={(next) => onChange(next ?? "")}
          loading={<p role="status">Loading code editor…</p>}
          options={{
            ariaLabel: `Snippet source code. ${keyboardHelp}`,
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
    </>
  );
}
