import type { NavigationMenuItem } from "@nuxt/ui";

export interface MenuGroup {
  key: string;
  label: string;
  items: NavigationMenuItem[];
}

/** An entry that is shown, but cannot be opened. */
export function closedLink<T extends NavigationMenuItem>(item: T): NavigationMenuItem {
  const { to: _to, children: _children, defaultOpen: _open, ...rest } = item;
  return { ...rest, active: false, disabled: true };
}

/** The menu without internet: only what opens from this device at the top, everything else greyed out below. */
export function offlineMenu(
  groups: MenuGroup[],
  opens: (item: NavigationMenuItem) => boolean,
  labels: { works: string; needsInternet: string },
): MenuGroup[] {
  const works: NavigationMenuItem[] = [];
  const closed: NavigationMenuItem[] = [];
  for (const item of groups.flatMap(group => group.items)) {
    const children = item.children ?? [];
    const usable = children.filter(opens);
    const others = children.filter(child => !opens(child));
    if (opens(item)) {
      const { children: _children, ...rest } = item;
      works.push(usable.length > 1
        ? { ...rest, defaultOpen: true, children: usable }
        : rest);
    }
    else {
      works.push(...usable);
    }
    if (children.length === 0 && !opens(item)) {
      closed.push(closedLink(item));
    }
    // Still opens and closes, so people can see what is in it.
    else if (others.length > 0) {
      closed.push({
        ...closedLink(item),
        disabled: false,
        defaultOpen: false,
        class: "opacity-75",
        children: others.map(closedLink),
      });
    }
  }
  return [
    { key: "offline-works", label: labels.works, items: works },
    { key: "offline-closed", label: labels.needsInternet, items: closed },
  ].filter(group => group.items.length > 0);
}
