import { createFileRoute, ClientOnly } from "@tanstack/react-router";
import { lazy, Suspense } from "react";

const MyTokens = lazy(() => import("@/components/my-tokens"));
export const Route = createFileRoute("/tokens")({
  head: () => ({ meta: [
    { title: "My Tokens — Kuibii" },
    { name: "description", content: "View your wallet's created Kuibii tokens and received ERC-20 balances on Fuse." },
    { property: "og:title", content: "My Tokens — Kuibii" },
    { property: "og:description", content: "View your wallet's created Kuibii tokens and received ERC-20 balances on Fuse." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ] }),
  component: TokensPage,
});
function TokensPage() {
  const fallback = <p className="mx-auto max-w-6xl px-6 py-16 font-mono text-sm text-muted-foreground">Loading My Tokens…</p>;
  return <ClientOnly fallback={fallback}><Suspense fallback={fallback}><MyTokens /></Suspense></ClientOnly>;
}