import type { User } from "#auth-utils";

/** What pages know about the signed-in person, kept (encrypted) so they also open without internet. */
export type SessionUser = User;

/** Holds who signed out without internet, so their session is ended once the server can be reached. */
export const SIGN_OUT_LATER = "athena-sign-out";
