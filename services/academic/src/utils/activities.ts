import type { Activity } from "@athena/contracts";
import type { listActivities } from "../queries/scheduling/activities";

type ActivityRowWithClass = Awaited<ReturnType<typeof listActivities>>[number];

/** Postgres `time` arrives as `HH:MM:SS`. */
export function clock(value: string): string {
  return value.slice(0, 5);
}

export function toActivity(row: ActivityRowWithClass): Activity {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    category: row.category,
    audience: row.audience,
    starts_on: row.startsOn,
    ends_on: row.endsOn,
    starts_at: row.startsAt && clock(row.startsAt),
    ends_at: row.endsAt && clock(row.endsAt),
    location: row.location,
    class_group_id: row.classGroupId,
    class_name: row.classGroup?.name ?? null,
    repeat_until: row.repeatUntil,
  };
}
