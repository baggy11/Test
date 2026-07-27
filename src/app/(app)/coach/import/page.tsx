import { requireOnboardedUser } from "@/lib/auth/guards";
import { isAiConfigured } from "@/lib/ai/provider";
import { PageHeader } from "@/components/shell/page-header";
import { ImportForm } from "@/components/coach/import-form";

export const metadata = { title: "Import a recipe" };

export default async function ImportPage() {
  await requireOnboardedUser();

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader
        title="Import a recipe"
        subtitle="From a link, or by pasting the text straight in"
      />
      <ImportForm aiReady={isAiConfigured()} />
    </div>
  );
}
