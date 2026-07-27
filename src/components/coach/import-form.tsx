"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ClipboardPaste, Download, Link2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { importRecipeAction } from "@/server/actions/ai";

/**
 * Import.
 *
 * The paste tab is first and is the default, deliberately. It is the flow that
 * works everywhere — including Instagram, TikTok and Facebook, which require a
 * login to read posts programmatically. Leading with a URL box that silently
 * fails on those platforms would be a worse experience than being upfront.
 */
export function ImportForm({ aiReady }: { aiReady: boolean }) {
  const router = useRouter();
  const [url, setUrl] = React.useState("");
  const [text, setText] = React.useState("");
  const [pending, setPending] = React.useState(false);

  const submit = async (payload: { url?: string; text?: string }) => {
    setPending(true);
    const result = await importRecipeAction(payload);
    setPending(false);

    for (const warning of result.warnings ?? []) toast.info(warning);

    if (!result.ok) {
      toast.error(result.error ?? "Couldn't import that.");
      return;
    }

    if (result.unmatched?.length) {
      toast.warning(
        `Couldn't place ${result.unmatched.join(", ")} in the food database — those are excluded from the macros.`,
      );
    }

    toast.success("Imported — check the quantities before you cook it.");
    router.push(`/recipes/${result.slug}`);
  };

  return (
    <Tabs defaultValue="paste">
      <TabsList className="w-full">
        <TabsTrigger value="paste" className="flex-1">
          <ClipboardPaste /> Paste text
        </TabsTrigger>
        <TabsTrigger value="url" className="flex-1">
          <Link2 /> From a link
        </TabsTrigger>
      </TabsList>

      <TabsContent value="paste" className="space-y-4">
        <Card className="space-y-3 p-5">
          <div>
            <Label htmlFor="text">Recipe text</Label>
            <p className="mt-0.5 text-[12px] leading-relaxed text-muted-foreground">
              Copy the caption from a Reel or TikTok, or the recipe from a blog. Works best
              when there&rsquo;s an &ldquo;Ingredients&rdquo; and a &ldquo;Method&rdquo; heading,
              but it copes without.
            </p>
          </div>

          <Textarea
            id="text"
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder={`HIGH PROTEIN CHICKEN WRAPS\n\nIngredients:\n2 chicken breasts\n1 tbsp smoked paprika\n2 wraps\n100g greek yogurt\n\nMethod:\n1. Season and cook the chicken\n2. Warm the wraps\n3. Fill and roll`}
            className="min-h-56 font-mono text-[12.5px]"
          />
        </Card>

        <Button
          size="lg"
          className="w-full"
          disabled={pending || text.trim().length < 20}
          onClick={() => void submit({ text })}
        >
          {pending ? <Loader2 className="animate-spin" /> : <Download />}
          {pending ? "Reading it…" : "Import"}
        </Button>
      </TabsContent>

      <TabsContent value="url" className="space-y-4">
        <Card className="space-y-3 p-5">
          <div className="space-y-1.5">
            <Label htmlFor="url">Recipe link</Label>
            <Input
              id="url"
              type="url"
              value={url}
              onChange={(event) => setUrl(event.target.value)}
              placeholder="https://…"
            />
          </div>

          <div className="space-y-2 rounded-xl bg-surface-sunken p-3.5 text-[12px] leading-relaxed">
            <p className="font-medium text-foreground">What works from a link</p>
            <ul className="space-y-1 text-muted-foreground">
              <li>
                <strong className="text-foreground">Recipe sites and blogs</strong> — read
                directly from the page&rsquo;s structured data. Reliable, and doesn&rsquo;t need
                an AI key.
              </li>
              <li>
                <strong className="text-foreground">YouTube</strong> — reads the video
                description, which is usually where the recipe lives.
              </li>
              <li>
                <strong className="text-foreground">Instagram, TikTok, Facebook</strong> — these
                need a login to read posts, so links can&rsquo;t be fetched. Copy the caption and
                use the paste tab instead; that works every time.
              </li>
            </ul>
          </div>
        </Card>

        <Button
          size="lg"
          className="w-full"
          disabled={pending || !url.trim()}
          onClick={() => void submit({ url })}
        >
          {pending ? <Loader2 className="animate-spin" /> : <Download />}
          {pending ? "Fetching…" : "Import from link"}
        </Button>
      </TabsContent>

      {!aiReady && (
        <p className="mt-4 text-[12px] leading-relaxed text-muted-foreground">
          No AI key is configured. Website imports still work fully — they read the page&rsquo;s
          structured recipe data. Pasted text falls back to pattern matching, so check the result
          before you rely on it.
        </p>
      )}
    </Tabs>
  );
}
