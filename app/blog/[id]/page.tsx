import { BlogDetail } from "@/components/blog";
export const metadata = { title: "Blog editor" };
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <BlogDetail id={id} />;
}
