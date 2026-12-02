import { useEffect, useRef } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { FLUID_CONFIG as C } from './fluid.config';
import { mountFluid } from './fluid-engine';
import './FluidBackground.css';

export interface FluidBackgroundProps {
  children?: ReactNode;
  className?: string;
  /** section fills its wrapper; viewport fills the browser window. */
  mode?: 'section' | 'viewport';
  interactive?: boolean;
  style?: CSSProperties;
}

export function FluidBackground({ children, className = '', mode = 'section', interactive = true, style }: FluidBackgroundProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!canvas.current) return;
    return mountFluid(canvas.current, interactive);
  }, [interactive]);
  const variables = {
    '--fluid-dark-bg': C.background,
    '--fluid-light-bg': C.lightBackground,
    '--fluid-opacity': C.opacity,
    '--fluid-overlay': C.overlayOpacity,
    '--fluid-color-a': C.colors[0],
    '--fluid-color-b': C.colors[1],
    ...style,
  } as CSSProperties;
  return (
    <div className={`ch-fluid ch-fluid--${mode} ${className}`} style={variables}>
      <div className="ch-fluid__background" aria-hidden="true">
        <canvas className="ch-fluid__canvas" ref={canvas} />
        <div className="ch-fluid__overlay" />
      </div>
      <div className="ch-fluid__content">{children}</div>
    </div>
  );
}
