import { SnippetDetail } from "@/features/library/snippet-detail";

export default async function SnippetPage({
  params,
}: PageProps<"/library/[id]">) {
  const { id } = await params;
  return <SnippetDetail key={id} id={id} />;
}
