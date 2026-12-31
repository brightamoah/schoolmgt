import type { RequestChange } from "~/lib/device/requestChange";
import { fileToKeep } from "~/lib/device/requestChange";

/** A learner's new photo, ready to be kept until the school has it. */
export async function photoRequest(
  learner: { learnerId: string; institutionId: string; name: string },
  photo: Blob,
): Promise<RequestChange> {
  return {
    action: "learner_photo",
    method: "PUT",
    path: `/api/learners/${learner.learnerId}/photo`,
    file: await fileToKeep(photo),
    institution_id: learner.institutionId,
    learner_id: learner.learnerId,
    name: learner.name,
    open: `/learners/${learner.learnerId}`,
  };
}
