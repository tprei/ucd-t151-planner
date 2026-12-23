import type { ComponentChildren } from "preact";
import { useId } from "preact/hooks";
import { formatDateRange } from "./format.ts";
import type { CapstoneRoute, CapstoneRouteView, CapstoneView, GpaFigure, Grade, PlannerActions } from "./view-models.ts";

const GRADES = [
  "A+",
  "A",
  "A-",
  "B+",
  "B",
  "B-",
  "C+",
  "C",
  "C-",
  "D+",
  "D",
  "D-",
] as const satisfies readonly Grade[];

const LOWEST_POINT = 2;
const HIGHEST_POINT = 4.2;

type GradeRow = CapstoneView["grades"][number];

export type CapstoneScreenProps = {
  capstone: CapstoneView;
  actions: Pick<PlannerActions, "setCapstone" | "setGrade">;
};

export function CapstoneScreen({ capstone, actions }: CapstoneScreenProps) {
  const { dissertationEntry, award } = capstone;
  return (
    <div class="screen">
      <header class="screen-head">
        <h1 id="screen-title" tabIndex={-1}>
          Capstone
        </h1>
        <p class="screen-intro">
          The final project, worth 30 credits, from {formatDateRange(capstone.timing)}. Choose one of three routes.
        </p>
      </header>
      <RouteChoice routes={capstone.routes} selected={capstone.selected} onSelect={actions.setCapstone} />
      <section class="grades" aria-labelledby="grades-title">
        <div class="section-head">
          <h2 id="grades-title">Grades</h2>
          <p>GPA is your average grade, weighted by credits. The highest grade, A+, counts as 4.2.</p>
        </div>
        <div class="gpa-panels">
          <GpaPanel title="Year 1 GPA" figure={dissertationEntry} status="target">
            To enter the dissertation route, aim for {dissertationEntry.target.toFixed(2)}. Programme directors can
            waive this target.
          </GpaPanel>
          <GpaPanel title="Award GPA" figure={award} status="unconfirmed">
            First Class Honours needs {award.target.toFixed(2)} or above. UCD has not confirmed which years count for
            this course, so this figure uses every graded module.
          </GpaPanel>
        </div>
        <GradeList rows={capstone.grades} onChange={actions.setGrade} />
      </section>
    </div>
  );
}

type RouteChoiceProps = {
  routes: CapstoneRouteView[];
  selected: CapstoneRoute;
  onSelect: (route: CapstoneRoute) => void;
};

function RouteChoice({ routes, selected, onSelect }: RouteChoiceProps) {
  const name = useId();
  return (
    <fieldset class="routes">
      <legend class="sr-only">Capstone route</legend>
      <div class="routes-head" aria-hidden="true">
        <span>Route</span>
        <span>Hours</span>
        <span>Fixed time</span>
        <span>Grading</span>
        <span>What you need</span>
      </div>
      {routes.map((route) => (
        <label key={route.route} class="route">
          <input
            type="radio"
            name={name}
            checked={selected === route.route}
            aria-labelledby={`${name}-${route.route}`}
            aria-describedby={`${name}-${route.route}-facts`}
            onChange={() => onSelect(route.route)}
          />
          <span class="route-name">
            <span id={`${name}-${route.route}`}>{route.title}</span>
            <span class="route-code">{route.code}</span>
          </span>
          <span class="route-facts" id={`${name}-${route.route}-facts`}>
            <RouteFact label="Hours">
              {route.effortHours === null ? "Not stated by UCD" : `${route.effortHours} h`}
            </RouteFact>
            <RouteFact label="Fixed time">{route.fixedTime}</RouteFact>
            <RouteFact label="Grading">
              {route.grading === "graded" ? "Graded" : "Pass or fail, not in your GPA"}
            </RouteFact>
            <RouteFact label="What you need">{route.requirement}</RouteFact>
          </span>
        </label>
      ))}
      <label class="route">
        <input
          type="radio"
          name={name}
          checked={selected === "undecided"}
          onChange={() => onSelect("undecided")}
        />
        <span class="route-name">Not decided yet</span>
      </label>
    </fieldset>
  );
}

