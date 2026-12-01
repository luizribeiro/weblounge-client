/** An Enter the keyboard repeats while it is held; a confirmation never answers it. */
export function isHeldEnter(event: KeyboardEvent): boolean {
  return event.key === "Enter" && event.repeat;
}
