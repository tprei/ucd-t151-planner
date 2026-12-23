import type { ComponentChildren } from "preact";
import type { CapView, PlanView } from "./view-models.ts";

const CREDITS_PER_BLOCK = 5;

export type CreditLimitsProps = { caps: PlanView["caps"] };

export function CreditLimits({ caps }: CreditLimitsProps) {
  const { taught, lowLevel, nonComp } = caps;
  const taughtGap = taught.limit - taught.used;
  return (
    <section class="credits" aria-labelledby="credits-title">
      <h2 id="credits-title">Credits</h2>
      <CreditRow
        label="Taught modules"
        amount={`${taught.used} of ${taught.limit}`}
        cap={taught}
        problem={taughtGap > 0 ? `${taughtGap} still to add` : overLimit(taught)}
      />
      <CreditRow
        label="Level 3 or below"
        amount={`${lowLevel.used} of max ${lowLevel.limit}`}
        cap={lowLevel}
        problem={overLimit(lowLevel)}
      >
        Bachelor's level. The first digit of a code is its level.
      </CreditRow>
      <CreditRow
        label="Not Computer Science"
        amount={`${nonComp.used} of max ${nonComp.limit}`}
        cap={nonComp}
        problem={overLimit(nonComp)}
      >
        Also called non-COMP: the code starts with other letters, such as STAT for Statistics.
      </CreditRow>
    </section>
  );
}

function overLimit({ used, limit }: CapView): string | null {
  return used > limit ? `${used - limit} too many` : null;
}

type CreditRowProps = {
  label: string;
  amount: string;
  cap: CapView;
  problem: string | null;
  children?: ComponentChildren;
};

function CreditRow({ label, amount, cap, problem, children }: CreditRowProps) {
  const blocks = Math.ceil(Math.max(cap.used, cap.limit) / CREDITS_PER_BLOCK);
  return (
    <div class="credit-row">
      <h3>{label}</h3>
      <p class="credit-amount">{amount}</p>
      <div class="credit-blocks" aria-hidden="true">
        {Array.from({ length: blocks }, (_, index) => (
          <span key={index} data-state={blockState(index * CREDITS_PER_BLOCK, cap)} />
        ))}
      </div>
      {problem !== null && <p class="credit-problem">{problem}</p>}
      {children !== undefined && <p class="credit-note">{children}</p>}
    </div>
  );
}

function blockState(creditsBefore: number, { used, limit }: CapView): "used" | "free" | "over" {
  if (creditsBefore >= used) return "free";
  return creditsBefore >= limit ? "over" : "used";
}
