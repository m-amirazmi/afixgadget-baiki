import { listOutletsAction } from "@/modules/shop/actions";
import { requireManagementPageRole } from "@/modules/auth/management-page-guards";
import { TerminalCreateForm } from "@/modules/auth/components/terminal-management";

export default async function NewTerminalPage() {
  await requireManagementPageRole();
  const result = await listOutletsAction(true);

  return (
    <TerminalCreateForm
      outlets={
        result.ok
          ? result.data.map(({ id, name, isHq }) => ({ id, name, isHq }))
          : []
      }
      initialError={result.ok ? null : result.error}
    />
  );
}
