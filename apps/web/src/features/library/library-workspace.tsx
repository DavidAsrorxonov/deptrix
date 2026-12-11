"use client";

import { useEffect, useRef, useState } from "react";
import type {
  SnippetLanguage,
  SnippetSortInput,
  SnippetVisibility,
} from "@/gql/graphql";
import { LibraryTags } from "./library-tags";
import { LibraryResults } from "./library-results";
import { snippetLanguageOptions } from "./snippet-languages";
import { WorkspaceSelect } from "./workspace-select";

const languageOptions = [
  { value: "" as const, label: "All languages" },
  ...snippetLanguageOptions,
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
