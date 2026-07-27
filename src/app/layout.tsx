import type { Metadata, Viewport } from "next";
import { Toaster } from "sonner";
import { ThemeProvider } from "@/components/theme-provider";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ServiceWorkerRegistrar } from "@/components/pwa/service-worker";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Mise — your cookbook, planner and coach",
    template: "%s · Mise",
  },
  description:
    "A personal cookbook, meal planner, grocery assistant and nutrition coach. Plan food you actually want to eat; the macros follow.",
  applicationName: "Mise",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: "Mise",
    statusBarStyle: "default",
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // The cook-mode screen has large tap targets by design, but pinch-zoom must
  // still work — someone reading a recipe with floury hands at arm's length
  // needs it.
  maximumScale: 5,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fdfdfc" },
    { media: "(prefers-color-scheme: dark)", color: "#1b1815" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <ThemeProvider>
          <TooltipProvider delayDuration={300}>
            {children}
            <Toaster
              position="bottom-center"
              toastOptions={{
                classNames: {
                  toast:
                    "!rounded-2xl !border-border !bg-popover !text-popover-foreground !shadow-elevation-high",
                },
              }}
            />
            <ServiceWorkerRegistrar />
          </TooltipProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
