import { notFound } from "next/navigation";
import { listTerminalsAction } from "@/modules/auth/actions";
import { requireManagementPageRole } from "@/modules/auth/management-page-guards";
import TerminalDetailView, {
  type TerminalDetail,
} from "@/modules/auth/components/terminal-management";

export default async function TerminalDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireManagementPageRole();
  const [{ id }, result] = await Promise.all([params, listTerminalsAction()]);
  if (!result.ok) throw new Error(result.error);
  const terminal = result.data.find((item) => item.id === id);
  if (!terminal) notFound();

  const details: TerminalDetail = {
    id: terminal.id,
    name: terminal.name,
    outletName: terminal.outlet.name,
    status: terminal.status,
    activatedBy: terminal.activatedBy?.name ?? "Unknown activator",
    lastSeenAt: terminal.lastSeenAt?.toLocaleString() ?? null,
    createdAt: terminal.createdAt.toLocaleString(),
  };

  return <TerminalDetailView terminal={details} />;
}
