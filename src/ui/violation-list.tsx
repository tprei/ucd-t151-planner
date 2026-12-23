import { Icon } from "./icons.tsx";
import type { ViolationView } from "./view-models.ts";

export type ViolationListProps = { violations: ViolationView[] };

export function ViolationList({ violations }: ViolationListProps) {
  if (violations.length === 0) return null;
  return (
    <ul class="violations">
      {violations.map((violation) => (
        <li key={violation.message} data-severity={violation.severity}>
          <Icon name={violation.severity === "error" ? "stop" : "alert"} />
          <p>
            <strong>{violation.severity === "error" ? "Rule broken." : "Check this."}</strong> {violation.message}
          </p>
        </li>
      ))}
    </ul>
  );
}
