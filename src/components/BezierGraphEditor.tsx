import React, { useRef, useState } from 'react';
import { CubicBezierCurve, EasingPresetId, Language } from '../types/editor';
import { EASING_PRESETS, evaluateCubicBezier } from '../utils/easing';

interface BezierGraphEditorProps {
  lang: Language;
  curve: CubicBezierCurve;
  onChange: (curve: CubicBezierCurve) => void;
}

export const BezierGraphEditor: React.FC<BezierGraphEditorProps> = ({
  lang,
  curve,
  onChange,
}) => {
  const svgRef = useRef<SVGSVGElement>(null);
  const [dragging, setDragging] = useState<'p1' | 'p2' | null>(null);

  const size = 220;
  const pad = 28;
  const plotW = size - pad * 2;
  const yMin = -0.3;
  const yMax = 1.3;

  const toSvgX = (nx: number) => pad + nx * plotW;
  const toSvgY = (ny: number) => {
    const norm = (ny - yMin) / (yMax - yMin);
    return size - pad - norm * plotW;
  };

  const fromSvg = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { x: 0.5, y: 0.5 };
    const rect = svg.getBoundingClientRect();
    const sx = ((clientX - rect.left) / rect.width) * size;
    const sy = ((clientY - rect.top) / rect.height) * size;
    const nx = Math.max(0, Math.min(1, (sx - pad) / plotW));
    const normY = (size - pad - sy) / plotW;
    const ny = Math.max(yMin, Math.min(yMax, yMin + normY * (yMax - yMin)));
    return {
      x: Math.round(nx * 100) / 100,
      y: Math.round(ny * 100) / 100,
    };
  };

  const points: string[] = [];
  for (let i = 0; i <= 32; i++) {
    const t = i / 32;
    const y = evaluateCubicBezier(t, curve);
    points.push(`${toSvgX(t).toFixed(1)},${toSvgY(y).toFixed(1)}`);
  }

  const p0x = toSvgX(0);
  const p0y = toSvgY(0);
  const p3x = toSvgX(1);
  const p3y = toSvgY(1);
  const p1x = toSvgX(curve.x1);
  const p1y = toSvgY(curve.y1);
  const p2x = toSvgX(curve.x2);
  const p2y = toSvgY(curve.y2);

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging) return;
    const pt = fromSvg(e.clientX, e.clientY);
    if (dragging === 'p1') {
      onChange({ ...curve, preset: undefined, x1: pt.x, y1: pt.y });
    } else {
      onChange({ ...curve, preset: undefined, x2: pt.x, y2: pt.y });
    }
  };

  return (
    <div className="space-y-3">
      <div className="bg-[#101012] border border-white/[0.08] rounded-lg p-2 flex flex-col items-center">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${size} ${size}`}
          onPointerMove={handlePointerMove}
          onPointerUp={() => setDragging(null)}
          onPointerCancel={() => setDragging(null)}
          className="w-full max-w-[210px] h-auto touch-none select-none"
        >
          <rect
            x={p0x}
            y={p3y}
            width={plotW}
            height={toSvgY(0) - toSvgY(1)}
            fill="rgba(255,255,255,0.02)"
            stroke="rgba(255,255,255,0.12)"
            strokeWidth="1"
          />
          <line
            x1={p0x}
            y1={p0y}
            x2={p3x}
            y2={p3y}
            stroke="rgba(255,255,255,0.08)"
            strokeDasharray="4 4"
          />

          <line x1={p0x} y1={p0y} x2={p1x} y2={p1y} stroke="#38bdf8" strokeWidth="1.5" />
          <line x1={p3x} y1={p3y} x2={p2x} y2={p2y} stroke="#fbbf24" strokeWidth="1.5" />

          <polyline
            fill="none"
            stroke="#00E5D1"
            strokeWidth="2.5"
            strokeLinecap="round"
            points={points.join(' ')}
          />

          <circle cx={p0x} cy={p0y} r="3.5" fill="#94a3b8" />
          <circle cx={p3x} cy={p3y} r="3.5" fill="#94a3b8" />

          <circle
            cx={p1x}
            cy={p1y}
            r="7"
            fill="#38bdf8"
            stroke="#101012"
            strokeWidth="2"
            className="cursor-grab active:cursor-grabbing"
            onPointerDown={(e) => {
              e.currentTarget.ownerSVGElement?.setPointerCapture(e.pointerId);
              setDragging('p1');
            }}
          />

          <circle
            cx={p2x}
            cy={p2y}
            r="7"
            fill="#fbbf24"
            stroke="#101012"
            strokeWidth="2"
            className="cursor-grab active:cursor-grabbing"
            onPointerDown={(e) => {
              e.currentTarget.ownerSVGElement?.setPointerCapture(e.pointerId);
              setDragging('p2');
            }}
          />
        </svg>

        <div className="text-[11px] font-mono-tabular text-zinc-400 mt-1">
          ({curve.x1.toFixed(2)}, {curve.y1.toFixed(2)}) → ({curve.x2.toFixed(2)},{' '}
          {curve.y2.toFixed(2)})
        </div>
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        {(Object.keys(EASING_PRESETS) as EasingPresetId[]).map((presetId) => {
          const item = EASING_PRESETS[presetId];
          const active = curve.preset === presetId;
          return (
            <button
              key={presetId}
              type="button"
              onClick={() => onChange({ ...item.curve })}
              className={`px-2.5 py-1.5 rounded-md text-[11px] font-medium text-left transition-colors cursor-pointer ${
                active
                  ? 'bg-[#00C2CB] text-[#091214] font-bold'
                  : 'bg-[#1C1C21] text-zinc-300 hover:bg-[#25252C]'
              }`}
            >
              {lang === 'bn' ? item.labelBn : item.labelEn}
            </button>
          );
        })}
      </div>
    </div>
  );
};
