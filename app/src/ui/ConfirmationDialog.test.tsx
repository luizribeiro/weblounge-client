import { fireEvent, render, screen } from "@solidjs/testing-library";
import { expect, it, vi } from "vitest";
import { ConfirmationDialog } from "./ConfirmationDialog";

function renderDialog(remember?: string, enterAnswer?: "confirm" | "cancel") {
  const onCancel = vi.fn();
  const onConfirm = vi.fn();
  render(() => (
    <ConfirmationDialog
      action="Upload"
      explanation="It receives your account name and password."
      label="Allow upload to files.elsewhere.test"
      message="Send your password to files.elsewhere.test?"
      onCancel={onCancel}
      onConfirm={onConfirm}
      {...(remember === undefined ? {} : { remember })}
      {...(enterAnswer === undefined ? {} : { enterAnswer })}
    />
  ));
  return { onCancel, onConfirm };
}

it("opens on Cancel and cancels on Enter when Enter must not confirm", () => {
  const { onCancel, onConfirm } = renderDialog(
    "Remember for this network",
    "cancel",
  );
  expect(document.activeElement).toBe(screen.getByText("Cancel"));

  fireEvent.keyDown(screen.getByRole("checkbox"), { key: "Enter" });
  fireEvent.keyDown(document.activeElement ?? document.body, {
    key: "Enter",
  });

  expect(onCancel).toHaveBeenCalledTimes(2);
  expect(onConfirm).not.toHaveBeenCalled();
});

it("shows its explanation and focuses its action", () => {
  renderDialog();
  expect(
    screen.getByText("It receives your account name and password."),
  ).toBeTruthy();
  expect(document.activeElement).toBe(screen.getByText("Upload"));
  expect(screen.queryByRole("checkbox")).toBeNull();
});

it("confirms on Enter as it opens, and cancels on Enter once Cancel has focus", () => {
  const { onCancel, onConfirm } = renderDialog();
  const enter = () =>
    fireEvent.keyDown(document.activeElement ?? document.body, {
      key: "Enter",
    });

  enter();
  expect(onConfirm.mock.calls).toEqual([[false]]);
  fireEvent.keyDown(document.activeElement ?? document.body, { key: "Tab" });
  enter();
  expect(onCancel).toHaveBeenCalledOnce();
  expect(onConfirm).toHaveBeenCalledOnce();
});

it("confirms on Enter from the remember checkbox and ignores a held Enter", () => {
  const { onConfirm } = renderDialog("Remember for this network");
  const checkbox = screen.getByRole("checkbox");
  fireEvent.click(checkbox);
  checkbox.focus();

  fireEvent.keyDown(checkbox, { key: "Enter", repeat: true });
  expect(onConfirm).not.toHaveBeenCalled();
  fireEvent.keyDown(checkbox, { key: "Enter" });
  expect(onConfirm.mock.calls).toEqual([[true]]);
});

it("passes the remember choice to onConfirm", () => {
  const { onConfirm } = renderDialog("Remember for this network");
  fireEvent.click(screen.getByText("Upload"));
  fireEvent.click(screen.getByLabelText("Remember for this network"));
  fireEvent.click(screen.getByText("Upload"));
  expect(onConfirm.mock.calls).toEqual([[false], [true]]);
});

it("keeps Tab inside the dialog, through the checkbox, both ways", () => {
  renderDialog("Remember for this network");
  const dialog = screen.getByRole("alertdialog");
  const order = [
    screen.getByText("Cancel"),
    screen.getByRole("checkbox"),
    screen.getByText("Upload"),
  ];
  for (const next of [order[0], order[1], order[2]]) {
    fireEvent.keyDown(document.activeElement ?? dialog, { key: "Tab" });
    expect(document.activeElement).toBe(next);
  }
  fireEvent.keyDown(document.activeElement ?? dialog, {
    key: "Tab",
    shiftKey: true,
  });
  expect(document.activeElement).toBe(order[1]);
});

it("cancels on Escape", () => {
  const { onCancel, onConfirm } = renderDialog();
  fireEvent.keyDown(screen.getByRole("alertdialog"), { key: "Escape" });
  expect(onCancel).toHaveBeenCalledOnce();
  expect(onConfirm).not.toHaveBeenCalled();
});
