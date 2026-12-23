export type TimeRangeValue = { start: string; end: string };

export type TimeRangeProps = {
  value: TimeRangeValue;
  errorId: string | undefined;
  onChange: (value: TimeRangeValue) => void;
  onEndFocus?: () => void;
};

export function timeOrderError({ start, end }: TimeRangeValue): string | null {
  if (start === "" || end === "" || start < end) return null;
  return "The end must be later than the start.";
}

export function TimeRange({ value, errorId, onChange, onEndFocus }: TimeRangeProps) {
  const invalid = errorId !== undefined;
  return (
    <div class="time-range">
      <label>
        <span>From</span>
        <input
          type="time"
          value={value.start}
          aria-invalid={invalid}
          aria-describedby={errorId}
          onInput={(event) => onChange({ ...value, start: event.currentTarget.value })}
        />
      </label>
      <label>
        <span>To</span>
        <input
          type="time"
          value={value.end}
          aria-invalid={invalid}
          aria-describedby={errorId}
          onInput={(event) => onChange({ ...value, end: event.currentTarget.value })}
          onFocus={onEndFocus}
        />
      </label>
    </div>
  );
}
