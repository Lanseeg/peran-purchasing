import { Display } from "./Personal";
import { useContext, useLayoutEffect, useRef, useState } from "react";

export function Amount({ cents, format }: { cents: number; format: (n: number) => string }) {
  return <AnimatedNumber value={cents} format={format}/>;
}

export function AnimatedNumber({value,format,position}:{value:number;format:(n:number)=>string;position?:{current:number}}){
  const { animations } = useContext(Display);
  const [shown, show] = useState(value);
  const local = useRef(0);
  const current=position??local;
  useLayoutEffect(() => {
    const start = current.current;
    if (start === value) {show(value);return;}
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const then = performance.now();
    let frame: number;
    function tick(now: number) {
      const t = !animations || reduced.matches ? 1 : Math.max(0, Math.min(1, (now - then) / 500));
      current.current = t===1 ? value : value + (start - value) * (1 - t) ** 3;
      show(current.current);
      if (t < 1) frame = requestAnimationFrame(tick);
    }
    tick(then);
    return () => cancelAnimationFrame(frame);
  }, [value, animations,current]);
  return <span className="animated-value">
    <span aria-hidden="true">{format(shown)}</span>
    <span className="exact-value">{format(value)}</span>
  </span>;
}

const colors = ["#f58036", "#40b6b4", "#8d91ec", "#edbd5b", "#cc6998", "#92979b"];

export function Shares({ rows, title, other, missing, visit, locale }: {
  rows: [string | null, number][];
  title: string;
  other: string;
  missing: string;
  visit: (name: string | null) => void;
  locale: string;
}) {
  const { chart } = useContext(Display);
  const total = rows.reduce((sum, [, n]) => sum + n, 0);
  if (!total) return null;
  const slices = rows.length > 6 ? rows.slice(0, 5) : rows.slice();
  if (rows.length > 6) slices.push([other, rows.slice(5).reduce((s, [, n]) => s + n, 0)]);
  const euros = new Intl.NumberFormat(locale,{style:"currency",currency:"EUR",minimumFractionDigits:0});
  const percent = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 1 });
  let offset = 0;
  const arcs = slices.map(([name, value], i) => {
    const share = value / total;
    const arc = { name, share, offset, color: colors[i], grouped: rows.length > 6 && i === 5 };
    offset += share;
    return arc;
  });
  return <section className="shares" aria-label={title}>
    <h3>{title}</h3>
    <svg viewBox="0 0 100 100" aria-hidden="true">
      {arcs.map(({ color, offset, share }, i) => (
        <circle key={i} cx="50" cy="50" r="36" fill="none" stroke={color}
          strokeWidth="23" pathLength="100" transform="rotate(-90 50 50)"
          strokeDasharray={share * 100 + " 100"} strokeDashoffset={-offset * 100} />
      ))}
    </svg>
    <div>{arcs.map(({ name, color, share, grouped }, i) => (
      <button key={i} disabled={grouped} onClick={() => visit(name)}>
        <i style={{ background: color }} />
        <span>{name ?? missing}</span><strong>{chart === "amount" ? euros.format(slices[i][1] / 100) : percent.format(share)}</strong>
      </button>
    ))}</div>
  </section>;
}
