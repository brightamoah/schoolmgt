/** True on the system's own address, which belongs to no school: nobody can sign in there. */
export function useSystemAddress() {
  return useState<boolean>("system-address", () => Boolean(useRequestEvent()?.context.systemAddress));
}
