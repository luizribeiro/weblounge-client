import { expect, it } from "vitest";
import { installPlatformEnvironment } from "./environment";
import { focusUnlessTouch } from "./focus-unless-touch";

function fields() {
  const composer = document.createElement("textarea");
  const action = document.createElement("button");
  document.body.append(composer, action);
  composer.focus();
  return { composer, action };
}

it("focuses the target once the current update has run", async () => {
  const { composer, action } = fields();

  focusUnlessTouch(() => action);

  expect(composer).toHaveFocus();
  await Promise.resolve();
  expect(action).toHaveFocus();
});

it("leaves focus where it is on touch", async () => {
  const touch = installPlatformEnvironment(document.body, window, {
    target: "tauri-mobile",
  });
  const { composer, action } = fields();

  focusUnlessTouch(() => action);

  await Promise.resolve();
  expect(composer).toHaveFocus();
  touch.dispose();
});
