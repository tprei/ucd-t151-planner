import { useEffect, useId, useRef } from "preact/hooks";

export type ConfirmPanelProps = {
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
};

export function ConfirmPanel({ message, confirmLabel, cancelLabel, onConfirm, onCancel }: ConfirmPanelProps) {
  const messageId = useId();
  const cancelButton = useRef<HTMLButtonElement>(null);
  useEffect(() => cancelButton.current?.focus(), []);
  return (
    <div
      class="confirm"
      role="group"
      aria-labelledby={messageId}
      onKeyDown={(event) => {
        if (event.key === "Escape") onCancel();
      }}
    >
      <p id={messageId}>{message}</p>
      <div>
        <button type="button" class="button button-primary" onClick={onConfirm}>
          {confirmLabel}
        </button>
        <button ref={cancelButton} type="button" class="button" onClick={onCancel}>
          {cancelLabel}
        </button>
      </div>
    </div>
  );
}
