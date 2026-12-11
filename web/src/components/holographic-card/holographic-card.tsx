import { type CSSProperties, type PointerEvent, useRef } from "react";
import { HOLOGRAFIC_CARD_CONFIG as C } from "./holographic-card.config";
import "./holographic-card.styles.css";

const HOLOGRAPHIC_COLORS = {
  cyan: "#58e6eb",
  blue: "#6689ff",
  purple: "#a879ff",
  pink: "#f487cf",
  gold: "#f1d69a",
  green: "#77c7ac",
} as const;

const MAX_TILT = 10;
export interface HolographicCardProps {
  title?: string;
  subtitle?: string;
  memberId?: string;
  edition?: string;
  className?: string;
}

export function HolographicCard({
  title = "CarecaHub",
  subtitle = "Build together.",
  edition = "2026",
  className = "",
}: HolographicCardProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const touchRevealed = useRef(false);

  const variables = {
    "--holographic-card-background": C.background,
    "--holographic-card-light-bg": C.lightBackground,
    "--holographic-card-light-border": C.lightBorder,
    "--ch-cyan": HOLOGRAPHIC_COLORS.cyan,
    "--ch-blue": HOLOGRAPHIC_COLORS.blue,
    "--ch-purple": HOLOGRAPHIC_COLORS.purple,
    "--ch-pink": HOLOGRAPHIC_COLORS.pink,
    "--ch-gold": HOLOGRAPHIC_COLORS.gold,
    "--ch-green": HOLOGRAPHIC_COLORS.green,
  } as CSSProperties;

  function reset() {
    const root = rootRef.current;
    if (!root) return;
    touchRevealed.current = false;
    root.dataset.active = "false";
    root.style.setProperty("--ch-x", "50%");
    root.style.setProperty("--ch-y", "50%");
    root.style.setProperty("--ch-rx", "0deg");
    root.style.setProperty("--ch-ry", "0deg");
    root.style.setProperty("--ch-angle", "135deg");
  }

  function updatePointer(event: PointerEvent<HTMLDivElement>) {
    const root = rootRef.current;
    if (!root || (event.pointerType === "touch" && !touchRevealed.current))
      return;
    const rect = root.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const clamp = (n: number) => Math.max(0, Math.min(1, n));
    const x = clamp((event.clientX - rect.left) / rect.width);
    const y = clamp((event.clientY - rect.top) / rect.height);
    root.style.setProperty("--ch-x", `${x * 100}%`);
    root.style.setProperty("--ch-y", `${y * 100}%`);
    root.style.setProperty("--ch-rx", `${(0.5 - y) * MAX_TILT * 2}deg`);
    root.style.setProperty("--ch-ry", `${(x - 0.5) * MAX_TILT * 2}deg`);
    root.style.setProperty("--ch-angle", `${135 + (x - y) * 120}deg`);
    root.dataset.active = "true";
  }

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== "touch") return;
    if (touchRevealed.current) {
      reset();
      return;
    }
    touchRevealed.current = true;
    updatePointer(event);
  }

  return (
    <div
      className={`ch-holo ${className}`.trim()}
      ref={rootRef}
      style={variables}
      data-active="false"
      tabIndex={0}
      role="group"
      aria-label={`${title} — ${subtitle}`}
      onPointerEnter={updatePointer}
      onPointerMove={updatePointer}
      onPointerLeave={(event) => {
        if (event.pointerType !== "touch") reset();
      }}
      onPointerDown={handlePointerDown}
      onPointerCancel={reset}
      onBlur={reset}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          reset();
          event.currentTarget.blur();
        }
      }}
    >
      <div className="ch-holo__card">
        <div className="ch-holo__foil" aria-hidden="true" />
        <div className="ch-holo__sheen" aria-hidden="true" />
        <div className="ch-holo__grain" aria-hidden="true" />
        <div className="ch-holo__content">
          <header className="ch-holo__header">
            <span className="ch-holo__wordmark">
              carecahub<span>.</span>
            </span>
            <span className="ch-holo__cross" aria-hidden="true">
              +
            </span>
          </header>
          <div className="ch-holo__emblem" aria-hidden="true">
            <div className="ch-holo__logo-fill" />
            <div className="ch-holo__logo-lines" />
            <div className="ch-holo__logo-outline" />
          </div>
          <div className="ch-holo__copy">
            <span className="ch-holo__title">{title}</span>
            <span className="ch-holo__subtitle">{subtitle}</span>
          </div>
          <footer className="ch-holo__footer">
            <span>INATEL</span>
            <span>{edition}</span>
          </footer>
        </div>
      </div>
    </div>
  );
}
