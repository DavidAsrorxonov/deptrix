import type { SnippetLanguage } from "@/gql/graphql";

export const languages = {
  BASH: "Bash",
  C: "C",
  CPP: "C++",
  CSHARP: "C#",
  CSS: "CSS",
  GO: "Go",
  HTML: "HTML",
  JAVA: "Java",
  JAVASCRIPT: "JavaScript",
  JSON: "JSON",
  MARKDOWN: "Markdown",
  PLAINTEXT: "Plain text",
  PYTHON: "Python",
  RUST: "Rust",
  SQL: "SQL",
  SWIFT: "Swift",
  TYPESCRIPT: "TypeScript",
  YAML: "YAML",
} satisfies Record<SnippetLanguage, string>;

export const snippetLanguageOptions = (
  Object.keys(languages) as SnippetLanguage[]
).map((value) => ({ value, label: languages[value] }));
