import type { ActionEntry } from "../../actions/action-registry";
import { t, translate } from "../../strings";
import { ConfirmationDialog } from "../../ui/ConfirmationDialog";

interface ActionConfirmationProps {
  readonly entry: ActionEntry;
  readonly title: string;
  readonly onCancel: () => void;
  readonly onConfirm: () => void;
}

export function ActionConfirmation(props: ActionConfirmationProps) {
  const prompt = () =>
    translate(props.entry.command?.confirmation_prompt ?? "", {
      text: props.title,
    });
  return (
    <ConfirmationDialog
      explanation={t("sidebar.leave_explanation")}
      action={translate(props.entry.command?.confirmation_action ?? "")}
      label={prompt()}
      message={prompt()}
      onCancel={props.onCancel}
      onConfirm={props.onConfirm}
    />
  );
}
