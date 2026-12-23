import { useEffect, useRef, useState } from "preact/hooks";
import { ConfirmPanel } from "./confirm-panel.tsx";
import { Icon } from "./icons.tsx";
import type { PlannerActions } from "./view-models.ts";

type LinkKind = "plan" | "private";
type CopyState = { link: LinkKind; result: "copied" | "failed" } | null;

const COPIED_FOR_MS = 3000;

const COPIED_TEXT: Readonly<Record<LinkKind, string>> = {
  plan: "Plan link copied",
  private: "Private link copied",
};

export type PlanToolbarProps = {
  isEdited: boolean;
  actions: Pick<PlannerActions, "copyLink" | "copyPrivateLink" | "resetPlan">;
};

export function PlanToolbar({ isEdited, actions }: PlanToolbarProps) {
  const [copyState, setCopyState] = useState<CopyState>(null);
  const [asking, setAsking] = useState<"private-link" | "reset" | null>(null);
  const privateButton = useRef<HTMLButtonElement>(null);
  const resetButton = useRef<HTMLButtonElement>(null);
  const copied = copyState?.result === "copied" ? copyState.link : null;
  const failed = copyState?.result === "failed";

  useEffect(() => {
    if (copied === null) return;
    const timer = setTimeout(() => setCopyState(null), COPIED_FOR_MS);
    return () => clearTimeout(timer);
  }, [copyState]);

  const copy = (link: LinkKind): void => {
    setAsking(null);
    const copying = link === "plan" ? actions.copyLink() : actions.copyPrivateLink();
    copying.then(
      () => setCopyState({ link, result: "copied" }),
      () => setCopyState({ link, result: "failed" }),
    );
  };

  const ask = (question: "private-link" | "reset"): void => {
    setCopyState(null);
    setAsking(asking === question ? null : question);
  };

  return (
    <div class="toolbar">
      <div class="toolbar-buttons">
        <button type="button" class="button toolbar-plan-link" onClick={() => copy("plan")}>
          <Icon name={copied === "plan" ? "check" : "link"} />
          {copied === "plan" ? "Link copied" : "Copy plan link"}
        </button>
        <button
          ref={privateButton}
          type="button"
          class="button toolbar-private-link"
          aria-expanded={asking === "private-link"}
          onClick={() => ask("private-link")}
        >
          <Icon name={copied === "private" ? "check" : "lock"} />
          {copied === "private" ? "Link copied" : "Copy private link"}
        </button>
        {isEdited && (
          <button
            ref={resetButton}
            type="button"
            class="button"
            aria-expanded={asking === "reset"}
            onClick={() => ask("reset")}
          >
            <Icon name="reset" />
            Reset
          </button>
        )}
      </div>
      <p class={failed ? "toolbar-message toolbar-failed" : "sr-only"} role="status">
        {copied !== null && COPIED_TEXT[copied]}
        {failed && (
          <>
            <Icon name="alert" />
            The link was not copied. Allow this page to use the clipboard, then try again.
          </>
        )}
      </p>
      {asking === "private-link" && (
        <div class="toolbar-message">
          <ConfirmPanel
            message="This link also holds your meetings, grades and settings. Anyone who has it can read them. Use it only on your own devices."
            confirmLabel="Copy link with my data"
            cancelLabel="Cancel"
            onConfirm={() => {
              copy("private");
              privateButton.current?.focus();
            }}
            onCancel={() => {
              setAsking(null);
              privateButton.current?.focus();
            }}
          />
        </div>
      )}
      {asking === "reset" && isEdited && (
        <div class="toolbar-message">
          <ConfirmPanel
            message="Go back to the starting plan? You will lose your module changes."
            confirmLabel="Reset plan"
            cancelLabel="Keep my plan"
            onConfirm={() => {
              setAsking(null);
              actions.resetPlan();
              document.getElementById("screen-title")?.focus({ preventScroll: true });
            }}
            onCancel={() => {
              setAsking(null);
              resetButton.current?.focus();
            }}
          />
        </div>
      )}
    </div>
  );
}
