import { cn } from "@/lib/utils";

export function PageHeader({
  title,
  subtitle,
  actions,
  className,
  serif = true,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  className?: string;
  serif?: boolean;
}) {
  return (
    <header className={cn("flex flex-wrap items-end justify-between gap-3", className)}>
      <div className="min-w-0 space-y-1">
        <h1
          className={cn(
            "text-[26px] leading-tight tracking-display sm:text-[30px]",
            serif ? "font-serif-display" : "font-semibold",
          )}
        >
          {title}
        </h1>
        {subtitle && (
          <p className="text-pretty text-[13.5px] text-muted-foreground">{subtitle}</p>
        )}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </header>
  );
}
