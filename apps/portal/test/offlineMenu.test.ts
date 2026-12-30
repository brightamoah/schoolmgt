import { describe, expect, it } from "vitest";
import { offlineMenu } from "../app/utils/offlineMenu";

const OPEN = new Set(["/attendance", "/schedule", "/settings/offline"]);
const labels = { works: "Works offline", needsInternet: "Needs internet" };
const groups = [
  {
    key: "overview",
    label: "Overview",
    items: [
      { label: "Dashboard", to: "/dashboard" },
    ],
  },
  {
    key: "teaching",
    label: "Teaching",
    items: [
      {
        label: "Attendance",
        to: "/attendance",
        children: [
          { label: "Reports", to: "/attendance/reports" },
          { label: "Registers", to: "/attendance" },
        ],
      },
    ],
  },
  {
    key: "administration",
    label: "Administration",
    items: [
      {
        label: "Settings",
        to: "/settings",
        children: [
          { label: "Profile", to: "/settings" },
          { label: "Offline", to: "/settings/offline" },
        ],
      },
    ],
  },
];

describe("the menu without internet", () => {
  const [works, closed] = offlineMenu(groups, item => OPEN.has(String(item.to)), labels);

  it("puts only what opens at the top", () => {
    expect(works!.items.map(item => [item.label, item.to, item.children])).toEqual([
      ["Attendance", "/attendance", undefined],
      ["Offline", "/settings/offline", undefined],
    ]);
  });

  it("puts everything else at the bottom, greyed out and without a link", () => {
    expect(closed!.items[0]).toEqual({ label: "Dashboard", active: false, disabled: true });
    expect(closed!.items.slice(1).map(item => [item.label, item.to, item.children])).toEqual([
      [
        "Attendance",
        undefined,
        [
          { label: "Reports", active: false, disabled: true },
        ],
      ],
      [
        "Settings",
        undefined,
        [
          { label: "Profile", active: false, disabled: true },
        ],
      ],
    ]);
  });

  it("leaves out an empty part", () => {
    expect(offlineMenu(groups, () => false, labels).map(group => group.key)).toEqual(["offline-closed"]);
  });
});
