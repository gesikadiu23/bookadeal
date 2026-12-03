import { useEffect, useState } from "react";

/**
 * A number input that lets people clear and retype freely (keeps its own text),
 * while reporting a number upwards. Re-syncs when the value changes from outside, e.g. a slider.
 */
export function NumberField({
  id,
  value,
  onChange,
  min,
  max,
  step = 1,
  prefix,
  suffix,
  ariaLabel,
}: {
  id?: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  prefix?: string;
  suffix?: string;
  ariaLabel?: string;
}) {
  const [text, setText] = useState(String(value));

  useEffect(() => {
    setText((t) => (Number(t) === value && t !== "" ? t : String(value)));
  }, [value]);

  const input = (
    <input
      id={id}
      className="input"
      type="number"
      inputMode="decimal"
      min={min}
      max={max}
      step={step}
      value={text}
      aria-label={ariaLabel}
      onChange={(e) => {
        setText(e.target.value);
        const n = parseFloat(e.target.value);
        if (!Number.isNaN(n)) onChange(n);
      }}
      onBlur={() => {
        const n = parseFloat(text);
        if (Number.isNaN(n)) setText(String(value));
      }}
    />
  );

  if (!prefix && !suffix) return input;
  return (
    <div className={`input-affix${suffix ? " suffix" : ""}`}>
      <span>{prefix ?? suffix}</span>
      {input}
    </div>
  );
}
