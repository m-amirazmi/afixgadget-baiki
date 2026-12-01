import { ArrowLeft, Plus } from "lucide-react";
import { ManagementNavigationLink } from "./management-navigation-link";

export function ManagementPageHeader({
  title,
  description,
  backHref,
  actionHref,
  actionLabel,
}: {
  title: string;
  description: string;
  backHref?: string;
  actionHref?: string;
  actionLabel?: string;
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4 border border-border border-l-[3px] border-l-primary bg-card p-5">
      <div>
        {backHref && (
          <ManagementNavigationLink
            href={backHref}
            className="mb-4 inline-flex items-center gap-2 text-sm font-semibold text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Back to list
          </ManagementNavigationLink>
        )}
        <p className="text-xs font-bold tracking-widest text-muted-foreground uppercase">
          Management
        </p>
        <h1 className="mt-1 text-2xl font-black tracking-tight">{title}</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          {description}
        </p>
      </div>
      {actionHref && actionLabel && (
        <ManagementNavigationLink
          href={actionHref}
          className="inline-flex h-10 items-center gap-2 rounded-none bg-primary px-4 text-sm font-bold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Plus className="size-4" aria-hidden="true" />
          {actionLabel}
        </ManagementNavigationLink>
      )}
    </header>
  );
}
