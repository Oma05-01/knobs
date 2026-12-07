
"use client";

import { useRef } from "react";
import type {
  CSSProperties,
  KeyboardEvent,
  PointerEvent,
} from "react";
import {
  clampRotaryValue,
  rotaryRatioToValue,
  rotaryValueToRatio,
  snapRotaryValue,
} from "../../engines/rotary-scale";

interface RotaryControlProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  formatter: (value: number) => string;
  onChange: (value: number) => void;
  helper?: string;
  size?: "small" | "large";
}

interface DragOrigin {
  pointerId: number;
  startY: number;
  startRatio: number;
}

export function RotaryControl({
  label,
  value,
  min,
  max,
  step,
  formatter,
  onChange,
  helper,
  size = "large",
}: RotaryControlProps) {
  const dragOrigin = useRef<DragOrigin | null>(null);

  const boundedValue = clampRotaryValue(value, min, max);
  const ratio = rotaryValueToRatio(boundedValue, min, max);
  const angle = -135 + ratio * 270;

  const style = {
    "--dial-angle": `${angle}deg`,
  } as CSSProperties;

  const commitRatio = (nextRatio: number) => {
    const raw = rotaryRatioToValue(nextRatio, min, max);
    onChange(snapRotaryValue(raw, min, max, step));
  };

  const onPointerDown = (event: PointerEvent<HTMLButtonElement>) => {
    const target = event.currentTarget;

    event.preventDefault();

    // Explicitly retain keyboard focus after pointer interaction.
    target.focus({ preventScroll: true });

    target.setPointerCapture(event.pointerId);

    dragOrigin.current = {
      pointerId: event.pointerId,
      startY: event.clientY,
      startRatio: ratio,
    };
  };

  const onPointerMove = (event: PointerEvent<HTMLButtonElement>) => {
    const origin = dragOrigin.current;

    if (!origin || origin.pointerId !== event.pointerId) return;

    const verticalTravel = origin.startY - event.clientY;

    commitRatio(origin.startRatio + verticalTravel / 320);
  };

  const finishDrag = (event: PointerEvent<HTMLButtonElement>) => {
    if (dragOrigin.current?.pointerId === event.pointerId) {
      dragOrigin.current = null;
    }
  };

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    let next: number | null = null;

    switch (event.key) {
      case "ArrowRight":
      case "ArrowUp":
        next = boundedValue + step;
        break;

      case "ArrowLeft":
      case "ArrowDown":
        next = boundedValue - step;
        break;

      case "PageUp":
        next = boundedValue + step * 10;
        break;

      case "PageDown":
        next = boundedValue - step * 10;
        break;

      case "Home":
        next = min;
        break;

      case "End":
        next = max;
        break;

      default:
        return;
    }

    event.preventDefault();

    // Home and End reach the exact boundaries.
    // Other keys follow the same detent snapping as pointer movement.
    const nextValue =
      event.key === "Home" || event.key === "End"
        ? next
        : snapRotaryValue(next, min, max, step);

    onChange(clampRotaryValue(nextValue, min, max));
  };

  const isOutsideRange = value < min || value > max;

  return (
    <div className={`rotary-unit rotary-${size}`}>
      <div className="rotary-heading">{label}</div>

      <button
        type="button"
        className="rotary-button"
        style={style}
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-orientation="vertical"
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={boundedValue}
        aria-valuetext={`${formatter(value)}${
          isOutsideRange ? " · outside the current range" : ""
        }`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        onLostPointerCapture={() => {
          dragOrigin.current = null;
        }}
        onKeyDown={onKeyDown}
      >
        <span className="dial-ticks" aria-hidden="true">
          {Array.from({ length: 17 }, (_, index) => (
            <i
              className={`dial-tick${
                index % 4 === 0 ? " dial-tick-major" : ""
              }`}
              key={index}
              style={
                {
                  "--tick-angle": `${-135 + index * 16.875}deg`,
                } as CSSProperties
              }
            />
          ))}
        </span>

        <span className="dial-pointer" aria-hidden="true" />

        <span className="dial-face">
          <span className="dial-value">{formatter(value)}</span>
          <span className="dial-min-max">
            {formatter(min)} <b>·</b> {formatter(max)}
          </span>
        </span>
      </button>

      {helper && <p className="rotary-helper">{helper}</p>}

      <span className="rotary-gesture">
        DRAG · ARROWS TO ADJUST · HOME / END FOR LIMITS
      </span>
    </div>
  );
}
