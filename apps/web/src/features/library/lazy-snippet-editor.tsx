"use client";

import dynamic from "next/dynamic";

export const SnippetEditor = dynamic(() => import("./snippet-editor"), {
  ssr: false,
  loading: () => <p role="status">Loading code editor...</p>,
});
