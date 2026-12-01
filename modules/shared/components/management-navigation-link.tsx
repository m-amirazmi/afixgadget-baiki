"use client";

import { LoaderCircle } from "lucide-react";
import Link, { useLinkStatus } from "next/link";
import type { ComponentProps, ReactNode } from "react";

export function ManagementNavigationLink({
  children,
  ...props
}: ComponentProps<typeof Link> & { children: ReactNode }) {
  return (
    <Link {...props}>
      {children}
      <PendingIndicator />
    </Link>
  );
}

function PendingIndicator() {
  const { pending } = useLinkStatus();

  if (!pending) return null;

  return (
    <span role="status" aria-label="Loading page" className="inline-flex">
      <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
    </span>
  );
}
