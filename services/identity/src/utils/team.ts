import { HTTPError } from "nitro";

export function teamMemberNotFound() {
  return new HTTPError({
    status: 404,
    statusText: "TEAM_MEMBER_NOT_FOUND",
    message: "This person no longer has access.",
  });
}

/** Nobody changes their own access, so there is always an owner left. */
export function teamSelfChange() {
  return new HTTPError({
    status: 409,
    statusText: "TEAM_SELF_CHANGE",
    message: "You cannot change your own access. Ask another owner.",
  });
}

/** `owners` were read under a lock: another owner may have removed this one a moment ago. */
export function requireStillOwner(owners: string[], operatorId: string): void {
  if (!owners.includes(operatorId)) {
    throw new HTTPError({
      status: 403,
      statusText: "FORBIDDEN",
      message: "You do not have permission to do this.",
    });
  }
}
