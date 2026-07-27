import { WifiOff } from "lucide-react";

export const metadata = { title: "Offline" };

export default function OfflinePage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center">
      <div className="flex size-14 items-center justify-center rounded-2xl bg-primary-soft text-primary-soft-foreground">
        <WifiOff className="size-6" />
      </div>
      <div className="space-y-1.5">
        <h1 className="font-serif-display text-2xl tracking-display">You&rsquo;re offline</h1>
        <p className="max-w-sm text-pretty text-sm leading-relaxed text-muted-foreground">
          Recipes you&rsquo;ve already opened are still available — they&rsquo;re saved on this
          device. Anything new will load again once you&rsquo;re back on a connection.
        </p>
      </div>
    </main>
  );
}
