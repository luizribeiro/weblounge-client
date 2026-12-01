import { fireEvent, render, screen } from "@solidjs/testing-library";
import { expect, it, vi } from "vitest";
import type { BufferProjection } from "../../engine/protocol";
import {
  type CloseCurrentHost,
  createCloseCurrent,
} from "./create-close-current";

const lounge: BufferProjection = {
  id: 2,
  network_id: 7,
  sync_state: "synced",
  kind: "channel",
  title: "#lounge",
  draft_key: "test:#lounge",
  topic: null,
  unread: 0,
  mentions: 0,
};

function renderClose(leaveAccepted: boolean) {
  const host = {
    state: () => ({
      settingsOpen: false,
      switcherOpen: false,
      otherModalOpen: false,
      buffer: lounge,
      leave: {
        id: "command.part",
        title: "Leave channel",
        command: {
          name: "part",
          aliases: [],
          arguments: [],
          usage: "cmd.part.usage",
          description: "cmd.part.description",
          requirements: [],
          permission: "anyone",
          surfaces: ["channel_menu"],
          confirm: "menu",
          confirmation_prompt: "cmd.part.confirmation_prompt",
          confirmation_action: "cmd.part.confirmation_action",
          secret_arguments: false,
        },
      },
    }),
    closeSettings: vi.fn(),
    closeSwitcher: vi.fn(),
    closeDirect: vi.fn(() => Promise.resolve(true)),
    leave: vi.fn(() => Promise.resolve(leaveAccepted)),
    rowAfter: vi.fn(() => 3),
    showBuffer: vi.fn(),
    focusComposer: vi.fn(),
  } satisfies CloseCurrentHost;
  const composer = document.createElement("textarea");
  document.body.append(composer);
  composer.focus();
  const close = createCloseCurrent(host);
  render(() => close.confirmation());
  close.run();
  return { host, composer };
}

it("opens the row below once the server accepts the leave", async () => {
  const { host } = renderClose(true);

  fireEvent.click(screen.getByRole("button", { name: "Leave" }));

  expect(host.leave).toHaveBeenCalledWith(lounge);
  await vi.waitFor(() => expect(host.showBuffer).toHaveBeenCalledWith(3));
  expect(host.focusComposer).toHaveBeenCalled();
  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
});

it("stays on the channel when the leave is refused", async () => {
  const { host, composer } = renderClose(false);

  fireEvent.click(screen.getByRole("button", { name: "Leave" }));

  await vi.waitFor(() => expect(composer).toHaveFocus());
  expect(host.showBuffer).not.toHaveBeenCalled();
});

it("leaves on Enter as soon as the confirm opens", async () => {
  const { host } = renderClose(true);

  fireEvent.keyDown(document.activeElement ?? document.body, { key: "Enter" });

  expect(host.leave).toHaveBeenCalledWith(lounge);
  await vi.waitFor(() => expect(host.showBuffer).toHaveBeenCalledWith(3));
});

it("keeps the channel and the focus on Escape", async () => {
  const { host, composer } = renderClose(true);

  fireEvent.keyDown(document.activeElement ?? document.body, {
    key: "Escape",
  });

  await vi.waitFor(() => expect(composer).toHaveFocus());
  expect(host.leave).not.toHaveBeenCalled();
  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
});

it("returns focus where it was when the leave is cancelled", async () => {
  const { host, composer } = renderClose(true);

  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

  await vi.waitFor(() => expect(composer).toHaveFocus());
  expect(host.leave).not.toHaveBeenCalled();
});
