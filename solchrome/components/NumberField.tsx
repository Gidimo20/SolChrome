'use client';
import { useEffect, useState } from 'react';

// Keeps what is being typed to itself and reports a number only when the person is done,
// so half-typed or empty values never reach a scan.
export default function NumberField({ label, value, min, max, onCommit }: { label: string; value: number; min: number; max: number; onCommit: (value: number) => void }) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  const commit = () => {
    const next = text.trim() === '' || !Number.isFinite(Number(text)) ? value : Math.min(max, Math.max(min, Number(text)));
    setText(String(next));
    if (next !== value) onCommit(next);
  };
  return <label>{label}<input type="number" min={min} max={max} step="any" value={text}
    onChange={event => setText(event.target.value)} onBlur={commit} onKeyDown={event => { if (event.key === 'Enter') commit(); }} /></label>;
}
