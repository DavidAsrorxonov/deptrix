"use client";

import { useMutation } from "@apollo/client/react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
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
  DeleteLibrarySnippetDocument,
  LibrarySnippetDocument,
  LibrarySnippetsDocument,
  LibraryTagsDocument,
  SnippetNeighborsDocument,
} from "@/gql/graphql";
import { useSessionRedirect } from "./library-feedback";

export function DeleteSnippetButton({
  id,
  title,
}: {
  id: string;
  title: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const lock = useRef(false);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const [remove, { loading, error }] = useMutation(
    DeleteLibrarySnippetDocument,
    {
      update(cache, { data }) {
        if (typeof data?.deleteSnippet !== "boolean") return;
        cache.writeQuery({
          query: LibrarySnippetDocument,
          variables: { id },
          data: { snippet: null },
        });
        const cacheId = cache.identify({ __typename: "Snippet", id });
        if (cacheId) cache.evict({ id: cacheId });
        cache.gc();
      },
      refetchQueries: ({ data }) =>
        typeof data?.deleteSnippet === "boolean"
          ? [
              LibrarySnippetsDocument,
              LibraryTagsDocument,
              LibrarySnippetDocument,
              SnippetNeighborsDocument,
            ]
          : [],
    },
  );
  const redirecting = useSessionRedirect(error);

  async function confirmDelete() {
    if (lock.current) return;
    lock.current = true;
    setMessage("");
    try {
      const { data } = await remove({ variables: { id } });
      if (typeof data?.deleteSnippet !== "boolean") throw new Error();
      if (window.location.pathname === `/library/${encodeURIComponent(id)}`) {
        router.replace("/library");
      }
    } catch {
      setMessage(
        "Could not confirm deletion. Check your connection and try again.",
      );
    } finally {
      lock.current = false;
    }
  }

  if (redirecting) return <p role="status">Checking your session…</p>;
  return (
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
        render={<Button type="button" variant="outline" size="sm" />}
      >
        Delete
      </AlertDialogTrigger>
      <AlertDialogContent
        className="bg-background text-foreground"
        initialFocus={cancelRef}
      >
        <AlertDialogHeader>
          <AlertDialogTitle>Delete “{title}”?</AlertDialogTitle>
          <AlertDialogDescription>
            This removes the snippet from your library permanently.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {message && <p role="alert">{message}</p>}
        <AlertDialogFooter>
          <AlertDialogCancel ref={cancelRef} disabled={loading}>
            Cancel
          </AlertDialogCancel>
          <Button type="button" disabled={loading} onClick={confirmDelete}>
            {loading ? "Deleting…" : "Delete snippet"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
