import React, { useState, useEffect, useCallback } from "react";
import {
  Piano,
  Guitar,
  Drum,
  Volume2,
  Eraser,
  Play,
  Pin,
  ChevronLeft,
  ChevronRight,
  SlidersHorizontal,
} from "lucide-react";
import { toast } from "sonner";

export type InstrumentType =
  | "teclado"
  | "violao"
  | "guitarra"
  | "ukulele"
  | "baixo"
  | "bateria";

export type StringInstrumentType = "violao" | "guitarra" | "ukulele" | "baixo";

interface StudioInstrumentsProps {
  selectedInstrument: InstrumentType;
  onSelectInstrument: (instrument: InstrumentType) => void;
  getAudioContext: () => AudioContext;
  pinnedFrets?: Partial<Record<StringInstrumentType, string[]>>;
  onPinnedFretsChange?: (next: Partial<Record<StringInstrumentType, string[]>>) => void;
  theme?: "light" | "dark";
  hideInstrumentTabs?: boolean;
}

export const INSTRUMENT_TABS: Array<{
  id: InstrumentType;
  label: string;
}> = [
  { id: "teclado", label: "Teclado" },
  { id: "violao", label: "Violão" },
  { id: "guitarra", label: "Guitarra" },
  { id: "ukulele", label: "Ukulele" },
  { id: "baixo", label: "Baixo" },
  { id: "bateria", label: "Bateria" },
];

const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function midiToLabel(midi: number): string {
  const name = NOTE_NAMES[((midi % 12) + 12) % 12];
  const octave = Math.floor(midi / 12) - 1;
  return `${name}${octave}`;
}

interface PianoKeyDef {
  note: string;
  midi: number;
  freq: number;
  keyChar: string;
  offset: number;
  black: boolean;
  label?: string;
}

const PIANO_KEYS: PianoKeyDef[] = [
  { note: "C3", midi: 48, freq: 130.81, keyChar: "Q", offset: 0, black: false, label: "C" },
  { note: "C#3", midi: 49, freq: 138.59, keyChar: "2", offset: 1, black: true },
  { note: "D3", midi: 50, freq: 146.83, keyChar: "W", offset: 2, black: false, label: "D" },
  { note: "D#3", midi: 51, freq: 155.56, keyChar: "3", offset: 3, black: true },
  { note: "E3", midi: 52, freq: 164.81, keyChar: "E", offset: 4, black: false, label: "E" },
  { note: "F3", midi: 53, freq: 174.61, keyChar: "R", offset: 6, black: false, label: "F" },
  { note: "F#3", midi: 54, freq: 185.0, keyChar: "5", offset: 7, black: true },
  { note: "G3", midi: 55, freq: 196.0, keyChar: "T", offset: 8, black: false, label: "G" },
  { note: "G#3", midi: 56, freq: 207.65, keyChar: "6", offset: 9, black: true },
  { note: "A3", midi: 57, freq: 220.0, keyChar: "Y", offset: 10, black: false, label: "A" },
  { note: "A#3", midi: 58, freq: 233.08, keyChar: "7", offset: 11, black: true },
  { note: "B3", midi: 59, freq: 246.94, keyChar: "U", offset: 12, black: false, label: "B" },
  { note: "C4", midi: 60, freq: 261.63, keyChar: "I", offset: 14, black: false, label: "C" },
  { note: "C#4", midi: 61, freq: 277.18, keyChar: "9", offset: 15, black: true },
  { note: "D4", midi: 62, freq: 293.66, keyChar: "O", offset: 16, black: false, label: "D" },
  { note: "D#4", midi: 63, freq: 311.13, keyChar: "0", offset: 17, black: true },
  { note: "E4", midi: 64, freq: 329.63, keyChar: "P", offset: 18, black: false, label: "E" },
  { note: "F4", midi: 65, freq: 349.23, keyChar: "A", offset: 20, black: false, label: "F" },
  { note: "F#4", midi: 66, freq: 369.99, keyChar: "S", offset: 21, black: true },
  { note: "G4", midi: 67, freq: 392.0, keyChar: "Z", offset: 22, black: false, label: "G" },
  { note: "G#4", midi: 68, freq: 415.3, keyChar: "X", offset: 23, black: true },
  { note: "A4", midi: 69, freq: 440.0, keyChar: "C", offset: 24, black: false, label: "A" },
  { note: "A#4", midi: 70, freq: 466.16, keyChar: "V", offset: 25, black: true },
  { note: "B4", midi: 71, freq: 493.88, keyChar: "B", offset: 26, black: false, label: "B" },
  { note: "C5", midi: 72, freq: 523.25, keyChar: "N", offset: 28, black: false, label: "C" },
];

const WHITE_PIANO_KEYS = PIANO_KEYS.filter((k) => !k.black);
const BLACK_PIANO_KEYS = PIANO_KEYS.filter((k) => k.black);

interface StringConfig {
  label: string;
  midi: number;
}

