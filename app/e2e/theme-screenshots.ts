import { mkdir } from "node:fs/promises";
import path from "node:path";
import { expect, type Locator, type Page } from "@playwright/test";
import { screenshotWithInter } from "./inter-font";

/** Saves `<name>-light.png` and `<name>-dark.png` of `target`, then returns to light. */
export async function screenshotInThemes(
  page: Page,
  target: Locator,
  directory: string,
  name: string,
): Promise<void> {
  await mkdir(directory, { recursive: true });
  for (const theme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: theme });
    await expect(page.locator("html")).toHaveAttribute(
      "data-theme",
      theme === "light" ? "lounge" : "lounge-night",
    );
    await screenshotWithInter(target, {
      path: path.join(directory, `${name}-${theme}.png`),
    });
  }
  await page.emulateMedia({ colorScheme: "light" });
}
