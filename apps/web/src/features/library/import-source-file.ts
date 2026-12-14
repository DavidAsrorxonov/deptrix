import type { SnippetLanguage } from "@/gql/graphql";

export const maxSourceBytes = 65_536;

const languagesByExtension = new Map<string, SnippetLanguage>([
  ["ts", "TYPESCRIPT"],
  ["tsx", "TYPESCRIPT"],
  ["mts", "TYPESCRIPT"],
  ["cts", "TYPESCRIPT"],
  ["js", "JAVASCRIPT"],
  ["jsx", "JAVASCRIPT"],
  ["mjs", "JAVASCRIPT"],
  ["cjs", "JAVASCRIPT"],
  ["py", "PYTHON"],
  ["sql", "SQL"],
  ["rs", "RUST"],
  ["go", "GO"],
  ["sh", "BASH"],
  ["bash", "BASH"],
  ["java", "JAVA"],
  ["c", "C"],
  ["h", "C"],
  ["cc", "CPP"],
  ["cpp", "CPP"],
  ["cxx", "CPP"],
  ["hpp", "CPP"],
  ["cs", "CSHARP"],
  ["swift", "SWIFT"],
  ["html", "HTML"],
  ["htm", "HTML"],
  ["css", "CSS"],
  ["json", "JSON"],
  ["yaml", "YAML"],
  ["yml", "YAML"],
  ["md", "MARKDOWN"],
  ["markdown", "MARKDOWN"],
]);

const archiveExtension = /\.(zip|tar|tgz|gz|bz2|xz|zst|7z|rar|jar|war)$/i;

export async function importSourceFile(file: File) {
  const filename = file.name;
  if (file.size > maxSourceBytes) {
    throw new Error("Choose a file of 65,536 bytes or less.");
  }
  if (
    file.webkitRelativePath ||
    !filename.trim() ||
    filename === "." ||
    filename === ".." ||
    /[/\\]/.test(filename) ||
    filename.includes("\0") ||
    [...filename].length > 255
  ) {
    throw new Error("Choose a single file with a valid filename.");
  }
  if (
    archiveExtension.test(filename) ||
    (/^(audio|video|image)\//.test(file.type) && file.type !== "image/svg+xml")
  ) {
    throw new Error(
      "Choose a UTF-8 course file. Archives and binary media cannot be imported.",
    );
  }

  const bytes = await file.arrayBuffer();
  let code: string;
  try {
    code = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw new Error("This file could not be decoded as UTF-8.");
  }

  for (const char of code) {
    const value = char.charCodeAt(0);
    if ((value < 32 && !"\t\n\r\f".includes(char)) || value === 127) {
      throw new Error("This file contains binary control characters.");
    }
  }
  if (!code.trim()) {
    throw new Error("Choose a file containing some source text.");
  }

  const dot = filename.lastIndexOf(".");

  const extension = dot > 0 ? filename.slice(dot + 1).toLowerCase() : "";
  return {
    filename,
    title: [...filename.trim()].slice(0, 120).join(""),
    language: languagesByExtension.get(extension) ?? "PLAINTEXT",
    code,
  };
}
