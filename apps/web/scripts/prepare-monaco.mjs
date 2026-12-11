import { cp } from "node:fs/promises";

await cp(
  new URL("../node_modules/monaco-editor/min/vs/", import.meta.url),
  new URL("../public/monaco/vs/", import.meta.url),
  {
    recursive: true,
  },
);
