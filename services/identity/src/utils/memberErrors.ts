import type { MemberChangeDenial } from "./people";
import { HTTPError } from "nitro";

const denials = {
  FORBIDDEN: { status: 403, message: "You do not have permission to do this." },
  SELF_CHANGE: { status: 409, message: "You cannot change your own role or access." },
  MEMBER_PENDING: {
    status: 409,
    message: "This person has not finished setting up their account yet.",
  },
  ROLE_NOT_ALLOWED: { status: 403, message: "You cannot give or change this role." },
} as const;

export function memberNotFound() {
  return new HTTPError({
    status: 404,
    statusText: "MEMBER_NOT_FOUND",
    message: "This person is not a member of the institution.",
  });
}

export function memberDenied(denial: MemberChangeDenial) {
  return new HTTPError({ ...denials[denial], statusText: denial });
}
