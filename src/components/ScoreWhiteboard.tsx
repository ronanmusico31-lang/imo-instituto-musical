import React, { useState, useRef, useEffect } from "react";
import {
  Play,
  Trash2,
  RotateCcw,
  Maximize2,
  Minimize2,
  Eye,
  EyeOff,
  Pencil,
  Eraser,
} from "lucide-react";

export type ClefType = "treble" | "bass" | "alto";
export type AccidentalType =
  | "none"
  | "sharp"
  | "flat"
  | "natural"
  | "double-sharp"
  | "double-flat";
export type NoteDurationType = "whole" | "half" | "quarter" | "eighth";

export interface StaffNoteItem {
  id: string;
  step: number;
  accidental: AccidentalType;
  duration: NoteDurationType;
  isBarline?: boolean;
  dotted?: boolean;
}

export interface ScoreState {
  clef: ClefType;
  timeSignature: "4/4" | "3/4" | "2/4" | "6/8" | "Livre";
  keySignature: number;
  showNoteNames: boolean;
  notes: StaffNoteItem[];
  caption: string;
}

export const INITIAL_SCORE_STATE: ScoreState = {
  clef: "treble",
  timeSignature: "4/4",
  keySignature: 0,
  showNoteNames: true,
  notes: [],
  caption: "",
};

interface ScoreWhiteboardProps {
  scoreState: ScoreState;
  onChange: (next: ScoreState) => void;
  getAudioContext: () => AudioContext;
  tempo?: number;
  readOnly?: boolean;
  compact?: boolean;
  theme?: "light" | "dark";
}

const DIATONIC_LETTERS = ["C", "D", "E", "F", "G", "A", "B"];
const DIATONIC_PT = ["Dó", "Ré", "Mi", "Fá", "Sol", "Lá", "Si"];
const DIATONIC_SEMITONES: Record<string, number> = {
  C: 0,
  D: 2,
  E: 4,
  F: 5,
  G: 7,
  A: 9,
  B: 11,
};

function getBaseDiatonicIndex(clef: ClefType): { letterIdx: number; octave: number } {
  if (clef === "treble") return { letterIdx: 2, octave: 4 }; // E4
  if (clef === "bass") return { letterIdx: 4, octave: 2 }; // G2
  return { letterIdx: 3, octave: 3 }; // F3
}

function stepToNoteInfo(step: number, clef: ClefType, accidental: AccidentalType) {
  const base = getBaseDiatonicIndex(clef);
  const absDiatonic = base.octave * 7 + base.letterIdx + step;
  const octave = Math.floor(absDiatonic / 7);
  const letterIdx = ((absDiatonic % 7) + 7) % 7;
  const letter = DIATONIC_LETTERS[letterIdx];
  const ptName = DIATONIC_PT[letterIdx];

  let semitoneShift = 0;
  let accLabel = "";
  if (accidental === "sharp") {
    semitoneShift = 1;
    accLabel = "♯";
  } else if (accidental === "flat") {
    semitoneShift = -1;
    accLabel = "♭";
  } else if (accidental === "natural") {
    semitoneShift = 0;
    accLabel = "♮";
  } else if (accidental === "double-sharp") {
    semitoneShift = 2;
    accLabel = "x";
  } else if (accidental === "double-flat") {
    semitoneShift = -2;
    accLabel = "♭♭";
  }

  const midi = (octave + 1) * 12 + DIATONIC_SEMITONES[letter] + semitoneShift;
  const freq = 440 * Math.pow(2, (midi - 69) / 12);
  return {
    label: `${ptName}${accLabel}`,
    freq,
    midi,
  };
}

