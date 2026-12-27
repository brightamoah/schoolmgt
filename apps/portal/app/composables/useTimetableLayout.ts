/** `columns`: a day per column. `rows`: a day per row, with the periods across the top. */
export type TimetableLayout = "columns" | "rows";

/** Which way round this person reads timetables; remembered in this browser for every timetable. */
export function useTimetableLayout() {
  return useCookie<TimetableLayout>("athena_timetable", {
    default: () => "columns",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
  });
}
