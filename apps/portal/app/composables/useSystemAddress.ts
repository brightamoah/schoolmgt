/** True on the owner console's address, where nothing of a school exists. */
export function useConsoleAddress() {
  return useState<boolean>("console-address", () => Boolean(useRequestEvent()?.context.console));
}

/** True on the system's own address, which belongs to no school: nobody can sign in there. */
export function useSystemAddress() {
  return useState<boolean>("system-address", () => Boolean(useRequestEvent()?.context.systemAddress));
}
