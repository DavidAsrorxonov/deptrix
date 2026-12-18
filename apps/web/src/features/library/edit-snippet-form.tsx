"use client";

import { useMutation } from "@apollo/client/react";
import { useNavigationGuard } from "next-navigation-guard";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import {
  LibrarySnippetsDocument,
  UpdateLibrarySnippetDocument,
  type LibrarySnippetQuery,
  type UpdateSnippetInput,
} from "@/gql/graphql";
import { useSessionRedirect } from "./library-feedback";
import { WorkspaceSelect } from "./workspace-select";
import { snippetLanguageOptions } from "./snippet-languages";
import { SnippetEditor } from "./lazy-snippet-editor";
import { CopyCodeButton } from "./copy-code-button";

export type SavedSnippet = NonNullable<LibrarySnippetQuery["snippet"]>;

function fields(snippet: SavedSnippet) {
  return {
    title: snippet.title,
    language: snippet.language,
    description: snippet.description ?? "",
    filename: snippet.filename ?? "",
    code: snippet.code,
  };
}

const fieldClass =
  "w-full rounded-md border border-border bg-background px-3 py-2";
const leaveMessage = "Leave without saving your edits?";

export function EditSnippetForm({
  original,
  close,
}: {
  original: SavedSnippet;
  close: () => void;
}) {
  const [draft, setDraft] = useState(() => fields(original));
  const [message, setMessage] = useState("");
  const [conflict, setConflict] = useState(false);
  const lock = useRef(false);
  const [update, { loading, error }] = useMutation(
    UpdateLibrarySnippetDocument,
    {
      refetchQueries: ({ data }) =>
        data?.updateSnippet.__typename === "Snippet"
          ? [LibrarySnippetsDocument]
          : [],
    },
  );
  const redirecting = useSessionRedirect(error);
  const input: UpdateSnippetInput = {};
  if (draft.title !== original.title) input.title = draft.title;
  if (draft.language !== original.language) input.language = draft.language;
  if (draft.description !== (original.description ?? ""))
    input.description = draft.description || null;
  if (draft.filename !== (original.filename ?? ""))
    input.filename = draft.filename || null;
  if (draft.code !== original.code) input.code = draft.code;
  const dirty = Object.keys(input).length > 0;

  useNavigationGuard({
    enabled: dirty && !redirecting,
    confirm: () => {
      if (lock.current || !window.confirm(leaveMessage)) return false;
      close();
      return true;
    },
  });

  useEffect(() => {
    if (!dirty || redirecting) return;
    function beforeSignOut(event: Event) {
      if (lock.current || !window.confirm(leaveMessage)) event.preventDefault();
    }
    window.addEventListener("library-before-sign-out", beforeSignOut);
    return () =>
      window.removeEventListener("library-before-sign-out", beforeSignOut);
  }, [dirty, redirecting]);

  function change<K extends keyof typeof draft>(
    key: K,
    value: (typeof draft)[K],
  ) {
    setDraft((current) => ({ ...current, [key]: value }));
  }

  function cancel() {
    if (!dirty || window.confirm("Discard your unsaved edits?")) close();
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current || !dirty || conflict) return;
    setMessage("");
    lock.current = true;
    try {
      const { data } = await update({
        variables: {
          id: original.id,
          input: { ...input, expectedUpdatedAt: original.updatedAt },
        },
      });
      const result = data?.updateSnippet;
      if (result?.__typename === "Snippet") {
        close();
      } else if (result?.__typename === "ValidationError") {
        setConflict(result.errorCode === "CONFLICT");
        setMessage([result.field, result.message].filter(Boolean).join(": "));
      } else {
        setMessage("Could not confirm the save. Your draft is still here.");
      }
    } catch {
      setMessage("Could not confirm the save. Your draft is still here.");
    } finally {
      lock.current = false;
    }
  }

  if (redirecting) return <p role="status">Checking your session...</p>;

  return (
    <form
      onSubmit={save}
      aria-labelledby="edit-heading"
      aria-describedby={message ? "edit-feedback" : undefined}
      className="grid min-w-0 gap-4"
    >
      <h2 id="edit-heading" className="text-lg font-medium">
        Edit snippet
      </h2>
      <fieldset disabled={loading} className="grid min-w-0 gap-4">
        <label className="grid gap-1">
          Title
          <input
            required
            className={fieldClass}
            value={draft.title}
            onChange={(e) => change("title", e.target.value)}
          />
        </label>
        <WorkspaceSelect
          id="edit-language"
          label="Language"
          items={snippetLanguageOptions}
          value={draft.language}
          onChange={(value) => change("language", value)}
        />
        <label className="grid gap-1">
          Description (optional)
          <textarea
            className={fieldClass}
            value={draft.description}
            onChange={(e) => change("description", e.target.value)}
          />
        </label>
        <label className="grid gap-1">
          Filename (optional)
          <input
            className={fieldClass}
            value={draft.filename}
            onChange={(e) => change("filename", e.target.value)}
          />
        </label>
        <SnippetEditor
          language={draft.language}
          value={draft.code}
          readOnly={loading}
          onChange={(value) => change("code", value)}
        />

        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit" disabled={!dirty || conflict || loading}>
            {loading ? "Saving…" : "Save changes"}
          </Button>
          <Button type="button" variant="outline" onClick={cancel}>
            {conflict ? "Discard draft and reload" : "Cancel edit"}
          </Button>
          <CopyCodeButton code={draft.code} />
        </div>
      </fieldset>
      <p
        id="edit-feedback"
        role="alert"
        aria-atomic="true"
        className="empty:sr-only"
      >
        {message}
      </p>
    </form>
  );
}
