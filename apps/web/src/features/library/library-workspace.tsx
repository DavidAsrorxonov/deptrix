"use client";

import { useEffect, useRef, useState } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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

const languageOptions = [
  { value: "" as const, label: "All languages" },
  ...(Object.keys(languages) as SnippetLanguage[]).map((value) => ({
    value,
    label: languages[value],
  })),
];

const visibilityOptions = [
  { value: "", label: "All visibility" },
  { value: "PRIVATE", label: "Private" },
  { value: "PUBLIC", label: "Public" },
] as const;

const order = [
  { label: "Recently updated", field: "UPDATED_AT", direction: "DESC" },
  { label: "Least recently updated", field: "UPDATED_AT", direction: "ASC" },
  { label: "Newest created", field: "CREATED_AT", direction: "DESC" },
  { label: "Oldest created", field: "CREATED_AT", direction: "ASC" },
  { label: "Title A–Z", field: "TITLE", direction: "ASC" },
  { label: "Title Z–A", field: "TITLE", direction: "DESC" },
] satisfies (SnippetSortInput & { label: string })[];

const sortOptions = order.map(({ label }, value) => ({ label, value }));

function WorkspaceSelect<T extends string | number>({
  id,
  label,
  items,
  value,
  onChange,
}: {
  id: string;
  label: string;
  items: ReadonlyArray<{ value: T; label: string }>;
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div className="grid gap-1">
      <label htmlFor={id}>{label}</label>
      <Select<T>
        items={items}
        value={value}
        onValueChange={(next) => {
          if (next != null) onChange(next);
        }}
      >
        <SelectTrigger id={id}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent className="w-max min-w-(--anchor-width) bg-background text-foreground">
          {items.map((item) => (
            <SelectItem
              key={item.value}
              value={item.value}
              className="data-highlighted:bg-muted"
            >
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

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
          placeholder="Search..."
          value={draft}
          onChange={(e) =>
            setDraft(Array.from(e.target.value).slice(0, 200).join(""))
          }
        />
        <LibraryTags selected={tag} select={setTag} />
      </div>
      <div className="flex flex-wrap gap-3 text-xs">
        <WorkspaceSelect
          id="snippet-language"
          label="Language"
          items={languageOptions}
          value={language}
          onChange={setLanguage}
        />
        <WorkspaceSelect
          id="snippet-visibility"
          label="Visibility"
          items={visibilityOptions}
          value={visibility}
          onChange={setVisibility}
        />
        <WorkspaceSelect
          id="snippet-sort"
          label="Sort by"
          items={sortOptions}
          value={sortIndex}
          onChange={setSortIndex}
        />
      </div>

      <LibraryResults
        filter={filter}
        sort={{ field, direction }}
        clearFilters={clearFilters}
      />
    </div>
  );
}