function getKeySignatureSteps(
  clef: ClefType,
  keySig: number
): { symbol: "♯" | "♭"; steps: number[] } {
  if (keySig === 0) return { symbol: "♯", steps: [] };
  if (keySig > 0) {
    const sharpOrder =
      clef === "treble"
        ? [8, 5, 9, 6]
        : clef === "bass"
        ? [6, 3, 7, 4]
        : [7, 4, 8, 5];
    return { symbol: "♯", steps: sharpOrder.slice(0, Math.min(4, keySig)) };
  }
  const flatOrder =
    clef === "treble"
      ? [4, 7, 3, 6]
      : clef === "bass"
      ? [2, 5, 1, 4]
      : [3, 6, 2, 5];
  return { symbol: "♭", steps: flatOrder.slice(0, Math.min(4, Math.abs(keySig))) };
}

export function ScoreWhiteboard({
  scoreState,
  onChange,
  getAudioContext,
  tempo = 100,
  readOnly = false,
  compact = false,
  theme = "light",
}: ScoreWhiteboardProps) {
  const isLight = theme === "light";

  const [selectedAccidental, setSelectedAccidental] = useState<AccidentalType>("none");
  const [selectedDuration, setSelectedDuration] = useState<NoteDurationType>("quarter");
  const [isDotted, setIsDotted] = useState(false);
  const [hoverStep, setHoverStep] = useState<number | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [playingNoteIndex, setPlayingNoteIndex] = useState<number | null>(null);

  const [drawMode, setDrawMode] = useState(false);
  const [drawStrokes, setDrawStrokes] = useState<Array<Array<{ x: number; y: number }>>>([]);
  const [activeStroke, setActiveStroke] = useState<Array<{ x: number; y: number }> | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const playNoteFreq = (freq: number, dur: NoteDurationType = "quarter") => {
    try {
      const actx = getAudioContext();
      const now = actx.currentTime;
      const osc = actx.createOscillator();
      const osc2 = actx.createOscillator();
      const gain = actx.createGain();
      const filter = actx.createBiquadFilter();

      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, now);
      osc2.type = "sine";
      osc2.frequency.setValueAtTime(freq * 2, now);

      const osc2Gain = actx.createGain();
      osc2Gain.gain.setValueAtTime(0.15, now);

      filter.type = "lowpass";
      filter.frequency.setValueAtTime(2200, now);

      const lengthSec =
        dur === "whole" ? 1.4 : dur === "half" ? 0.9 : dur === "eighth" ? 0.35 : 0.6;

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.3, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + lengthSec);

      osc.connect(filter);
      osc2.connect(osc2Gain);
      osc2Gain.connect(filter);
      filter.connect(gain);
      gain.connect(actx.destination);

      osc.start(now);
      osc2.start(now);
      osc.stop(now + lengthSec + 0.05);
      osc2.stop(now + lengthSec + 0.05);
    } catch {
      // ignore audio errors
    }
  };

  const SVG_W = 760;
  const SVG_H = 178;
  const LINE_GAP = 14;
  const STEP_Y = LINE_GAP / 2;
  const BOTTOM_LINE_Y = 122;

  const stepToY = (step: number) => BOTTOM_LINE_Y - step * STEP_Y;

  const yToStep = (svgY: number) => {
    const raw = Math.round((BOTTOM_LINE_Y - svgY) / STEP_Y);
    return Math.max(-4, Math.min(12, raw));
  };

  const getSvgCoords = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const rect = svg.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * SVG_W;
    const y = ((clientY - rect.top) / rect.height) * SVG_H;
    return { x, y };
  };

  const handleSvgClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (readOnly || drawMode) return;
    const { x, y } = getSvgCoords(e.clientX, e.clientY);
    if (x < 95) return;
    const step = yToStep(y);
    const info = stepToNoteInfo(step, scoreState.clef, selectedAccidental);
    playNoteFreq(info.freq, selectedDuration);

    const newNote: StaffNoteItem = {
      id: `n-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      step,
      accidental: selectedAccidental,
      duration: selectedDuration,
      dotted: isDotted,
    };

    onChange({
      ...scoreState,
      notes: [...scoreState.notes, newNote],
    });
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!drawMode || readOnly) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getSvgCoords(e.clientX, e.clientY);
    setActiveStroke([pt]);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (drawMode && activeStroke) {
      const pt = getSvgCoords(e.clientX, e.clientY);
      setActiveStroke((prev) => (prev ? [...prev, pt] : null));
      return;
    }
    if (!readOnly && !drawMode) {
      const { x, y } = getSvgCoords(e.clientX, e.clientY);
      if (x >= 95) setHoverStep(yToStep(y));
      else setHoverStep(null);
    }
  };

  const handlePointerUp = () => {
    if (drawMode && activeStroke && activeStroke.length > 1) {
      setDrawStrokes((prev) => [...prev, activeStroke]);
    }
    setActiveStroke(null);
  };

  const handlePlayScore = () => {
    const playable = scoreState.notes
      .map((n, idx) => ({ n, idx }))
      .filter((item) => !item.n.isBarline);
    if (playable.length === 0) return;

    const beatMs = (60 / Math.max(40, tempo)) * 1000;
    let accumMs = 0;
    playable.forEach(({ n, idx }) => {
      const durMult =
        n.duration === "whole" ? 2 : n.duration === "half" ? 1.4 : n.duration === "eighth" ? 0.55 : 1;
      const dotMult = n.dotted ? 1.35 : 1;
      const delay = accumMs;
      accumMs += beatMs * durMult * dotMult;

      setTimeout(() => {
        const info = stepToNoteInfo(n.step, scoreState.clef, n.accidental);
        setPlayingNoteIndex(idx);
        playNoteFreq(info.freq, n.duration);
      }, delay);
    });
    setTimeout(() => setPlayingNoteIndex(null), accumMs + 250);
  };

  useEffect(() => {
    if (scoreState.notes.length === 0) setPlayingNoteIndex(null);
  }, [scoreState.notes.length]);

  const keySigInfo = getKeySignatureSteps(scoreState.clef, scoreState.keySignature);
  const startNotesX =
    115 + keySigInfo.steps.length * 14 + (scoreState.timeSignature !== "Livre" ? 28 : 0);
  const noteSpacing = Math.max(
    28,
    Math.min(44, (SVG_W - startNotesX - 30) / Math.max(10, scoreState.notes.length + 1))
  );

  const renderClefSvg = (clef: ClefType) => {
    if (clef === "treble") {
      return (
        <g
          transform="translate(26, 52) scale(0.95)"
          fill="none"
          stroke="#0f172a"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M12 68 C4 68 2 58 10 54 C18 50 22 60 15 64 C9 66 7 56 14 48 C22 39 22 20 14 10 C11 6 8 10 9 18 L15 78 C16 85 11 89 6 86 C3 84 4 79 8 79" />
          <circle cx="13" cy="54" r="3" fill="#0f172a" />
        </g>
      );
    }
    if (clef === "bass") {
      return (
        <g transform="translate(26, 68)" fill="#0f172a">
          <circle cx="8" cy="12" r="4.5" />
          <path
            d="M8 12 C12 2 28 2 28 18 C28 32 16 42 5 48"
            fill="none"
            stroke="#0f172a"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <circle cx="35" cy="9" r="2.6" />
          <circle cx="35" cy="21" r="2.6" />
        </g>
      );
    }
    return (
      <g transform="translate(26, 66)" stroke="#0f172a" fill="none">
        <line x1="4" y1="0" x2="4" y2="56" strokeWidth="4" />
        <line x1="10" y1="0" x2="10" y2="56" strokeWidth="1.6" />
        <path d="M12 28 C18 20 26 18 26 10 C26 4 20 2 14 6" strokeWidth="2.6" strokeLinecap="round" />
        <path d="M12 28 C18 36 26 38 26 46 C26 52 20 54 14 50" strokeWidth="2.6" strokeLinecap="round" />
      </g>
    );
  };

  const accidentalText = (acc: AccidentalType) => {
    if (acc === "sharp") return "♯";
    if (acc === "flat") return "♭";
    if (acc === "natural") return "♮";
    if (acc === "double-sharp") return "x";
    if (acc === "double-flat") return "♭♭";
    return "";
  };

  const renderLedgerLines = (cx: number, step: number) => {
    const lines: number[] = [];
    if (step < 0) {
      for (let s = -2; s >= step; s -= 2) lines.push(s);
    }
    if (step > 8) {
      for (let s = 10; s <= step; s += 2) lines.push(s);
    }
    return lines.map((s) => {
      const ly = stepToY(s);
      return <line key={s} x1={cx - 12} y1={ly} x2={cx + 12} y2={ly} stroke="#0f172a" strokeWidth="1.4" />;
    });
  };

  const toolbarBg = isLight
    ? "bg-slate-50 border-slate-200 text-slate-800"
    : "bg-slate-950/90 border-slate-800 text-slate-200";
  const selectBg = isLight
    ? "bg-white border-slate-300 text-slate-800"
    : "bg-slate-900 border-slate-700 text-slate-100";
  const btnIdle = isLight
    ? "bg-white border-slate-200 text-slate-700 hover:bg-slate-100"
    : "bg-slate-950 border-slate-800 text-slate-200 hover:bg-slate-800";

  const whiteboardBody = (expanded: boolean) => (
    <div className="flex flex-col gap-1.5 h-full">
      {/* Toolbar 1: Clef, Key Signature, Time Signature, Actions */}
      <div className={`flex flex-wrap items-center justify-between gap-1.5 border rounded-lg p-1.5 ${toolbarBg}`}>
        <div className="flex flex-wrap items-center gap-1">
          <div
            className={`flex items-center border rounded-md p-0.5 ${
              isLight ? "bg-slate-100 border-slate-200" : "bg-slate-900 border-slate-800"
            }`}
          >
            {[
              { id: "treble" as const, label: "Sol" },
              { id: "bass" as const, label: "Fá" },
              { id: "alto" as const, label: "Dó" },
            ].map((c) => (
              <button
                key={c.id}
                type="button"
                disabled={readOnly}
                onClick={() => onChange({ ...scoreState, clef: c.id })}
                className={`px-2 py-0.5 rounded text-[10.5px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  scoreState.clef === c.id
                    ? "bg-blue-600 text-white"
                    : isLight
                    ? "text-slate-600 hover:text-slate-900"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                Clave {c.label}
              </button>
            ))}
          </div>

          <select
            disabled={readOnly}
            value={scoreState.timeSignature}
            onChange={(e) =>
              onChange({
                ...scoreState,
                timeSignature: e.target.value as ScoreState["timeSignature"],
              })
            }
            className={`border rounded-md px-1.5 py-0.5 text-[10.5px] font-bold focus:outline-none cursor-pointer ${selectBg}`}
            title="Compasso"
          >
            <option value="4/4">4/4</option>
            <option value="3/4">3/4</option>
            <option value="2/4">2/4</option>
            <option value="6/8">6/8</option>
            <option value="Livre">Livre</option>
          </select>

          <select
            disabled={readOnly}
            value={scoreState.keySignature}
            onChange={(e) => onChange({ ...scoreState, keySignature: Number(e.target.value) })}
            className={`border rounded-md px-1.5 py-0.5 text-[10.5px] font-bold focus:outline-none cursor-pointer ${selectBg}`}
            title="Armadura de Clave"
          >
            <option value={0}>Armadura: Natural</option>
            <option value={1}>1♯ (Sol M)</option>
            <option value={2}>2♯ (Ré M)</option>
            <option value={3}>3♯ (Lá M)</option>
            <option value={4}>4♯ (Mi M)</option>
            <option value={-1}>1♭ (Fá M)</option>
            <option value={-2}>2♭ (Si♭ M)</option>
            <option value={-3}>3♭ (Mi♭ M)</option>
            <option value={-4}>4♭ (Lá♭ M)</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={handlePlayScore}
            className="px-2 py-0.5 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-[10.5px] font-bold flex items-center gap-1 cursor-pointer"
          >
            <Play className="w-3 h-3" />
            Ouvir
          </button>

          {!readOnly && (
            <>
              <button
                type="button"
                onClick={() => onChange({ ...scoreState, showNoteNames: !scoreState.showNoteNames })}
                className={`p-1 rounded-md border text-xs cursor-pointer ${
                  scoreState.showNoteNames
                    ? "bg-blue-50 border-blue-300 text-blue-700"
                    : btnIdle
                }`}
                title="Mostrar / ocultar nomes das notas"
              >
                {scoreState.showNoteNames ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
              </button>

              <button
                type="button"
                onClick={() => setDrawMode((p) => !p)}
                className={`p-1 rounded-md border text-xs cursor-pointer ${
                  drawMode ? "bg-amber-100 border-amber-400 text-amber-800" : btnIdle
                }`}
                title="Caneta livre na pauta"
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>

              {drawStrokes.length > 0 && (
                <button
                  type="button"
                  onClick={() => setDrawStrokes([])}
                  className={`p-1 rounded-md border cursor-pointer ${btnIdle}`}
                  title="Apagar rabiscos"
                >
                  <Eraser className="w-3.5 h-3.5" />
                </button>
              )}

              <button
                type="button"
                onClick={() =>
                  onChange({
                    ...scoreState,
                    notes: scoreState.notes.slice(0, -1),
                  })
                }
                className={`p-1 rounded-md border cursor-pointer ${btnIdle}`}
                title="Desfazer última nota"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setDrawStrokes([]);
                  onChange({ ...scoreState, notes: [], caption: "" });
                }}
                className={`p-1 rounded-md border text-red-600 hover:bg-red-50 cursor-pointer ${
                  isLight ? "bg-white border-slate-200" : "bg-slate-900 border-slate-700"
                }`}
                title="Limpar pauta (deixar em branco)"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => setIsFullscreen((p) => !p)}
            className={`p-1 rounded-md border cursor-pointer ${btnIdle}`}
            title={expanded ? "Reduzir" : "Expandir pauta em tela cheia"}
          >
            {expanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Toolbar 2: Accidentals & Note Durations */}
      {!readOnly && (
        <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10.5px]">
          <div className="flex items-center gap-1 flex-wrap">
            <span className={`font-bold ${isLight ? "text-slate-600" : "text-slate-400"}`}>Acidentes:</span>
            {[
              { id: "none" as const, label: "Normal", sym: "○" },
              { id: "sharp" as const, label: "Sustenido", sym: "♯" },
              { id: "flat" as const, label: "Bemol", sym: "♭" },
              { id: "natural" as const, label: "Bequadro", sym: "♮" },
              { id: "double-sharp" as const, label: "Dob. Sust.", sym: "x" },
              { id: "double-flat" as const, label: "Dob. Bemol", sym: "♭♭" },
            ].map((acc) => (
              <button
                key={acc.id}
                type="button"
                onClick={() => {
                  setDrawMode(false);
                  setSelectedAccidental(acc.id);
                }}
                className={`px-1.5 py-0.5 rounded border font-bold cursor-pointer transition-colors ${
                  !drawMode && selectedAccidental === acc.id
                    ? "bg-amber-500 text-white border-amber-500"
                    : btnIdle
                }`}
                title={acc.label}
              >
                {acc.sym}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 flex-wrap">
            {[
              { id: "whole" as const, label: "Semibreve" },
              { id: "half" as const, label: "Mínima" },
              { id: "quarter" as const, label: "Semínima" },
              { id: "eighth" as const, label: "Colcheia" },
            ].map((fig) => (
              <button
                key={fig.id}
                type="button"
                onClick={() => {
                  setDrawMode(false);
                  setSelectedDuration(fig.id);
                }}
                className={`px-1.5 py-0.5 rounded border font-bold cursor-pointer ${
                  !drawMode && selectedDuration === fig.id
                    ? "bg-blue-600 text-white border-blue-600"
                    : btnIdle
                }`}
              >
                {fig.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setIsDotted((p) => !p)}
              className={`px-1.5 py-0.5 rounded border font-bold cursor-pointer ${
                isDotted ? "bg-blue-600 text-white border-blue-600" : btnIdle
              }`}
              title="Ponto de aumento"
            >
              •
            </button>
            <button
              type="button"
              onClick={() =>
                onChange({
                  ...scoreState,
                  notes: [
                    ...scoreState.notes,
                    {
                      id: `bar-${Date.now()}`,
                      step: 4,
                      accidental: "none",
                      duration: "quarter",
                      isBarline: true,
                    },
                  ],
                })
              }
              className={`px-1.5 py-0.5 rounded border font-bold cursor-pointer ${btnIdle}`}
              title="Inserir barra de compasso"
            >
              | Barra
            </button>
          </div>
        </div>
      )}

      {/* White Blank Music Staff SVG Canvas */}
      <div className="relative flex-1 bg-white rounded-lg border border-slate-300 overflow-hidden flex flex-col justify-between min-h-[120px]">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${SVG_W} ${SVG_H}`}
          className={`w-full h-full select-none ${
            drawMode ? "cursor-crosshair" : readOnly ? "cursor-default" : "cursor-pointer"
          }`}
          onClick={handleSvgClick}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={() => {
            setHoverStep(null);
            if (activeStroke) handlePointerUp();
          }}
        >
          {scoreState.caption && (
            <text x={SVG_W / 2} y={20} textAnchor="middle" fill="#1e293b" fontSize="13" fontWeight="700">
              {scoreState.caption}
            </text>
          )}

          {[0, 2, 4, 6, 8].map((s) => {
            const y = stepToY(s);
            return <line key={s} x1={20} y1={y} x2={SVG_W - 20} y2={y} stroke="#1e293b" strokeWidth="1.4" />;
          })}

          <line x1={20} y1={stepToY(8)} x2={20} y2={stepToY(0)} stroke="#0f172a" strokeWidth="2.2" />
          <line x1={SVG_W - 20} y1={stepToY(8)} x2={SVG_W - 20} y2={stepToY(0)} stroke="#0f172a" strokeWidth="2.2" />

          {renderClefSvg(scoreState.clef)}

          {keySigInfo.steps.map((s, idx) => (
            <text
              key={`${s}-${idx}`}
              x={84 + idx * 14}
              y={stepToY(s) + 5}
              fill="#0f172a"
              fontSize="18"
              fontWeight="700"
            >
              {keySigInfo.symbol}
            </text>
          ))}

          {scoreState.timeSignature !== "Livre" && (
            <g transform={`translate(${88 + keySigInfo.steps.length * 14}, 0)`} fill="#0f172a" fontWeight="900">
              <text x="0" y={stepToY(5) + 4} fontSize="22" textAnchor="middle">
                {scoreState.timeSignature.split("/")[0]}
              </text>
              <text x="0" y={stepToY(1) + 4} fontSize="22" textAnchor="middle">
                {scoreState.timeSignature.split("/")[1]}
              </text>
            </g>
          )}

          {hoverStep !== null && !readOnly && !drawMode && (
            <g opacity={0.35}>
              {renderLedgerLines(startNotesX + scoreState.notes.length * noteSpacing, hoverStep)}
              <ellipse
                cx={Math.min(SVG_W - 36, startNotesX + scoreState.notes.length * noteSpacing)}
                cy={stepToY(hoverStep)}
                rx="6.8"
                ry="5"
                fill="#2563eb"
                transform={`rotate(-18 ${Math.min(
                  SVG_W - 36,
                  startNotesX + scoreState.notes.length * noteSpacing
                )} ${stepToY(hoverStep)})`}
              />
              <text
                x={Math.min(SVG_W - 36, startNotesX + scoreState.notes.length * noteSpacing)}
                y={stepToY(hoverStep) - 10}
                textAnchor="middle"
                fontSize="10"
                fontWeight="700"
                fill="#2563eb"
              >
                {stepToNoteInfo(hoverStep, scoreState.clef, selectedAccidental).label}
              </text>
            </g>
          )}

          {scoreState.notes.map((n, idx) => {
            const cx = startNotesX + idx * noteSpacing;
            if (cx > SVG_W - 32) return null;

            if (n.isBarline) {
              return (
                <line
                  key={n.id}
                  x1={cx}
                  y1={stepToY(8)}
                  x2={cx}
                  y2={stepToY(0)}
                  stroke="#0f172a"
                  strokeWidth="1.8"
                />
              );
            }

            const cy = stepToY(n.step);
            const isHollow = n.duration === "whole" || n.duration === "half";
            const hasStem = n.duration !== "whole";
            const stemUp = n.step < 4;
            const isActivePlay = playingNoteIndex === idx;
            const fillCol = isActivePlay ? "#dc2626" : "#0f172a";
            const accSym = accidentalText(n.accidental);
            const info = stepToNoteInfo(n.step, scoreState.clef, n.accidental);

            return (
              <g key={n.id}>
                {renderLedgerLines(cx, n.step)}

                {accSym && (
                  <text
                    x={cx - 15}
                    y={cy + 5}
                    fontSize="17"
                    fontWeight="800"
                    fill={isActivePlay ? "#dc2626" : "#b45309"}
                  >
                    {accSym}
                  </text>
                )}

                <ellipse
                  cx={cx}
                  cy={cy}
                  rx="6.6"
                  ry="4.8"
                  fill={isHollow ? "#ffffff" : fillCol}
                  stroke={fillCol}
                  strokeWidth="2"
                  transform={`rotate(-18 ${cx} ${cy})`}
                />

                {n.dotted && <circle cx={cx + 11} cy={cy - 1} r="2" fill={fillCol} />}

                {hasStem && (
                  <line
                    x1={stemUp ? cx + 6 : cx - 6}
                    y1={cy}
                    x2={stemUp ? cx + 6 : cx - 6}
                    y2={stemUp ? cy - 30 : cy + 30}
                    stroke={fillCol}
                    strokeWidth="1.8"
                  />
                )}

                {n.duration === "eighth" && (
                  <path
                    d={
                      stemUp
                        ? `M ${cx + 6} ${cy - 30} Q ${cx + 16} ${cy - 22} ${cx + 12} ${cy - 10}`
                        : `M ${cx - 6} ${cy + 30} Q ${cx + 4} ${cy + 22} ${cx} ${cy + 10}`
                    }
                    fill="none"
                    stroke={fillCol}
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                )}

                {scoreState.showNoteNames && (
                  <text x={cx} y={SVG_H - 10} textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#334155">
                    {info.label}
                  </text>
                )}
              </g>
            );
          })}

          {drawStrokes.map((stroke, idx) => (
            <polyline
              key={idx}
              fill="none"
              stroke="#ef4444"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={stroke.map((p) => `${p.x},${p.y}`).join(" ")}
            />
          ))}
          {activeStroke && (
            <polyline
              fill="none"
              stroke="#ef4444"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={activeStroke.map((p) => `${p.x},${p.y}`).join(" ")}
            />
          )}
        </svg>

        {!readOnly && (
          <div className="px-2.5 py-1 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2">
            <input
              type="text"
              placeholder="Anotação na pauta (ex: Clave de Fá, Acidentes)..."
              value={scoreState.caption}
              onChange={(e) => onChange({ ...scoreState, caption: e.target.value })}
              className="flex-1 bg-transparent text-[10.5px] font-medium text-slate-800 placeholder-slate-400 focus:outline-none"
            />
            <span className="text-[10px] font-medium text-slate-500 whitespace-nowrap hidden sm:inline">
              {compact ? "Clique na pauta para escrever" : "Clique nas linhas ou espaços para explicar"}
            </span>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      {whiteboardBody(false)}

      {isFullscreen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-6xl h-[82vh] p-4 flex flex-col gap-3 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                Pauta Musical em Branco · Quadro de Explicação
              </h3>
              <button
                type="button"
                onClick={() => setIsFullscreen(false)}
                className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-xs font-semibold text-white cursor-pointer"
              >
                Fechar Tela Cheia
              </button>
            </div>
            <div className="flex-1 min-h-0">{whiteboardBody(true)}</div>
          </div>
        </div>
      )}
    </>
  );
}
