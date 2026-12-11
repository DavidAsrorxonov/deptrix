"use client";

import { useMutation } from "@apollo/client/react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import {
  CreateLibrarySnippetDocument,
  LibrarySnippetsDocument,
  LibraryTagsDocument,
  type SnippetLanguage,
} from "@/gql/graphql";
import { useSessionRedirect } from "./library-feedback";
import { snippetLanguageOptions } from "./snippet-languages";
import { WorkspaceSelect } from "./workspace-select";

const SnippetEditor = dynamic(() => import("./snippet-editor"), {
  ssr: false,
  loading: () => <p role="status">Loading code editor…</p>,
});

const fieldClass =
  "w-full rounded-md border border-border bg-background px-3 py-2";
const emptyDraft = {
  title: "",
  description: "",
  language: "PLAINTEXT" as SnippetLanguage,
  tags: "",
  code: "",
};

export function CreateSnippetForm() {
  const router = useRouter();
  const [draft, setDraft] = useState(emptyDraft);
  const [message, setMessage] = useState("");
  const saving = useRef(false);
  const [create, { loading, error }] = useMutation(
    CreateLibrarySnippetDocument,
    {
      refetchQueries: ({ data }) =>
        data?.createSnippet.__typename === "Snippet"
          ? [LibrarySnippetsDocument, LibraryTagsDocument]
          : [],
    },
  );
  const redirecting = useSessionRedirect(error);

  function change<K extends keyof typeof draft>(
    key: K,
    value: (typeof draft)[K],
  ) {
    setDraft((current) => ({ ...current, [key]: value }));
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving.current) return;
    setMessage("");

    if (
      !draft.code.trim() ||
      new TextEncoder().encode(draft.code).length > 65_536
    ) {
      setMessage("Enter non-blank code of at most 65,536 UTF-8 bytes.");
      return;
    }

    saving.current = true;
    try {
      const { data } = await create({
        variables: {
          input: {
            title: draft.title,
            language: draft.language,
            description: draft.description || null,
            tags: draft.tags
              .split("\n")
              .map((tag) => tag.trim())
              .filter(Boolean),
            code: draft.code,
          },
        },
      });
      const result = data?.createSnippet;
      if (result?.__typename === "ValidationError") {
        setMessage([result.field, result.message].filter(Boolean).join(": "));
        return;
      }
      if (result?.__typename !== "Snippet") {
        setMessage(
          "Could not confirm the save. Check your library before retrying.",
        );
        return;
      }

      setDraft(emptyDraft);
      if (window.location.pathname === "/library/new") {
        router.replace(`/library/${encodeURIComponent(result.id)}`);
      }
    } catch {
      setMessage(
        "Could not confirm the save. Check your library before retrying.",
      );
    } finally {
      saving.current = false;
    }
  }

  if (redirecting) return <p role="status">Checking your session…</p>;

  return (
    <form
      onSubmit={save}
      aria-labelledby="create-heading"
      className="grid min-w-0 gap-4"
    >
      <h2 id="create-heading" className="text-lg font-medium">
        New snippet
      </h2>
      <fieldset disabled={loading} className="grid min-w-0 gap-4">
        <label className="grid gap-1">
          Title
          <input
            className={fieldClass}
            required
            value={draft.title}
            onChange={(e) => change("title", e.target.value)}
          />
        </label>
        <WorkspaceSelect<SnippetLanguage>
          id="create-language"
          label="Language"
          items={snippetLanguageOptions}
          value={draft.language}
          onChange={(value) => change("language", value)}
        />
        <label className="grid gap-1">
          Description (optional)
          <textarea
            className={fieldClass}
            rows={2}
            value={draft.description}
            onChange={(e) => change("description", e.target.value)}
          />
        </label>
        <label className="grid gap-1">
          Tags (one per line, optional)
          <textarea
            className={fieldClass}
            rows={2}
            value={draft.tags}
            onChange={(e) => change("tags", e.target.value)}
          />
        </label>
        <div className="grid min-w-0 gap-1">
          <span>Code</span>
          <SnippetEditor
            language={draft.language}
            value={draft.code}
            readOnly={loading}
            onChange={(value) => change("code", value)}
          />
        </div>
        <Button type="submit" disabled={loading} className="justify-self-start">
          {loading ? "Saving…" : "Save snippet"}
        </Button>
      </fieldset>
      {message && <p role="alert">{message}</p>}
    </form>
  );
}
