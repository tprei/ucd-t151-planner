import { Icon, type IconName } from "./icons.tsx";
import type { MeetingFlexibility } from "./view-models.ts";

export const FLEXIBILITIES = [
  { value: "fixed", label: "Fixed" },
  { value: "movable", label: "Movable" },
  { value: "optional", label: "Optional" },
] as const satisfies readonly { value: MeetingFlexibility; label: string }[];

const FLEXIBILITY_LABEL: Readonly<Record<MeetingFlexibility, string>> = {
  fixed: "Fixed",
  movable: "Movable",
  optional: "Optional",
};

const FLEXIBILITY_ICON: Readonly<Record<MeetingFlexibility, IconName>> = {
  fixed: "pin",
  movable: "move",
  optional: "optional",
};

const FLEXIBILITY_ORDER: Readonly<Record<MeetingFlexibility, number>> = { fixed: 0, movable: 1, optional: 2 };

export function compareFlexibility(a: MeetingFlexibility, b: MeetingFlexibility): number {
  return FLEXIBILITY_ORDER[a] - FLEXIBILITY_ORDER[b];
}

export function FlexibilityTag({ flexibility }: { flexibility: MeetingFlexibility }) {
  return (
    <span class="flexibility" data-flexibility={flexibility}>
      <Icon name={FLEXIBILITY_ICON[flexibility]} />
      {FLEXIBILITY_LABEL[flexibility]}
    </span>
  );
}
