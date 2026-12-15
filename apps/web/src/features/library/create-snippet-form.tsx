"use client";

import { useMutation } from "@apollo/client/react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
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
import { SnippetEditor } from "./lazy-snippet-editor";
import { importSourceFile, maxSourceBytes } from "./import-source-file";

const fieldClass =
  "w-full rounded-md border border-border bg-background px-3 py-2";
const emptyDraft = {
  title: "",
  filename: "",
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
  const pendingRead = useRef<AbortController | null>(null);
  const [reading, setReading] = useState(false);
  const [editorVersion, setEditorVersion] = useState(0);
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

  useEffect(() => () => pendingRead.current?.abort(), []);

  function change<K extends keyof typeof draft>(
    key: K,
    value: (typeof draft)[K],
  ) {
    setDraft((current) => ({ ...current, [key]: value }));
  }

  async function chooseFile(file: File) {
    if (saving.current || pendingRead.current) return;

    const read = new AbortController();
    pendingRead.current = read;
    setReading(true);
    setMessage("");
    try {
      const imported = await importSourceFile(file);
      if (read.signal.aborted) return;
      const hasSource = Boolean(
        draft.code ||
        draft.title ||
        draft.filename ||
        draft.language !== emptyDraft.language,
      );

      if (
        hasSource &&
        !window.confirm(
          "Replace the current title, filename, language and code?",
        )
      ) {
        return;
      }

      setDraft((current) => ({ ...current, ...imported }));
      setEditorVersion((version) => version + 1);
    } catch (error) {
      if (!read.signal.aborted) {
        setMessage(
          error instanceof Error ? error.message : "Could not read this file.",
        );
      }
    } finally {
      pendingRead.current = null;
      setReading(false);
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    console.log("Press event started");
    event.preventDefault();
    if (saving.current || pendingRead.current) return;
    setMessage("");

    console.log("Press event passed");

    if (
      !draft.code.trim() ||
      new TextEncoder().encode(draft.code).length > maxSourceBytes
    ) {
      setMessage("Enter non-blank code of at most 65,536 UTF-8 bytes.");
      return;
    }

    saving.current = true;
    try {
      console.log("Entered saving stage");
      const { data } = await create({
        variables: {
          input: {
            title: draft.title,
            filename: draft.filename || null,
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
      console.log("Before result");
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
      aria-describedby={message ? "create-feedback" : undefined}
      className="grid min-w-0 gap-4"
    >
      <div className="grid gap-1">
        <label htmlFor="import-source">Import source file</label>
        <input
          id="import-source"
          type="file"
          disabled={reading || loading}
          aria-describedby="import-source-help"
          className="min-w-0 max-w-full text-sm file:mr-3 file:rounded-md file:border file:border-border file:bg-background file:px-3 file:py-1.5 file:text-foreground"
          onChange={(event) => {
            const input = event.currentTarget;
            const file = input.files?.[0];
            input.value = "";
            if (file) void chooseFile(file);
          }}
        />
        <p id="import-source-help" className="text-xs text-muted-foreground">
          One UTF-8 text file, up to 64 KiB. Review it before saving.
        </p>
        {reading && <p role="status">Reading file…</p>}
      </div>
      <h2 id="create-heading" className="text-lg font-medium">
        New snippet
      </h2>

      <fieldset disabled={loading || reading} className="grid min-w-0 gap-4">
        <label className="grid gap-1">
          Title
          <input
            className={fieldClass}
            required
            value={draft.title}
            onChange={(e) => change("title", e.target.value)}
          />
        </label>

        <label className="grid gap-1">
          Filename (optional)
          <input
            className={fieldClass}
            value={draft.filename}
            onChange={(event) => change("filename", event.target.value)}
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
            key={editorVersion}
            language={draft.language}
            value={draft.code}
            readOnly={loading || reading}
            onChange={(value) => change("code", value)}
          />
        </div>
        <Button type="submit" disabled={loading} className="justify-self-start">
          {loading ? "Saving…" : "Save snippet"}
        </Button>
      </fieldset>
      <p id="create-feedback" role="alert" aria-atomic="true" className="empty:sr-only">
        {message}
      </p>
    </form>
  );
}
