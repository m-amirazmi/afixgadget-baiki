import { notFound } from "next/navigation";
import { getPublicRepairTrackerAction } from "@/modules/repair/actions";
import { RepairTrackerView } from "@/modules/repair/components/repair-tracker-view";

export default async function RepairTrackerPage({
  params,
}: {
  params: Promise<{ trackingToken: string }>;
}) {
  const { trackingToken } = await params;
  const result = await getPublicRepairTrackerAction(trackingToken);

  if (!result.ok) {
    throw new Error(result.error);
  }
  if (!result.data) {
    notFound();
  }

  const tracker = result.data;
  const imageKeys = tracker.attachments.map((attachment) => attachment.objectKey);
  let attachmentUrls: Record<string, string> = {};
  let attachmentLoadFailed = false;

  if (imageKeys.length > 0) {
    try {
      const { getPresignedDownloadUrls } = await import("@/lib/storage");
      attachmentUrls = await getPresignedDownloadUrls(imageKeys);
    } catch {
      attachmentLoadFailed = true;
    }
  }

  return (
    <RepairTrackerView
      tracker={tracker}
      attachmentUrls={attachmentUrls}
      attachmentLoadFailed={attachmentLoadFailed}
    />
  );
}
