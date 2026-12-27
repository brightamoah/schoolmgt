export type IdCardOptions = {
  layout: "landscape" | "portrait";
  /** The side with the QR code. */
  back: boolean;
  birthDate: boolean;
  house: boolean;
  contact: boolean;
};

/** How this person prints ID cards; remembered in this browser. */
export function useIdCardOptions() {
  return useCookie<IdCardOptions>("athena_id_cards", {
    default: () => ({
      layout: "landscape",
      back: true,
      birthDate: true,
      house: true,
      contact: true,
    }),
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
  });
}