function RouteFact({ label, children }: { label: string; children: ComponentChildren }) {
  return (
    <span class="route-fact">
      <span class="route-fact-label">{label}: </span>
      <span>{children}</span>
    </span>
  );
}

type GpaPanelProps = {
  title: string;
  figure: GpaFigure;
  status: "target" | "unconfirmed";
  children: ComponentChildren;
};

function GpaPanel({ title, figure, status, children }: GpaPanelProps) {
  const { value, target, gradedCredits, totalCredits } = figure;
  return (
    <section class="gpa" data-status={status}>
      <div class="gpa-title">
        <h3>{title}</h3>
        {status === "unconfirmed" && <span class="tag tag-unknown">Not confirmed</span>}
      </div>
      {value === null ? (
        <p class="gpa-none">No grades yet</p>
      ) : (
        <p class="gpa-value">
          <strong>{value.toFixed(2)}</strong>
          <span>{distanceText(value, target)}</span>
        </p>
      )}
      <GpaScale value={value} target={target} />
      {value !== null && gradedCredits < totalCredits && (
        <p class="gpa-basis">
          From {gradedCredits} of {totalCredits} credits so far.
        </p>
      )}
      <p class="gpa-note">{children}</p>
    </section>
  );
}

function distanceText(value: number, target: number): string {
  const distance = Math.abs(value - target).toFixed(2);
  if (distance === "0.00") return `exactly ${target.toFixed(2)}`;
  return value > target ? `${distance} above ${target.toFixed(2)}` : `${distance} below ${target.toFixed(2)}`;
}

function GpaScale({ value, target }: { value: number | null; target: number }) {
  const position = (points: number): string => {
    const share = (points - LOWEST_POINT) / (HIGHEST_POINT - LOWEST_POINT);
    return `${Math.max(0, Math.min(1, share)) * 100}%`;
  };
  return (
    <div class="gpa-scale" aria-hidden="true">
      <div class="gpa-track">
        {value !== null && <span class="gpa-fill" style={{ inlineSize: position(value) }} />}
        <span class="gpa-target" style={{ insetInlineStart: position(target) }}>
          {target.toFixed(2)}
        </span>
      </div>
      <div class="gpa-ends">
        <span>D- {LOWEST_POINT.toFixed(1)}</span>
        <span>A+ {HIGHEST_POINT.toFixed(1)}</span>
      </div>
    </div>
  );
}

function groupByTerm(rows: GradeRow[]): { term: string; rows: GradeRow[] }[] {
  const groups: { term: string; rows: GradeRow[] }[] = [];
  for (const row of rows) {
    const last = groups.at(-1);
    if (last?.term === row.term) last.rows.push(row);
    else groups.push({ term: row.term, rows: [row] });
  }
  return groups;
}

function GradeList({ rows, onChange }: { rows: GradeRow[]; onChange: PlannerActions["setGrade"] }) {
  if (rows.length === 0) return <p class="grade-empty">Add modules to your plan first. Their grades go here.</p>;
  return (
    <div class="grade-list">
      {groupByTerm(rows).map((group) => (
        <section key={group.term} class="grade-term">
          <h3>{group.term}</h3>
          {group.rows.map((row) => (
            <label key={row.code} class="grade-row">
              <span class="grade-name">
                {row.title}
                <span>
                  {row.code}, {row.credits} credits
                </span>
              </span>
              <select
                value={row.grade ?? ""}
                onChange={(event) => {
                  const chosen = event.currentTarget.value;
                  onChange(row.code, GRADES.find((grade) => grade === chosen) ?? null);
                }}
              >
                <option value="">No grade</option>
                {GRADES.map((grade) => (
                  <option key={grade} value={grade}>
                    {grade}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </section>
      ))}
    </div>
  );
}
