import { expect, type Locator, type Page } from "@playwright/test";
import { escapeRegex } from "./sidebar-rows";

/** A phone chat row's button, named by its title and then its badge or mark. */
export function rowFor(page: Page, title: string): Locator {
  return page.getByRole("button", {
    name: new RegExp(`^${escapeRegex(title)}(?:,|$)`, "u"),
  });
}

/** The row's wrapper, which owns its swipe and holds its actions. */
export function wrapperFor(row: Locator): Locator {
  return row.locator("..");
}

/** A touch pointer event `leftDistance` px left of the row's right edge. */
export async function pointer(
  wrapper: Locator,
  type: "pointerdown" | "pointermove" | "pointerup",
  leftDistance: number,
  timeStamp: number,
  verticalDistance = 0,
): Promise<void> {
  await wrapper.evaluate(
    (element, init) => {
      const rect = element.getBoundingClientRect();
      const event = new PointerEvent(init.type, {
        bubbles: true,
        button: 0,
        cancelable: true,
        clientX: rect.right - 12 - init.leftDistance,
        clientY: rect.top + rect.height / 2 + init.verticalDistance,
        isPrimary: true,
        pointerId: 31,
        pointerType: "touch",
      });
      Object.defineProperty(event, "timeStamp", { value: init.timeStamp });
      element.dispatchEvent(event);
    },
    { leftDistance, timeStamp, type, verticalDistance },
  );
}

export async function tapAction(
  page: Page,
  wrapper: Locator,
  name: string,
): Promise<void> {
  const box = await wrapper
    .getByRole("button", { name, exact: true })
    .boundingBox();
  if (box === null) throw new Error(`${name} action has no box`);
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
}

/** Holds a finger on the row until its action sheet opens. */
export async function longPress(
  page: Page,
  wrapper: Locator,
  title: string,
): Promise<Locator> {
  await pointer(wrapper, "pointerdown", 0, 3_000);
  const sheet = page.getByRole("dialog", { name: `Actions for ${title}` });
  await expect(sheet).toBeVisible();
  return sheet;
}

export async function expectOffset(
  wrapper: Locator,
  expected: number,
): Promise<void> {
  await expect
    .poll(() =>
      wrapper
        .locator("[data-buffer-id]")
        .evaluate(
          (element) => new DOMMatrix(getComputedStyle(element).transform).m41,
        ),
    )
    .toBe(expected);
}

/** Open means slid by exactly the width of the actions the row reveals. */
export async function expectRevealed(wrapper: Locator): Promise<void> {
  const actions = await wrapper
    .locator("[data-mobile-row-actions]")
    .evaluate((element) => element.getBoundingClientRect().width);
  await expectOffset(wrapper, -actions);
}
