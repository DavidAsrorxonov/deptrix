"use client";

import { useEffect, useRef, useState } from "react";
import type {
  SnippetLanguage,
  SnippetSortInput,
  SnippetVisibility,
} from "@/gql/graphql";
import { LibraryTags } from "./library-tags";
import { LibraryResults } from "./library-results";

const languages = {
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

const order = [
  { label: "Recently updated", field: "UPDATED_AT", direction: "DESC" },
  { label: "Least recently updated", field: "UPDATED_AT", direction: "ASC" },
  { label: "Newest created", field: "CREATED_AT", direction: "DESC" },
  { label: "Oldest created", field: "CREATED_AT", direction: "ASC" },
  { label: "Title A–Z", field: "TITLE", direction: "ASC" },
  { label: "Title Z–A", field: "TITLE", direction: "DESC" },
] satisfies (SnippetSortInput & { label: string })[];

export function LibraryWorkspace() {
  const input = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState("");
  const [search, setSearch] = useState("");
  const [tag, setTag] = useState<string | null>(null);
  const [language, setLanguage] = useState<SnippetLanguage | "">("");
  const [visibility, setVisibility] = useState<SnippetVisibility | "">("");
  const [sortIndex, setSortIndex] = useState(0);

  useEffect(() => {
    const timer = setTimeout(() => setSearch(draft.trim()), 200);
    return () => clearTimeout(timer);
  }, [draft]);

  function clearFilters() {
    setDraft("");
    setSearch("");
    setTag(null);
    setLanguage("");
    setVisibility("");
    input.current?.focus();
  }

  const filter = {
    search: search || undefined,
    tagName: tag ?? undefined,
    language: language || undefined,
    visibility: visibility || undefined,
  };

  const { field, direction } = order[sortIndex];

  return (
    <div className="grid gap-5">
      <div className="grid gap-3">
        <label htmlFor="snippet-search" className="sr-only">
          Search snippets
        </label>
        <input
          ref={input}
          id="snippet-search"
          type="search"
          className="min-h-11 w-full text-base"
          value={draft}
          onChange={(e) =>
            setDraft(Array.from(e.target.value).slice(0, 200).join(""))
          }
        />
        <LibraryTags selected={tag} select={setTag} />
      </div>
      <div className="flex flex-wrap gap-3 text-xs">
        <label htmlFor="snippet-language" className="grid gap-1">
          Language
          <select
            value={language}
            onChange={(e) =>
              setLanguage(e.target.value as SnippetLanguage | "")
            }
          >
            <option value="">All languages</option>
            {Object.entries(languages).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1">
          Visibility
          <select
            value={visibility}
            onChange={(e) =>
              setVisibility(e.target.value as SnippetVisibility | "")
            }
          >
            <option value="">All visibility</option>
            <option value="PRIVATE">Private</option>
            <option value="PUBLIC">Public</option>
          </select>
        </label>
        <label className="grid gap-1">
          Sort by
          <select
            value={sortIndex}
            onChange={(e) => setSortIndex(Number(e.target.value))}
          >
            {order.map(({ label }, i) => (
              <option key={label} value={i}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <LibraryResults
        filter={filter}
        sort={{ field, direction }}
        clearFilters={clearFilters}
      />
    </div>
  );
}