const GUITAR_STRINGS: StringConfig[] = [
  { label: "e 1ª", midi: 64 },
  { label: "B 2ª", midi: 59 },
  { label: "G 3ª", midi: 55 },
  { label: "D 4ª", midi: 50 },
  { label: "A 5ª", midi: 45 },
  { label: "E 6ª", midi: 40 },
];

const UKULELE_STRINGS: StringConfig[] = [
  { label: "A 1ª", midi: 69 },
  { label: "E 2ª", midi: 64 },
  { label: "C 3ª", midi: 60 },
  { label: "G 4ª", midi: 67 },
];

const BASS_STRINGS: StringConfig[] = [
  { label: "G 1ª", midi: 43 },
  { label: "D 2ª", midi: 38 },
  { label: "A 3ª", midi: 33 },
  { label: "E 4ª", midi: 28 },
];

const ACOUSTIC_CHORDS: Array<{ name: string; frets: number[] }> = [
  { name: "C", frets: [0, 1, 0, 2, 3, -1] },
  { name: "G", frets: [3, 0, 0, 0, 2, 3] },
  { name: "D", frets: [2, 3, 2, 0, -1, -1] },
  { name: "Em", frets: [0, 0, 0, 2, 2, 0] },
  { name: "Am", frets: [0, 1, 2, 2, 0, -1] },
];

const ELECTRIC_CHORDS: Array<{ name: string; frets: number[] }> = [
  { name: "E5", frets: [-1, -1, -1, 2, 2, 0] },
  { name: "A5", frets: [-1, -1, 2, 2, 0, -1] },
  { name: "D5", frets: [-1, 3, 2, 0, -1, -1] },
  { name: "G5", frets: [3, 3, 0, 0, 5, 3] },
  { name: "C5", frets: [-1, 1, 5, 5, 3, -1] },
];

const UKULELE_CHORDS: Array<{ name: string; frets: number[] }> = [
  { name: "C", frets: [3, 0, 0, 0] },
  { name: "G", frets: [2, 3, 2, 0] },
  { name: "Am", frets: [0, 0, 0, 2] },
  { name: "F", frets: [0, 1, 0, 2] },
];

type DrumPieceId = "crash" | "hihat" | "tom1" | "tom2" | "snare" | "floor" | "kick";

const DRUM_PADS: Array<{
  id: DrumPieceId;
  name: string;
  keyChar: string;
  lightAccent: string;
  darkAccent: string;
}> = [
  {
    id: "crash",
    name: "Crash",
    keyChar: "A",
    lightAccent: "border-amber-300 bg-amber-50 text-amber-900",
    darkAccent: "border-amber-400/50 bg-amber-500/15 text-amber-200",
  },
  {
    id: "hihat",
    name: "Chimbal",
    keyChar: "S",
    lightAccent: "border-yellow-300 bg-yellow-50 text-yellow-900",
    darkAccent: "border-yellow-400/50 bg-yellow-500/15 text-yellow-200",
  },
  {
    id: "tom1",
    name: "Tom 1",
    keyChar: "D",
    lightAccent: "border-sky-300 bg-sky-50 text-sky-900",
    darkAccent: "border-sky-400/50 bg-sky-500/15 text-sky-200",
  },
  {
    id: "tom2",
    name: "Tom 2",
    keyChar: "F",
    lightAccent: "border-indigo-300 bg-indigo-50 text-indigo-900",
    darkAccent: "border-indigo-400/50 bg-indigo-500/15 text-indigo-200",
  },
  {
    id: "snare",
    name: "Caixa",
    keyChar: "G",
    lightAccent: "border-emerald-300 bg-emerald-50 text-emerald-900",
    darkAccent: "border-emerald-400/50 bg-emerald-500/15 text-emerald-200",
  },
  {
    id: "floor",
    name: "Surdo",
    keyChar: "H",
    lightAccent: "border-purple-300 bg-purple-50 text-purple-900",
    darkAccent: "border-purple-400/50 bg-purple-500/15 text-purple-200",
  },
  {
    id: "kick",
    name: "Bumbo",
    keyChar: "J",
    lightAccent: "border-rose-300 bg-rose-50 text-rose-900",
    darkAccent: "border-rose-400/50 bg-rose-500/15 text-rose-200",
  },
];

