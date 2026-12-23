import { Icon } from "./icons.tsx";

export type OnlineTagProps = { campusHoursPerWeek: number | null };

export function OnlineTag({ campusHoursPerWeek }: OnlineTagProps) {
  return (
    <span class="tag tag-online">
      <Icon name="laptop" />
      {campusHoursPerWeek === null ? "Online only" : "Online with fixed class times"}
    </span>
  );
}
