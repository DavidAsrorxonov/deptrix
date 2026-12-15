"use client";

import { useMutation } from "@apollo/client/react";
import { useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  DeleteLibraryTagDocument,
  RenameLibraryTagDocument,
} from "@/gql/graphql";
import { useSessionRedirect } from "./library-feedback";

type Tag = { id: string; name: string; snippetCount: number };

export function TagManagerRow({
  tag,
  announce,
}: {
  tag: Tag;
  announce: (text: string) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const lock = useRef(false);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const [rename, renaming] = useMutation(RenameLibraryTagDocument, {
    refetchQueries: ({ data }) =>
      data?.renameTag.__typename === "Tag" ? "active" : [],
  });
  const [remove, deleting] = useMutation(DeleteLibraryTagDocument, {
    update(cache, { data }) {
      if (typeof data?.deleteTag !== "boolean") return;
      const cacheId = cache.identify({ __typename: "Tag", id: tag.id });
      if (cacheId) cache.evict({ id: cacheId });
      cache.gc();
    },
    refetchQueries: ({ data }) =>
      typeof data?.deleteTag === "boolean" ? "active" : [],
  });
  const redirecting = useSessionRedirect(renaming.error, deleting.error);
  const busy = renaming.loading || deleting.loading;

  async function saveName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current || !draft?.trim()) return;
    lock.current = true;
    setMessage("");
    try {
      const { data } = await rename({ variables: { id: tag.id, name: draft } });
      const result = data?.renameTag;
      if (result?.__typename === "ValidationError") {
        setMessage(result.message);
        return;
      }
      if (result?.__typename !== "Tag") throw new Error();
      setDraft(null);
      announce("Tag saved as “" + result.name + "”.");
    } catch {
      setMessage("Could not confirm the rename. Refresh to check.");
    } finally {
      lock.current = false;
    }
  }

  async function confirmDelete() {
    if (lock.current) return;
    lock.current = true;
    setMessage("");
    try {
      const { data } = await remove({ variables: { id: tag.id } });
      if (typeof data?.deleteTag !== "boolean") throw new Error();
      setOpen(false);
      announce(
        data.deleteTag
          ? "Deleted “" + tag.name + "”."
          : "This tag was already unavailable.",
      );
    } catch {
      setMessage("Could not confirm deletion. Refresh to check.");
    } finally {
      lock.current = false;
    }
  }

  if (redirecting) return <li role="status">Checking your session…</li>;
  return (
    <li className="grid gap-2 py-3">
      <div className="flex flex-wrap items-baseline gap-2">
        <span className="break-all font-medium">{tag.name}</span>
        <span className="text-xs text-muted-foreground">
          {tag.snippetCount} {tag.snippetCount === 1 ? "snippet" : "snippets"}
        </span>
      </div>
      {draft !== null ? (
        <form onSubmit={saveName} className="flex flex-wrap items-center gap-2">
          <input
            aria-label={"New name for " + tag.name}
            value={draft}
            disabled={busy}
            onChange={(event) => setDraft(event.target.value)}
            className="rounded-md border border-border bg-background px-2 py-1.5"
          />
          <Button type="submit" size="sm" disabled={busy || !draft.trim()}>
            Save name
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={busy}
            onClick={() => {
              setDraft(null);
              setMessage("");
            }}
          >
            Cancel
          </Button>
        </form>
      ) : (
        <div className="flex gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={busy}
            aria-label={"Rename " + tag.name}
            onClick={() => {
              setDraft(tag.name);
              setMessage("");
            }}
          >
            Rename
          </Button>
          <AlertDialog
            open={open}
            onOpenChange={(next) => {
              if (!lock.current) {
                setMessage("");
                setOpen(next);
              }
            }}
          >
            <AlertDialogTrigger
              render={<Button type="button" size="sm" variant="outline" />}
              aria-label={"Delete " + tag.name}
            >
              Delete
            </AlertDialogTrigger>
            <AlertDialogContent
              className="bg-background text-foreground"
              initialFocus={cancelRef}
            >
              <AlertDialogHeader>
                <AlertDialogTitle>Delete “{tag.name}”?</AlertDialogTitle>
                <AlertDialogDescription>
                  This removes the tag from every snippet that uses it. Your
                  snippets stay in the library.
                </AlertDialogDescription>
              </AlertDialogHeader>
              {message && <p role="alert">{message}</p>}
              <AlertDialogFooter>
                <AlertDialogCancel ref={cancelRef} disabled={busy}>
                  Cancel
                </AlertDialogCancel>
                <Button type="button" disabled={busy} onClick={confirmDelete}>
                  Delete tag
                </Button>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      )}
      {!open && message && <p role="alert">{message}</p>}
    </li>
  );
}
