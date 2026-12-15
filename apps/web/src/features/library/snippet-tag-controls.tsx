"use client";

import { useMutation } from "@apollo/client/react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { SetLibrarySnippetTagsDocument } from "@/gql/graphql";
import { useSessionRedirect } from "./library-feedback";

type Props = {
  snippetId: string;
  tags: ReadonlyArray<{ id: string; name: string }>;
};

export function SnippetTagControls({ snippetId, tags }: Props) {
  const [name, setName] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const lock = useRef(false);
  const [replaceTags, { loading, error }] = useMutation(
    SetLibrarySnippetTagsDocument,
    {
      refetchQueries: ({ data }) =>
        data?.setSnippetTags.__typename === "Snippet" ? "active" : [],
    },
  );
  const redirecting = useSessionRedirect(error);

  async function save(names: string[], adding: boolean) {
    if (lock.current) return;
    lock.current = true;
    setErrorMessage("");
    try {
      const { data } = await replaceTags({
        variables: { snippetId, tags: names },
      });
      const result = data?.setSnippetTags;
      if (result?.__typename === "ValidationError") {
        setErrorMessage(result.message);
      } else if (result?.__typename === "Snippet") {
        if (adding) setName("");
      } else {
        setErrorMessage("Could not confirm the tag change. Refresh to check.");
      }
    } catch {
      setErrorMessage("Could not confirm the tag change. Refresh to check.");
    } finally {
      lock.current = false;
    }
  }

  if (redirecting) return <p role="status">Checking your session...</p>;

  return (
    <section
      aria-label="Snippet tags"
      className="grid gap-2 border-t border-border py-3"
    >
      <h3 className="font-medium">Tags</h3>
      {tags.length > 0 ? (
        <ul className="flex flex-wrap gap-2">
          {tags.map((tag) => (
            <li key={tag.id} className="min-w-0 max-w-full">
              <Button
                className="max-w-full"
                type="button"
                size="sm"
                variant="outline"
                disabled={loading}
                aria-label={"Remove tag " + tag.name + " from this snippet"}
                onClick={() =>
                  void save(
                    tags
                      .filter((item) => item.id !== tag.id)
                      .map((item) => item.name),
                    false,
                  )
                }
              >
                <span className="min-w-0 truncate">{tag.name}</span>
                <span aria-hidden="true">×</span>
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-xs text-muted-foreground">
          No tags on this snippet.
        </p>
      )}

      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (name.trim())
            void save([...tags.map((tag) => tag.name), name], true);
        }}
      >
        <label htmlFor="snippet-tag-name">Tag name</label>
        <input
          id="snippet-tag-name"
          value={name}
          disabled={loading}
          onChange={(event) => setName(event.target.value)}
          className="min-w-0 rounded-md border border-border bg-background px-2 py-1.5"
        />
        <Button type="submit" size="sm" disabled={loading || !name.trim()}>
          Add tag
        </Button>
      </form>
      {errorMessage && <p role="alert">{errorMessage}</p>}
    </section>
  );
}