export function StudioInstruments({
  selectedInstrument,
  onSelectInstrument,
  getAudioContext,
  pinnedFrets: controlledPinnedFrets,
  onPinnedFretsChange,
  theme = "light",
  hideInstrumentTabs = false,
}: StudioInstrumentsProps) {
  const isLight = theme === "light";

  const [pianoOctave, setPianoOctave] = useState<number>(1); // Starts centered around C4..C6
  const [isSustainActive, setIsSustainActive] = useState<boolean>(false);
  const [midiConnected, setMidiConnected] = useState<boolean>(false);
  const [midiStatusText, setMidiStatusText] = useState<string>("Conectar teclado MIDI");
  const [activeNoteLabel, setActiveNoteLabel] = useState<string | null>(null);
  const [activeFretCell, setActiveFretCell] = useState<string | null>(null);
  const [electricDrive, setElectricDrive] = useState<boolean>(false);
  const [activeDrumPad, setActiveDrumPad] = useState<DrumPieceId | null>(null);
  const [lastPlayedText, setLastPlayedText] = useState<string>("");

  // Persistent chord marking mode ONLY for string instruments
  const [markChordMode, setMarkChordMode] = useState<boolean>(true);
  const [internalPinnedFrets, setInternalPinnedFrets] = useState<
    Partial<Record<StringInstrumentType, string[]>>
  >({});

  const pinnedFretsMap = controlledPinnedFrets ?? internalPinnedFrets;
  const setPinnedFretsMap = useCallback(
    (next: Partial<Record<StringInstrumentType, string[]>>) => {
      if (onPinnedFretsChange) onPinnedFretsChange(next);
      else setInternalPinnedFrets(next);
    },
    [onPinnedFretsChange]
  );

  // Momentary highlight ONLY on Teclado
  const playPianoNote = useCallback(
    (noteKey: string, midiNumber: number) => {
      const targetMidi = midiNumber + pianoOctave * 12;
      const targetFreq = midiToFreq(targetMidi);
      const displayLabel = midiToLabel(targetMidi);

      setActiveNoteLabel(noteKey);
      setLastPlayedText(displayLabel);

      try {
        const actx = getAudioContext();
        const now = actx.currentTime;

        const osc1 = actx.createOscillator();
        const osc2 = actx.createOscillator();
        const filter = actx.createBiquadFilter();
        const gain = actx.createGain();

        osc1.type = "triangle";
        osc1.frequency.setValueAtTime(targetFreq, now);
        osc2.type = "sine";
        osc2.frequency.setValueAtTime(targetFreq * 2, now);

        filter.type = "lowpass";
        filter.frequency.setValueAtTime(2400, now);
        filter.frequency.exponentialRampToValueAtTime(700, now + 0.6);

        const osc2Gain = actx.createGain();
        osc2Gain.gain.setValueAtTime(0.18, now);

        const releaseTime = isSustainActive ? 2.2 : 0.75;
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.32, now + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.001, now + releaseTime);

        osc1.connect(filter);
        osc2.connect(osc2Gain);
        osc2Gain.connect(filter);
        filter.connect(gain);
        gain.connect(actx.destination);

        osc1.start(now);
        osc2.start(now);
        osc1.stop(now + releaseTime + 0.05);
        osc2.stop(now + releaseTime + 0.05);
      } catch (err) {
        console.warn("Erro ao sintetizar teclado:", err);
      }
      setTimeout(() => setActiveNoteLabel((prev) => (prev === noteKey ? null : prev)), 210);
    },
    [getAudioContext, pianoOctave, isSustainActive]
  );

  const connectMidiKeyboard = useCallback(async () => {
    if (typeof navigator === "undefined" || !navigator.requestMIDIAccess) {
      toast.info("Navegador sem suporte a Web MIDI. Use o teclado na tela ou atalhos.");
      return;
    }
    try {
      const access = await navigator.requestMIDIAccess();
      const inputs = Array.from(access.inputs.values());
      const bindInput = (input: MIDIInput) => {
        input.onmidimessage = (event) => {
          const data = event.data;
          if (!data || data.length < 3) return;
          const [status, noteNum, velocity] = data;
          const command = status & 0xf0;
          if (command === 0x90 && velocity > 0) {
            const matchedKey = PIANO_KEYS.find((k) => k.midi + pianoOctave * 12 === noteNum);
            const fallbackNote = PIANO_KEYS[noteNum % PIANO_KEYS.length];
            const keyId = matchedKey ? matchedKey.note : fallbackNote.note;
            playPianoNote(keyId, noteNum - pianoOctave * 12);
          }
        };
      };

      inputs.forEach(bindInput);
      access.onstatechange = () => {
        const refreshed = Array.from(access.inputs.values());
        refreshed.forEach(bindInput);
        if (refreshed.length > 0) {
          setMidiConnected(true);
          setMidiStatusText(`MIDI: ${refreshed[0].name || "Conectado"}`);
        } else {
          setMidiConnected(false);
          setMidiStatusText("Conectar teclado MIDI");
        }
      };

      if (inputs.length > 0) {
        setMidiConnected(true);
        setMidiStatusText(`MIDI: ${inputs[0].name || "Conectado"}`);
        toast.success(`Teclado MIDI "${inputs[0].name || "USB MIDI"}" conectado!`);
      } else {
        setMidiConnected(false);
        setMidiStatusText("MIDI pronto (nenhum cabo)");
        toast.info("Web MIDI ativo. Conecte seu teclado USB para tocar.");
      }
    } catch {
      toast.info("Permissão MIDI recusada ou indisponível neste dispositivo.");
    }
  }, [pianoOctave, playPianoNote]);

  // Persistent note highlighting ONLY on string instruments
  const playPluckedString = useCallback(
    (midi: number, kind: StringInstrumentType, cellKey?: string, togglePin = false) => {
      const freq = midiToFreq(midi);
      const label = midiToLabel(midi);
      setLastPlayedText(label);

      if (cellKey) {
        setActiveFretCell(cellKey);
        setTimeout(() => setActiveFretCell((prev) => (prev === cellKey ? null : prev)), 220);

        if (togglePin && markChordMode) {
          const currentList = pinnedFretsMap[kind] || [];
          const exists = currentList.includes(cellKey);
          const nextList = exists
            ? currentList.filter((item) => item !== cellKey)
            : [...currentList, cellKey];
          setPinnedFretsMap({
            ...pinnedFretsMap,
            [kind]: nextList,
          });
        }
      }

      try {
        const actx = getAudioContext();
        const now = actx.currentTime;
        const osc = actx.createOscillator();
        const overtone = actx.createOscillator();
        const filter = actx.createBiquadFilter();
        const gain = actx.createGain();

        if (kind === "baixo") {
          osc.type = "triangle";
          overtone.type = "sine";
          osc.frequency.setValueAtTime(freq, now);
          overtone.frequency.setValueAtTime(freq * 2, now);
          filter.type = "lowpass";
          filter.frequency.setValueAtTime(520, now);
          filter.frequency.exponentialRampToValueAtTime(180, now + 0.45);
          gain.gain.setValueAtTime(0.001, now);
          gain.gain.linearRampToValueAtTime(0.45, now + 0.015);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
        } else if (kind === "ukulele") {
          osc.type = "triangle";
          overtone.type = "sine";
          osc.frequency.setValueAtTime(freq, now);
          overtone.frequency.setValueAtTime(freq * 2, now);
          filter.type = "lowpass";
          filter.frequency.setValueAtTime(3400, now);
          filter.frequency.exponentialRampToValueAtTime(1200, now + 0.35);
          gain.gain.setValueAtTime(0.001, now);
          gain.gain.linearRampToValueAtTime(0.28, now + 0.008);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
        } else if (kind === "guitarra") {
          osc.type = electricDrive ? "sawtooth" : "triangle";
          overtone.type = "square";
          osc.frequency.setValueAtTime(freq, now);
          overtone.frequency.setValueAtTime(freq * 2, now);
          filter.type = "lowpass";
          filter.frequency.setValueAtTime(electricDrive ? 2900 : 2200, now);
          filter.frequency.exponentialRampToValueAtTime(electricDrive ? 1100 : 750, now + 0.65);
          gain.gain.setValueAtTime(0.001, now);
          gain.gain.linearRampToValueAtTime(electricDrive ? 0.24 : 0.28, now + 0.01);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 1.0);
        } else {
          osc.type = "sawtooth";
          overtone.type = "triangle";
          osc.frequency.setValueAtTime(freq, now);
          overtone.frequency.setValueAtTime(freq * 2, now);
          filter.type = "lowpass";
          filter.frequency.setValueAtTime(2100, now);
          filter.frequency.exponentialRampToValueAtTime(520, now + 0.55);
          gain.gain.setValueAtTime(0.001, now);
          gain.gain.linearRampToValueAtTime(0.26, now + 0.01);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 1.05);
        }

        const overtoneGain = actx.createGain();
        overtoneGain.gain.setValueAtTime(kind === "baixo" ? 0.12 : 0.16, now);

        osc.connect(filter);
        overtone.connect(overtoneGain);
        overtoneGain.connect(filter);
        filter.connect(gain);
        gain.connect(actx.destination);

        const stopAt = now + (kind === "ukulele" ? 0.6 : 1.1);
        osc.start(now);
        overtone.start(now);
        osc.stop(stopAt);
        overtone.stop(stopAt);
      } catch (err) {
        console.warn("Erro ao sintetizar corda:", err);
      }
    },
    [getAudioContext, electricDrive, markChordMode, pinnedFretsMap, setPinnedFretsMap]
  );

  const playChordStrum = useCallback(
    (
      strings: StringConfig[],
      frets: number[],
      kind: "violao" | "guitarra" | "ukulele",
      chordName: string
    ) => {
      setLastPlayedText(`Acorde ${chordName}`);
      const nextCells: string[] = [];
      strings.forEach((_, sIdx) => {
        if (frets[sIdx] >= 0) nextCells.push(`${sIdx}-${frets[sIdx]}`);
      });
      setPinnedFretsMap({
        ...pinnedFretsMap,
        [kind]: nextCells,
      });

      const order = [...strings.keys()].reverse();
      let step = 0;
      order.forEach((strIdx) => {
        const fret = frets[strIdx];
        if (fret >= 0) {
          const delay = step * 35;
          step += 1;
          setTimeout(() => {
            playPluckedString(strings[strIdx].midi + fret, kind, `${strIdx}-${fret}`, false);
          }, delay);
        }
      });
    },
    [playPluckedString, pinnedFretsMap, setPinnedFretsMap]
  );

  const playPinnedChord = useCallback(
    (strings: StringConfig[], kind: StringInstrumentType) => {
      const cells = pinnedFretsMap[kind] || [];
      if (cells.length === 0) return;

      const parsed = cells
        .map((c) => {
          const [s, f] = c.split("-").map(Number);
          return { s, f };
        })
        .filter((p) => !Number.isNaN(p.s) && !Number.isNaN(p.f) && strings[p.s])
        .sort((a, b) => b.s - a.s);

      setLastPlayedText(`Acorde (${parsed.length})`);
      parsed.forEach((item, idx) => {
        setTimeout(() => {
          playPluckedString(strings[item.s].midi + item.f, kind, `${item.s}-${item.f}`, false);
        }, idx * 40);
      });
    },
    [pinnedFretsMap, playPluckedString]
  );

  const playDrumPiece = useCallback(
    (piece: DrumPieceId) => {
      const padInfo = DRUM_PADS.find((p) => p.id === piece);
      setActiveDrumPad(piece);
      setLastPlayedText(padInfo?.name || piece);
      setTimeout(() => setActiveDrumPad((prev) => (prev === piece ? null : prev)), 140);

      try {
        const actx = getAudioContext();
        const now = actx.currentTime;

        const createNoiseBuffer = (durationSec: number) => {
          const bufferSize = Math.floor(actx.sampleRate * durationSec);
          const buffer = actx.createBuffer(1, bufferSize, actx.sampleRate);
          const data = buffer.getChannelData(0);
          for (let i = 0; i < bufferSize; i++) {
            data[i] = Math.random() * 2 - 1;
          }
          return buffer;
        };

        if (piece === "kick") {
          const osc = actx.createOscillator();
          const gain = actx.createGain();
          osc.type = "sine";
          osc.frequency.setValueAtTime(155, now);
          osc.frequency.exponentialRampToValueAtTime(42, now + 0.14);
          gain.gain.setValueAtTime(0.8, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
          osc.connect(gain);
          gain.connect(actx.destination);
          osc.start(now);
          osc.stop(now + 0.35);
        } else if (piece === "snare") {
          const noise = actx.createBufferSource();
          noise.buffer = createNoiseBuffer(0.24);
          const filter = actx.createBiquadFilter();
          filter.type = "highpass";
          filter.frequency.setValueAtTime(1100, now);
          const noiseGain = actx.createGain();
          noiseGain.gain.setValueAtTime(0.45, now);
          noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
          noise.connect(filter);
          filter.connect(noiseGain);
          noiseGain.connect(actx.destination);
          noise.start(now);

          const body = actx.createOscillator();
          const bodyGain = actx.createGain();
          body.type = "triangle";
          body.frequency.setValueAtTime(190, now);
          body.frequency.exponentialRampToValueAtTime(110, now + 0.08);
          bodyGain.gain.setValueAtTime(0.35, now);
          bodyGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
          body.connect(bodyGain);
          bodyGain.connect(actx.destination);
          body.start(now);
          body.stop(now + 0.16);
        } else if (piece === "hihat" || piece === "crash") {
          const dur = piece === "crash" ? 0.85 : 0.11;
          const noise = actx.createBufferSource();
          noise.buffer = createNoiseBuffer(dur);
          const filter = actx.createBiquadFilter();
          filter.type = "highpass";
          filter.frequency.setValueAtTime(piece === "crash" ? 4200 : 6800, now);
          const gain = actx.createGain();
          gain.gain.setValueAtTime(piece === "crash" ? 0.35 : 0.25, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
          noise.connect(filter);
          filter.connect(gain);
          gain.connect(actx.destination);
          noise.start(now);
        } else {
          const startFreq = piece === "tom1" ? 220 : piece === "tom2" ? 165 : 112;
          const endFreq = piece === "tom1" ? 105 : piece === "tom2" ? 80 : 54;
          const osc = actx.createOscillator();
          const gain = actx.createGain();
          osc.type = "triangle";
          osc.frequency.setValueAtTime(startFreq, now);
          osc.frequency.exponentialRampToValueAtTime(endFreq, now + 0.22);
          gain.gain.setValueAtTime(0.55, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
          osc.connect(gain);
          gain.connect(actx.destination);
          osc.start(now);
          osc.stop(now + 0.36);
        }
      } catch (err) {
        console.warn("Erro ao sintetizar bateria:", err);
      }
    },
    [getAudioContext]
  );

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }

      if (selectedInstrument === "teclado") {
        if (e.code === "Space") {
          e.preventDefault();
          setIsSustainActive(true);
          return;
        }
        const upperKey = e.key.toUpperCase();
        const matched = PIANO_KEYS.find((k) => k.keyChar === upperKey);
        if (matched && !e.repeat) playPianoNote(matched.note, matched.midi);
      } else if (selectedInstrument === "bateria") {
        const upperKey = e.key.toUpperCase();
        const pad = DRUM_PADS.find((p) => p.keyChar === upperKey);
        if (pad && !e.repeat) playDrumPiece(pad.id);
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (selectedInstrument === "teclado" && e.code === "Space") {
        setIsSustainActive(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
    };
  }, [selectedInstrument, playPianoNote, playDrumPiece]);

  const renderCompactFretboard = (
    strings: StringConfig[],
    kind: StringInstrumentType,
    chords?: Array<{ name: string; frets: number[] }>
  ) => {
    const frets = [0, 1, 2, 3, 4, 5, 6];
    const pinnedList = pinnedFretsMap[kind] || [];

    const neckTheme =
      kind === "violao"
        ? "bg-[#24160e] border-amber-900/60"
        : kind === "guitarra"
        ? "bg-slate-900 border-slate-700"
        : kind === "ukulele"
        ? "bg-[#311d11] border-orange-900/50"
        : "bg-zinc-900 border-zinc-700";

    const pinnedBadge =
      kind === "violao"
        ? "bg-amber-400 text-slate-950 ring-2 ring-amber-200 font-extrabold"
        : kind === "guitarra"
        ? "bg-sky-400 text-slate-950 ring-2 ring-sky-200 font-extrabold"
        : kind === "ukulele"
        ? "bg-orange-400 text-slate-950 ring-2 ring-orange-200 font-extrabold"
        : "bg-emerald-400 text-slate-950 ring-2 ring-emerald-200 font-extrabold";

    return (
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex flex-wrap items-center gap-1">
            {chords &&
              chords.map((chord) => (
                <button
                  key={chord.name}
                  type="button"
                  onClick={() =>
                    playChordStrum(
                      strings,
                      chord.frets,
                      kind as "violao" | "guitarra" | "ukulele",
                      chord.name
                    )
                  }
                  className={`px-2 py-0.5 rounded-md border text-[11px] font-bold cursor-pointer transition-colors ${
                    isLight
                      ? "bg-slate-100 hover:bg-slate-200 border-slate-300 text-slate-800"
                      : "bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-100"
                  }`}
                >
                  {chord.name}
                </button>
              ))}

            {kind === "guitarra" && (
              <button
                type="button"
                onClick={() => setElectricDrive((prev) => !prev)}
                className={`px-2 py-0.5 rounded-md border text-[11px] font-bold cursor-pointer ${
                  electricDrive
                    ? "bg-rose-600 text-white border-rose-600"
                    : isLight
                    ? "bg-slate-100 border-slate-300 text-slate-700"
                    : "bg-slate-800 border-slate-700 text-slate-300"
                }`}
              >
                {electricDrive ? "Drive ON" : "Limpo"}
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setMarkChordMode((p) => !p)}
              className={`px-2 py-0.5 rounded-md border text-[10.5px] font-bold flex items-center gap-1 cursor-pointer ${
                markChordMode
                  ? isLight
                    ? "bg-amber-50 border-amber-300 text-amber-800"
                    : "bg-amber-500/20 border-amber-400/60 text-amber-200"
                  : isLight
                  ? "bg-slate-100 border-slate-300 text-slate-600"
                  : "bg-slate-950 border-slate-700 text-slate-400"
              }`}
              title="Mantém as notas apertadas destacadas no braço para explicar acordes"
            >
              <Pin className="w-2.5 h-2.5" />
              {markChordMode ? "Destacar Notas: ON" : "Toque Livre"}
            </button>

            {pinnedList.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => playPinnedChord(strings, kind)}
                  className="px-2 py-0.5 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-[10.5px] font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Play className="w-2.5 h-2.5" />
                  Tocar ({pinnedList.length})
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setPinnedFretsMap({
                      ...pinnedFretsMap,
                      [kind]: [],
                    })
                  }
                  className={`px-2 py-0.5 rounded-md border text-[10.5px] font-bold flex items-center gap-1 cursor-pointer ${
                    isLight
                      ? "bg-slate-100 hover:bg-slate-200 border-slate-300 text-slate-700"
                      : "bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200"
                  }`}
                >
                  <Eraser className="w-2.5 h-2.5" />
                  Limpar
                </button>
              </>
            )}

            {lastPlayedText && (
              <span
                className={`text-[10.5px] font-mono font-bold tabular-nums ${
                  isLight ? "text-slate-600" : "text-slate-300"
                }`}
              >
                {lastPlayedText}
              </span>
            )}
          </div>
        </div>

        {/* Smaller Compact Neck */}
        <div className={`rounded-xl border ${neckTheme} p-1.5 overflow-x-auto`}>
          <div className="min-w-[400px] space-y-0.5">
            <div className="grid grid-cols-8 gap-1 text-[9px] font-mono text-slate-300 pb-0.5">
              <div className="text-left pl-1 font-semibold">Corda</div>
              {frets.map((f) => (
                <div key={f} className="text-center font-semibold">
                  {f === 0 ? "Solta" : `C.${f}`}
                </div>
              ))}
            </div>

            {strings.map((str, sIdx) => {
              const thicknessClass =
                kind === "baixo"
                  ? sIdx === 0
                    ? "h-[1.5px]"
                    : sIdx === 1
                    ? "h-[2px]"
                    : sIdx === 2
                    ? "h-[2.5px]"
                    : "h-[3px]"
                  : sIdx < 2
                  ? "h-[1px]"
                  : "h-[1.5px]";

              return (
                <div key={str.label} className="grid grid-cols-8 gap-1 items-center">
                  <button
                    type="button"
                    onClick={() => playPluckedString(str.midi, kind, `${sIdx}-0`, true)}
                    className="text-left pl-1 py-0.5 rounded bg-black/50 hover:bg-black/70 text-[9.5px] font-bold text-slate-100 border border-white/10 cursor-pointer truncate"
                  >
                    {str.label}
                  </button>

                  {frets.map((fret) => {
                    const midi = str.midi + fret;
                    const noteName = midiToLabel(midi);
                    const cellId = `${sIdx}-${fret}`;
                    const isMomentary = activeFretCell === cellId;
                    const isPinned = pinnedList.includes(cellId);
                    const isHighlighted = isPinned || isMomentary;
                    const isMarkerFret = fret === 3 || fret === 5;

                    return (
                      <button
                        key={fret}
                        type="button"
                        onClick={() => playPluckedString(midi, kind, cellId, true)}
                        className={`relative h-[18px] rounded flex items-center justify-center transition-all cursor-pointer border ${
                          isPinned
                            ? "border-amber-300/90 bg-amber-500/25"
                            : fret === 0
                            ? "border-amber-200/30 bg-black/25 hover:bg-black/45"
                            : isMarkerFret
                            ? "border-white/15 bg-white/[0.05] hover:bg-white/10"
                            : "border-white/10 bg-black/15 hover:bg-white/10"
                        }`}
                        title={`${str.label} · Casa ${fret} (${noteName})`}
                      >
                        <span
                          className={`absolute inset-x-0 top-1/2 -translate-y-1/2 ${thicknessClass} bg-amber-200/50 pointer-events-none`}
                        />
                        <span
                          className={`relative z-10 px-1 rounded text-[8.5px] leading-tight font-bold transition-transform ${
                            isHighlighted
                              ? `${pinnedBadge} scale-105 shadow`
                              : "bg-slate-950/75 text-slate-200"
                          }`}
                        >
                          {noteName}
                        </span>
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-1.5">
      {!hideInstrumentTabs && (
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <div
            className={`inline-flex items-center gap-0.5 p-0.5 rounded-lg overflow-x-auto ${
              isLight ? "bg-slate-100 border border-slate-200" : "bg-slate-950 border border-slate-800"
            }`}
          >
            {INSTRUMENT_TABS.map((inst) => {
              const isSelected = selectedInstrument === inst.id;
              return (
                <button
                  key={inst.id}
                  type="button"
                  onClick={() => {
                    onSelectInstrument(inst.id);
                    setLastPlayedText("");
                  }}
                  className={`px-2 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer flex items-center gap-1 ${
                    isSelected
                      ? isLight
                        ? "bg-white text-slate-900 shadow-sm border border-slate-200"
                        : "bg-blue-600 text-white"
                      : isLight
                      ? "text-slate-600 hover:text-slate-900"
                      : "text-slate-300 hover:text-white"
                  }`}
                >
                  {inst.id === "teclado" && <Piano className="w-3 h-3" />}
                  {(inst.id === "violao" ||
                    inst.id === "guitarra" ||
                    inst.id === "ukulele" ||
                    inst.id === "baixo") && <Guitar className="w-3 h-3" />}
                  {inst.id === "bateria" && <Drum className="w-3 h-3" />}
                  <span>{inst.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* TECLADO — Visualização inspirada diretamente no dock da foto */}
      {selectedInstrument === "teclado" && (
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <button
              type="button"
              onClick={connectMidiKeyboard}
              className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                midiConnected
                  ? "bg-emerald-50 border-emerald-300 text-emerald-800"
                  : isLight
                  ? "bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700"
                  : "bg-slate-950 border-slate-700 text-slate-200"
              }`}
            >
              {midiStatusText}
            </button>

            <div className="flex items-center gap-1.5">
              <div
                className={`inline-flex items-center rounded-lg border ${
                  isLight ? "bg-white border-slate-200 text-slate-700" : "bg-slate-950 border-slate-700 text-slate-200"
                }`}
              >
                <button
                  type="button"
                  onClick={() => setPianoOctave((o) => Math.max(o - 1, -2))}
                  className="p-1 hover:bg-slate-100/80 rounded-l-lg cursor-pointer"
                  title="Descer uma oitava"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <span className="px-1.5 text-[10.5px] font-mono tabular-nums font-bold">
                  Oit {pianoOctave >= 0 ? `+${pianoOctave}` : pianoOctave}
                </span>
                <button
                  type="button"
                  onClick={() => setPianoOctave((o) => Math.min(o + 1, 2))}
                  className="p-1 hover:bg-slate-100/80 rounded-r-lg cursor-pointer"
                  title="Subir uma oitava"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => setIsSustainActive((prev) => !prev)}
                className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer flex items-center gap-1 whitespace-nowrap ${
                  isSustainActive
                    ? "bg-emerald-600 text-white border-emerald-600"
                    : isLight
                    ? "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100"
                    : "bg-slate-950 border-slate-700 text-slate-300"
                }`}
              >
                <span>• Pedal</span>
              </button>

              {lastPlayedText && (
                <span
                  className={`px-2 py-0.5 rounded text-[10.5px] font-mono font-bold tabular-nums flex items-center gap-1 ${
                    isLight ? "text-emerald-700 bg-emerald-50" : "text-emerald-300 bg-slate-950"
                  }`}
                >
                  <SlidersHorizontal className="w-3 h-3" />
                  {lastPlayedText}
                </span>
              )}
            </div>
          </div>

          <div
            className={`relative h-[88px] rounded-lg border overflow-x-auto select-none ${
              isLight ? "bg-slate-50 border-slate-300" : "bg-slate-950 border-slate-800"
            }`}
          >
            <div className="relative h-full min-w-[480px] flex">
              {WHITE_PIANO_KEYS.map((key) => {
                const isPressed = activeNoteLabel === key.note;
                const displayLabel = midiToLabel(key.midi + pianoOctave * 12);
                return (
                  <button
                    key={key.note}
                    type="button"
                    onMouseDown={() => playPianoNote(key.note, key.midi)}
                    className={`flex-1 h-full border-r last:border-r-0 border-slate-300 flex flex-col justify-end items-center pb-1 transition-colors cursor-pointer ${
                      isPressed
                        ? "bg-lime-500 text-white"
                        : "bg-white hover:bg-slate-100 text-slate-700"
                    }`}
                  >
                    <span
                      className={`text-[9px] font-bold tabular-nums ${
                        isPressed ? "text-white" : "text-slate-500"
                      }`}
                    >
                      {displayLabel}
                    </span>
                  </button>
                );
              })}

              {BLACK_PIANO_KEYS.map((key) => {
                const isPressed = activeNoteLabel === key.note;
                const leftPercent = ((key.offset + 0.5) / 30) * 100;
                return (
                  <button
                    key={key.note}
                    type="button"
                    onMouseDown={(e) => {
                      e.stopPropagation();
                      playPianoNote(key.note, key.midi);
                    }}
                    style={{ left: `${leftPercent}%` }}
                    className={`absolute top-0 h-[58%] w-[3.6%] -translate-x-1/2 rounded-b border border-slate-800 z-20 flex items-end justify-center pb-0.5 text-[7.5px] font-bold text-white cursor-pointer transition-colors ${
                      isPressed ? "bg-lime-600" : "bg-slate-900 hover:bg-slate-800"
                    }`}
                    title={midiToLabel(key.midi + pianoOctave * 12)}
                  />
                );
              })}
            </div>
          </div>
        </div>
      )}

      {selectedInstrument === "violao" &&
        renderCompactFretboard(GUITAR_STRINGS, "violao", ACOUSTIC_CHORDS)}

      {selectedInstrument === "guitarra" &&
        renderCompactFretboard(GUITAR_STRINGS, "guitarra", ELECTRIC_CHORDS)}

      {selectedInstrument === "ukulele" &&
        renderCompactFretboard(UKULELE_STRINGS, "ukulele", UKULELE_CHORDS)}

      {selectedInstrument === "baixo" && renderCompactFretboard(BASS_STRINGS, "baixo")}

      {selectedInstrument === "bateria" && (
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span
              className={`font-semibold flex items-center gap-1.5 ${
                isLight ? "text-slate-700" : "text-slate-300"
              }`}
            >
              <Volume2 className="w-3.5 h-3.5 text-blue-600" />
              Pads da Bateria (teclas A S D F G H J)
            </span>
            <span className={`font-mono text-[11px] ${isLight ? "text-slate-600" : "text-slate-300"}`}>
              {lastPlayedText || "Pronta"}
            </span>
          </div>

          <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5">
            {DRUM_PADS.map((pad) => {
              const isHit = activeDrumPad === pad.id;
              return (
                <button
                  key={pad.id}
                  type="button"
                  onMouseDown={() => playDrumPiece(pad.id)}
                  className={`h-[70px] rounded-xl border flex flex-col items-center justify-center gap-1 transition-all cursor-pointer select-none ${
                    isLight ? pad.lightAccent : pad.darkAccent
                  } ${isHit ? "scale-95 ring-2 ring-blue-500 shadow-md" : "hover:brightness-95"}`}
                >
                  <span className="text-[10.5px] font-extrabold uppercase">{pad.name}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[9px] font-mono ${
                      isLight ? "bg-white/90 text-slate-800 border border-black/10" : "bg-black/40 text-white"
                    }`}
                  >
                    {pad.keyChar}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
