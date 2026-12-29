import React, { useState, useEffect, useRef, useCallback } from "react";
import { Button } from "./ui/button";
import {
  Play,
  Square,
  Minus,
  Plus,
  Mic,
  MicOff,
  Volume2,
  CheckCircle2,
  ArrowUp,
  ArrowDown,
  Clock,
  Sliders,
  Music2,
  Hand
} from "lucide-react";
import {
  ALL_TIME_SIGNATURES,
  SIMPLE_TIME_SIGNATURES,
  COMPOUND_TIME_SIGNATURES,
  IRREGULAR_TIME_SIGNATURES,
  SUBDIVISION_OPTIONS,
  buildCustomTimeSignature,
  getSecondaryAccentBeats,
  type MeterCategory,
  type TimeSignatureSpec,
} from "../lib/metronomeConfig";

const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

const INSTRUMENT_TUNINGS: Array<{
  id: string;
  label: string;
  strings: Array<{ stringLabel: string; note: string; freq: number }>;
}> = [
  {
    id: "guitar",
    label: "Violão / Guitarra",
    strings: [
      { stringLabel: "6ª", note: "E2", freq: 82.41 },
      { stringLabel: "5ª", note: "A2", freq: 110.0 },
      { stringLabel: "4ª", note: "D3", freq: 146.83 },
      { stringLabel: "3ª", note: "G3", freq: 196.0 },
      { stringLabel: "2ª", note: "B3", freq: 246.94 },
      { stringLabel: "1ª", note: "E4", freq: 329.63 }
    ]
  },
  {
    id: "bass",
    label: "Contrabaixo",
    strings: [
      { stringLabel: "4ª", note: "E1", freq: 41.2 },
      { stringLabel: "3ª", note: "A1", freq: 55.0 },
      { stringLabel: "2ª", note: "D2", freq: 73.42 },
      { stringLabel: "1ª", note: "G2", freq: 98.0 }
    ]
  },
  {
    id: "ukulele",
    label: "Ukulele",
    strings: [
      { stringLabel: "4ª", note: "G4", freq: 392.0 },
      { stringLabel: "3ª", note: "C4", freq: 261.63 },
      { stringLabel: "2ª", note: "E4", freq: 329.63 },
      { stringLabel: "1ª", note: "A4", freq: 440.0 }
    ]
  },
  {
    id: "violin",
    label: "Violino",
    strings: [
      { stringLabel: "4ª", note: "G3", freq: 196.0 },
      { stringLabel: "3ª", note: "D4", freq: 293.66 },
      { stringLabel: "2ª", note: "A4", freq: 440.0 },
      { stringLabel: "1ª", note: "E5", freq: 659.25 }
    ]
  }
];

function getTempoLabel(bpm: number): string {
  if (bpm < 60) return "Largo";
  if (bpm < 76) return "Adagio";
  if (bpm < 108) return "Andante";
  if (bpm < 120) return "Moderato";
  if (bpm < 156) return "Allegro";
  if (bpm < 180) return "Vivace";
  return "Presto";
}

function detectPitchYIN(buffer: Float32Array, sampleRate: number): number {
  const size = buffer.length;

  // Remove DC offset and measure RMS signal level
  let mean = 0;
  for (let i = 0; i < size; i++) {
    mean += buffer[i];
  }
  mean /= size;

  let rms = 0;
  const centered = new Float32Array(size);
  for (let i = 0; i < size; i++) {
    const val = buffer[i] - mean;
    centered[i] = val;
    rms += val * val;
  }
  rms = Math.sqrt(rms / size);
  if (rms < 0.008) return -1;

  // YIN difference function over equal-length half-buffer windows (zero decay bias)
  const halfSize = Math.floor(size / 2);
  const minTau = Math.max(8, Math.floor(sampleRate / 1200));
  const maxTau = Math.min(halfSize - 1, Math.ceil(sampleRate / 35));
  if (maxTau <= minTau) return -1;

  const yinBuffer = new Float32Array(maxTau + 1);
  yinBuffer[0] = 1;

  let runningSum = 0;
  for (let tau = 1; tau <= maxTau; tau++) {
    let diff = 0;
    for (let j = 0; j < halfSize; j++) {
      const delta = centered[j] - centered[j + tau];
      diff += delta * delta;
    }
    runningSum += diff;
    // Cumulative mean normalized difference function (CMNDF)
    yinBuffer[tau] = runningSum > 0 ? (diff * tau) / runningSum : 1;
  }

  // Find first dip below confidence threshold to lock onto fundamental frequency
  const threshold = 0.16;
  let bestTau = -1;
  for (let tau = minTau; tau < maxTau; tau++) {
    if (yinBuffer[tau] < threshold) {
      while (tau + 1 <= maxTau && yinBuffer[tau + 1] < yinBuffer[tau]) {
        tau++;
      }
      bestTau = tau;
      break;
    }
  }

  // Fallback for softer acoustic decay if a very clear periodic valley still exists
  if (bestTau === -1) {
    let minVal = 0.24;
    for (let tau = minTau; tau < maxTau; tau++) {
      if (yinBuffer[tau] < minVal) {
        minVal = yinBuffer[tau];
        bestTau = tau;
      }
    }
    if (bestTau !== -1) {
      while (bestTau + 1 <= maxTau && yinBuffer[bestTau + 1] < yinBuffer[bestTau]) {
        bestTau++;
      }
    }
  }

  if (bestTau <= 0) return -1;

  // Sub-sample parabolic interpolation around the local minimum
  let refinedTau = bestTau;
  if (bestTau > minTau && bestTau < maxTau) {
    const s0 = yinBuffer[bestTau - 1];
    const s1 = yinBuffer[bestTau];
    const s2 = yinBuffer[bestTau + 1];
    const denom = 2 * (s0 + s2 - 2 * s1);
    if (denom > 0) {
      const shift = (s0 - s2) / denom;
      if (Math.abs(shift) <= 1) {
        refinedTau = bestTau + shift;
      }
    }
  }

  const freq = sampleRate / refinedTau;
  if (!Number.isFinite(freq) || freq < 35 || freq > 1200) return -1;
  return freq;
}

function frequencyToNoteInfo(freq: number, a4Ref: number) {
  const midiFloat = 12 * Math.log2(freq / a4Ref) + 69;
  const midi = Math.round(midiFloat);
  const cents = Math.round((midiFloat - midi) * 100);
  const noteName = NOTE_NAMES[((midi % 12) + 12) % 12];
  const octave = Math.floor(midi / 12) - 1;
  return { noteName, octave, cents, targetFreq: a4Ref * Math.pow(2, (midi - 69) / 12) };
}

interface PracticeToolsPanelProps {
  compact?: boolean;
  initialTool?: "both" | "metronome" | "tuner";
}

export function PracticeToolsPanel({ compact = false, initialTool = "both" }: PracticeToolsPanelProps) {
  // ===== Shared AudioContext =====
  const audioCtxRef = useRef<AudioContext | null>(null);
  const getAudioContext = useCallback(() => {
    if (!audioCtxRef.current || audioCtxRef.current.state === "closed") {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      audioCtxRef.current = new AudioCtx();
    }
    if (audioCtxRef.current.state === "suspended") {
      audioCtxRef.current.resume().catch(() => {});
    }
    return audioCtxRef.current;
  }, []);

  // ===== Metronome State =====
  const [isPlaying, setIsPlaying] = useState(false);
  const [bpm, setBpm] = useState(90);
  const [meterTab, setMeterTab] = useState<MeterCategory>("simples");
  const [timeSignature, setTimeSignature] = useState<TimeSignatureSpec>(
    () => ALL_TIME_SIGNATURES.find((s) => s.id === "4/4") || SIMPLE_TIME_SIGNATURES[3]
  );
  const [customNumerator, setCustomNumerator] = useState(5);
  const [customDenominator, setCustomDenominator] = useState<1 | 2 | 4 | 8 | 16>(4);
  const [subdivision, setSubdivision] = useState<number>(1);
  const [currentBeat, setCurrentBeat] = useState(0);
  const [currentSubBeat, setCurrentSubBeat] = useState(0);
  const [volume, setVolume] = useState(80);
  const [soundProfile, setSoundProfile] = useState<"classic" | "wood" | "soft">("classic");
  const tapTimesRef = useRef<number[]>([]);
  const schedulerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rafVisualRef = useRef<number | null>(null);
  const autoCompoundSubRef = useRef(false);

  const beatsPerBar = timeSignature.beatsPerBar;
  const secondaryAccents = React.useMemo(
    () => getSecondaryAccentBeats(timeSignature),
    [timeSignature]
  );

  // Keep live parameters in refs so re-renders or slider drags NEVER restart the audio scheduler
  const bpmRef = useRef(bpm);
  const beatsPerBarRef = useRef(beatsPerBar);
  const subdivisionRef = useRef(subdivision);
  const secondaryAccentsRef = useRef(secondaryAccents);
  const volumeRef = useRef(volume);
  const soundProfileRef = useRef(soundProfile);

  bpmRef.current = bpm;
  beatsPerBarRef.current = beatsPerBar;
  subdivisionRef.current = subdivision;
  secondaryAccentsRef.current = secondaryAccents;
  volumeRef.current = volume;
  soundProfileRef.current = soundProfile;

  const handleSelectTimeSignature = useCallback(
    (spec: TimeSignatureSpec) => {
      const wasCompound = timeSignature.category === "composto";
      const isNextCompound = spec.category === "composto";
      setTimeSignature(spec);
      if (isNextCompound && !wasCompound && subdivision === 1) {
        setSubdivision(3);
        autoCompoundSubRef.current = true;
      } else if (!isNextCompound && wasCompound && autoCompoundSubRef.current && subdivision === 3) {
        setSubdivision(1);
        autoCompoundSubRef.current = false;
      }
    },
    [timeSignature.category, subdivision]
  );

  const handleSelectSubdivision = useCallback((val: number) => {
    autoCompoundSubRef.current = false;
    setSubdivision(val);
  }, []);

  const scheduleClickAtTime = useCallback(
    (ctx: AudioContext, when: number, level: "downbeat" | "secondary" | "beat" | "sub") => {
      try {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const activeProfile = soundProfileRef.current;
        const activeVolume = volumeRef.current;

        let baseFreq = 880;
        let oscType: OscillatorType = "square";
        let relGain = 0.22;
        let dur = 0.055;

        if (activeProfile === "wood") {
          oscType = "triangle";
          baseFreq =
            level === "downbeat"
              ? 1240
              : level === "secondary"
              ? 980
              : level === "beat"
              ? 800
              : 540;
        } else if (activeProfile === "soft") {
          oscType = "sine";
          baseFreq =
            level === "downbeat"
              ? 920
              : level === "secondary"
              ? 740
              : level === "beat"
              ? 620
              : 430;
        } else {
          oscType = "square";
          baseFreq =
            level === "downbeat"
              ? 1380
              : level === "secondary"
              ? 1060
              : level === "beat"
              ? 880
              : 580;
        }

        if (level === "downbeat") {
          relGain = 0.36;
          dur = 0.065;
        } else if (level === "secondary") {
          relGain = 0.27;
          dur = 0.055;
        } else if (level === "beat") {
          relGain = 0.22;
          dur = 0.05;
        } else {
          relGain = 0.11;
          dur = 0.032;
        }

        const safeWhen = Math.max(when, ctx.currentTime + 0.002);
        osc.type = oscType;
        osc.frequency.setValueAtTime(baseFreq, safeWhen);

        const peakGain = Math.max(0.002, (activeVolume / 100) * relGain);
        gain.gain.setValueAtTime(peakGain, safeWhen);
        gain.gain.exponentialRampToValueAtTime(0.001, safeWhen + dur);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(safeWhen);
        osc.stop(safeWhen + dur + 0.01);
      } catch {
        // Ignore audio scheduling errors
      }
    },
    []
  );

  // Sample-accurate Web Audio lookahead scheduler (never tears down on beat re-renders or live BPM edits)
  useEffect(() => {
    const clearAllTimers = () => {
      if (schedulerTimerRef.current) {
        clearTimeout(schedulerTimerRef.current);
        schedulerTimerRef.current = null;
      }
      if (rafVisualRef.current !== null) {
        cancelAnimationFrame(rafVisualRef.current);
        rafVisualRef.current = null;
      }
    };

    if (!isPlaying) {
      clearAllTimers();
      setCurrentBeat(0);
      setCurrentSubBeat(0);
      return;
    }

    const ctx = getAudioContext();
    const visualQueue: Array<{ time: number; beat: number; sub: number }> = [];
    const lookaheadMs = 25;
    const scheduleAheadTime = 0.14;

    let beatCounter = 0;
    let subCounter = 0;
    let nextNoteTime = ctx.currentTime + 0.04;
    let active = true;
    let lastUiBeat = -1;
    let lastUiSub = -1;

    const scheduler = () => {
      if (!active) return;

      if (ctx.state === "suspended") {
        ctx.resume().catch(() => {});
        nextNoteTime = ctx.currentTime + 0.05;
        schedulerTimerRef.current = setTimeout(scheduler, lookaheadMs);
        return;
      }

      // Recover smoothly if tab was throttled or clock drifted
      if (nextNoteTime < ctx.currentTime - 0.15) {
        nextNoteTime = ctx.currentTime + 0.02;
      }

      const safeBpm = Math.max(30, Math.min(240, bpmRef.current));
      const safeSub = Math.max(1, subdivisionRef.current);
      const safeBeatsPerBar = Math.max(1, beatsPerBarRef.current);
      const secAccents = secondaryAccentsRef.current;
      const secondsPerSub = 60 / safeBpm / safeSub;

      while (nextNoteTime < ctx.currentTime + scheduleAheadTime) {
        if (subCounter >= safeSub) subCounter = 0;
        if (beatCounter >= safeBeatsPerBar) beatCounter = 0;

        const beatNum = beatCounter + 1;
        const subNum = subCounter + 1;

        let level: "downbeat" | "secondary" | "beat" | "sub" = "sub";
        if (subNum === 1) {
          if (beatNum === 1) level = "downbeat";
          else if (secAccents.has(beatNum)) level = "secondary";
          else level = "beat";
        }

        scheduleClickAtTime(ctx, nextNoteTime, level);
        visualQueue.push({ time: nextNoteTime, beat: beatNum, sub: subNum });

        nextNoteTime += secondsPerSub;
        subCounter++;
        if (subCounter >= safeSub) {
          subCounter = 0;
          beatCounter = (beatCounter + 1) % safeBeatsPerBar;
        }
      }

      schedulerTimerRef.current = setTimeout(scheduler, lookaheadMs);
    };

    const drawVisualBeat = () => {
      if (!active) return;
      const now = ctx.currentTime;
      let latestBeat = lastUiBeat;
      let latestSub = lastUiSub;

      while (visualQueue.length > 0 && visualQueue[0].time <= now + 0.015) {
        const item = visualQueue.shift()!;
        latestBeat = item.beat;
        latestSub = item.sub;
      }

      if (latestBeat !== lastUiBeat) {
        lastUiBeat = latestBeat;
        setCurrentBeat(latestBeat);
      }
      if (latestSub !== lastUiSub) {
        lastUiSub = latestSub;
        setCurrentSubBeat(latestSub);
      }

      rafVisualRef.current = requestAnimationFrame(drawVisualBeat);
    };

    scheduler();
    rafVisualRef.current = requestAnimationFrame(drawVisualBeat);

    return () => {
      active = false;
      clearAllTimers();
    };
  }, [isPlaying, getAudioContext, scheduleClickAtTime]);

  const handleTapTempo = () => {
    const now = performance.now();
    const recent = tapTimesRef.current.filter((t) => now - t < 2500);
    recent.push(now);
    tapTimesRef.current = recent;

    if (recent.length >= 2) {
      const intervals: number[] = [];
      for (let i = 1; i < recent.length; i++) {
        intervals.push(recent[i] - recent[i - 1]);
      }
      const avgMs = intervals.reduce((a, b) => a + b, 0) / intervals.length;
      const calculatedBpm = Math.round(60000 / avgMs);
      setBpm(Math.max(30, Math.min(240, calculatedBpm)));
    }
  };

  // ===== Tuner State =====
  const [isTunerActive, setIsTunerActive] = useState(false);
  const [tunerError, setTunerError] = useState<string | null>(null);
  const [a4Reference, setA4Reference] = useState<440 | 432>(440);
  const [detectedFreq, setDetectedFreq] = useState<number | null>(null);
  const [detectedNote, setDetectedNote] = useState<{
    noteName: string;
    octave: number;
    cents: number;
    targetFreq: number;
  } | null>(null);
  const [selectedInstrument, setSelectedInstrument] = useState("guitar");
  const [playingRefNote, setPlayingRefNote] = useState<string | null>(null);
  const [refVolume, setRefVolume] = useState(100);

  const micStreamRef = useRef<MediaStream | null>(null);
  const tunerAudioCtxRef = useRef<AudioContext | null>(null);
  const tunerRafRef = useRef<number | null>(null);
  const recentFreqsRef = useRef<Array<{ freq: number; ts: number }>>([]);
  const refOscRef = useRef<{
    oscs: OscillatorNode[];
    nodes: AudioNode[];
    masterGain: GainNode;
    timer: ReturnType<typeof setTimeout>;
  } | null>(null);
  const refPlayRequestIdRef = useRef(0);

  const stopTunerMic = useCallback(() => {
    if (tunerRafRef.current !== null) {
      cancelAnimationFrame(tunerRafRef.current);
      tunerRafRef.current = null;
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((track) => track.stop());
      micStreamRef.current = null;
    }
    if (tunerAudioCtxRef.current && tunerAudioCtxRef.current.state !== "closed") {
      tunerAudioCtxRef.current.close().catch(() => {});
      tunerAudioCtxRef.current = null;
    }
    recentFreqsRef.current = [];
    setIsTunerActive(false);
    setDetectedFreq(null);
    setDetectedNote(null);
  }, []);

  const startTunerMic = async () => {
    setTunerError(null);
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setTunerError("Seu navegador não permite acesso ao microfone aqui. Use os sons de referência abaixo para afinar de ouvido.");
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          autoGainControl: false,
          noiseSuppression: false
        }
      });
      micStreamRef.current = stream;

      const trackSettings = stream.getAudioTracks()[0]?.getSettings?.();
      const micSampleRate = trackSettings?.sampleRate;
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;

      let tunerCtx: AudioContext;
      try {
        tunerCtx = micSampleRate ? new AudioCtx({ sampleRate: micSampleRate }) : new AudioCtx();
      } catch {
        tunerCtx = new AudioCtx();
      }
      if (tunerCtx.state === "suspended") {
        await tunerCtx.resume().catch(() => {});
      }
      tunerAudioCtxRef.current = tunerCtx;

      const source = tunerCtx.createMediaStreamSource(stream);

      // Isolate musical range (32 Hz - 1250 Hz) to suppress DC rumble and string squeak harmonics
      const highpass = tunerCtx.createBiquadFilter();
      highpass.type = "highpass";
      highpass.frequency.value = 32;
      highpass.Q.value = 0.707;

      const lowpass = tunerCtx.createBiquadFilter();
      lowpass.type = "lowpass";
      lowpass.frequency.value = 1250;
      lowpass.Q.value = 0.707;

      const analyser = tunerCtx.createAnalyser();
      analyser.fftSize = 4096;

      source.connect(highpass);
      highpass.connect(lowpass);
      lowpass.connect(analyser);

      const buffer = new Float32Array(analyser.fftSize);
      recentFreqsRef.current = [];
      setIsTunerActive(true);

      let lastUpdate = 0;
      let lastValidTs = 0;
      const loop = (timestamp: number) => {
        if (!micStreamRef.current) return;
        analyser.getFloatTimeDomainData(buffer);

        if (timestamp - lastUpdate > 50) {
          lastUpdate = timestamp;
          const freq = detectPitchYIN(buffer, tunerCtx.sampleRate);
          if (freq > 0) {
            lastValidTs = timestamp;
            const windowEntries = recentFreqsRef.current.filter((e) => timestamp - e.ts < 350);
            windowEntries.push({ freq, ts: timestamp });
            if (windowEntries.length > 5) {
              windowEntries.shift();
            }
            recentFreqsRef.current = windowEntries;

            const sorted = [...windowEntries].map((e) => e.freq).sort((a, b) => a - b);
            const medianFreq = sorted[Math.floor(sorted.length / 2)];

            setDetectedFreq(medianFreq);
            setDetectedNote(frequencyToNoteInfo(medianFreq, a4Reference));
          } else if (lastValidTs > 0 && timestamp - lastValidTs > 1800) {
            recentFreqsRef.current = [];
            setDetectedFreq(null);
            setDetectedNote(null);
            lastValidTs = 0;
          }
        }
        tunerRafRef.current = requestAnimationFrame(loop);
      };

      tunerRafRef.current = requestAnimationFrame(loop);
    } catch {
      setTunerError("Permissão de microfone negada ou indisponível. Libere o microfone no navegador ou use os sons de referência abaixo.");
      stopTunerMic();
    }
  };

  // Update reference calculation when a4Reference changes while mic is running
  useEffect(() => {
    if (detectedFreq && detectedFreq > 0) {
      setDetectedNote(frequencyToNoteInfo(detectedFreq, a4Reference));
    }
  }, [a4Reference, detectedFreq]);

  const stopReferenceTone = useCallback(() => {
    refPlayRequestIdRef.current += 1;
    if (refOscRef.current) {
      clearTimeout(refOscRef.current.timer);
      refOscRef.current.oscs.forEach((osc) => {
        try {
          osc.stop();
          osc.disconnect();
        } catch {
          // Ignore already stopped
        }
      });
      refOscRef.current.nodes.forEach((node) => {
        try {
          node.disconnect();
        } catch {
          // Ignore disconnect errors
        }
      });
      refOscRef.current = null;
    }
    setPlayingRefNote(null);
  }, []);

  // Update live reference tone volume smoothly if user drags the slider while a note is playing
  useEffect(() => {
    if (refOscRef.current && audioCtxRef.current && audioCtxRef.current.state === "running") {
      try {
        const gainVal = Math.max(0.001, (refVolume / 100) * 1.15);
        refOscRef.current.masterGain.gain.setTargetAtTime(
          gainVal,
          audioCtxRef.current.currentTime,
          0.02
        );
      } catch {
        // Ignore live gain update failure
      }
    }
  }, [refVolume]);

  const playReferenceTone = async (noteKey: string, freq: number, instrumentId: string) => {
    if (playingRefNote === noteKey) {
      stopReferenceTone();
      return;
    }
    stopReferenceTone();

    const requestId = ++refPlayRequestIdRef.current;

    try {
      const ctx = getAudioContext();
      if (ctx.state === "suspended") {
        await ctx.resume().catch(() => {});
      }
      if (refPlayRequestIdRef.current !== requestId) return;

      const now = ctx.currentTime + 0.01;
      const adjustedFreq = freq * (a4Reference / 440);
      const isLowPitch = adjustedFreq < 150;
      const isVeryLowPitch = adjustedFreq < 95;

      // Dynamics compressor acts as loudness maximizer + anti-clipping limiter so small tablet speakers stay loud and clear
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-18, now);
      compressor.knee.setValueAtTime(12, now);
      compressor.ratio.setValueAtTime(8, now);
      compressor.attack.setValueAtTime(0.003, now);
      compressor.release.setValueAtTime(0.15, now);

      const warmthFilter = ctx.createBiquadFilter();
      warmthFilter.type = "lowpass";
      const cutoffHz =
        instrumentId === "bass"
          ? Math.max(1800, Math.min(3600, adjustedFreq * 22))
          : instrumentId === "violin"
          ? Math.min(5200, Math.max(2400, adjustedFreq * 7.5))
          : instrumentId === "ukulele"
          ? Math.min(6000, Math.max(2600, adjustedFreq * 9))
          : Math.min(4800, Math.max(2000, adjustedFreq * 9));
      warmthFilter.frequency.setValueAtTime(cutoffHz, now);
      warmthFilter.Q.setValueAtTime(0.7, now);

      const envelopeGain = ctx.createGain();
      const totalDuration = 4.2;
      const sustainEnd = 3.3;
      const attackTime = instrumentId === "violin" ? 0.065 : 0.015;

      envelopeGain.gain.setValueAtTime(0.001, now);
      envelopeGain.gain.linearRampToValueAtTime(1.0, now + attackTime);
      envelopeGain.gain.linearRampToValueAtTime(0.82, now + sustainEnd);
      envelopeGain.gain.exponentialRampToValueAtTime(0.001, now + totalDuration);

      const masterGain = ctx.createGain();
      const volumeScale = Math.max(0.001, (refVolume / 100) * 1.15);
      masterGain.gain.setValueAtTime(volumeScale, now);

      warmthFilter.connect(envelopeGain);
      envelopeGain.connect(compressor);
      compressor.connect(masterGain);
      masterGain.connect(ctx.destination);

      // Build rich harmonic partials tuned cleanly to integer multiples of adjustedFreq.
      // Low strings (Contrabaixo / low Violão) get extra 2x/3x/4x harmonic energy so small tablet speakers project the pitch clearly.
      const harmonicSpecs: Array<{ mult: number; type: OscillatorType; weight: number }> =
        instrumentId === "bass"
          ? [
              { mult: 1, type: "triangle", weight: 0.72 },
              { mult: 2, type: "sawtooth", weight: 0.58 },
              { mult: 3, type: "triangle", weight: 0.42 },
              { mult: 4, type: "sine", weight: 0.24 },
            ]
          : instrumentId === "violin"
          ? [
              { mult: 1, type: "sawtooth", weight: 0.65 },
              { mult: 2, type: "triangle", weight: 0.36 },
              { mult: 3, type: "sine", weight: 0.22 },
            ]
          : instrumentId === "ukulele"
          ? [
              { mult: 1, type: "triangle", weight: 0.75 },
              { mult: 2, type: "sine", weight: 0.42 },
              { mult: 3, type: "sine", weight: 0.22 },
            ]
          : [
              // guitar (Violão / Guitarra)
              { mult: 1, type: "sawtooth", weight: isVeryLowPitch ? 0.62 : 0.72 },
              { mult: 2, type: "triangle", weight: isLowPitch ? 0.54 : 0.4 },
              { mult: 3, type: "sine", weight: isLowPitch ? 0.34 : 0.24 },
              ...(isLowPitch ? [{ mult: 4, type: "sine" as OscillatorType, weight: 0.18 }] : []),
            ];

      const oscs: OscillatorNode[] = [];
      const nodes: AudioNode[] = [warmthFilter, envelopeGain, compressor, masterGain];

      for (const spec of harmonicSpecs) {
        const osc = ctx.createOscillator();
        const pGain = ctx.createGain();
        osc.type = spec.type;
        osc.frequency.setValueAtTime(adjustedFreq * spec.mult, now);
        pGain.gain.setValueAtTime(spec.weight, now);
        osc.connect(pGain);
        pGain.connect(warmthFilter);
        osc.start(now);
        osc.stop(now + totalDuration + 0.05);
        oscs.push(osc);
        nodes.push(pGain);
      }

      const timer = setTimeout(() => {
        if (refPlayRequestIdRef.current === requestId) {
          setPlayingRefNote((curr) => (curr === noteKey ? null : curr));
          refOscRef.current = null;
        }
      }, Math.round((totalDuration + 0.06) * 1000));

      refOscRef.current = { oscs, nodes, masterGain, timer };
      setPlayingRefNote(noteKey);
    } catch {
      setPlayingRefNote(null);
    }
  };

  // Cleanup everything on unmount
  useEffect(() => {
    return () => {
      if (schedulerTimerRef.current) clearTimeout(schedulerTimerRef.current);
      if (rafVisualRef.current !== null) cancelAnimationFrame(rafVisualRef.current);
      stopTunerMic();
      stopReferenceTone();
      if (audioCtxRef.current && audioCtxRef.current.state !== "closed") {
        audioCtxRef.current.close().catch(() => {});
      }
    };
  }, [stopTunerMic, stopReferenceTone]);

  const currentInstrument = INSTRUMENT_TUNINGS.find((inst) => inst.id === selectedInstrument) || INSTRUMENT_TUNINGS[0];
  const isInTune = detectedNote ? Math.abs(detectedNote.cents) <= 5 : false;
  const isFlat = detectedNote ? detectedNote.cents < -5 : false;
  const clampedNeedlePercent = detectedNote
    ? Math.max(0, Math.min(100, 50 + detectedNote.cents))
    : 50;

  return (
    <div className={compact ? "space-y-4" : "grid grid-cols-1 lg:grid-cols-2 gap-6"}>
      {/* ===== METRÔNOMO ===== */}
      {(initialTool === "both" || initialTool === "metronome") && (
        <div className="rounded-3xl bg-zinc-900 border border-zinc-800 p-6 md:p-8 flex flex-col justify-between space-y-6 shadow-xl">
          <div className="space-y-5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center shrink-0">
                  <Clock className="h-5 w-5 text-amber-400" />
                </div>
                <div>
                  <h3 className="text-lg md:text-xl font-black text-white uppercase tracking-tight">
                    Metrônomo de Estudo
                  </h3>
                  <p className="text-xs text-zinc-400">
                    Pratique ritmo e precisão no seu tempo
                  </p>
                </div>
              </div>
              <span className="text-xs font-bold text-amber-400 uppercase tracking-wider">
                {getTempoLabel(bpm)}
              </span>
            </div>

            {/* Visor de BPM + Botões rápidos */}
            <div className="rounded-2xl bg-zinc-950 border border-zinc-800 p-6 space-y-5">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setBpm((v) => Math.max(30, v - 5))}
                    className="h-10 px-3 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs font-bold text-zinc-200 cursor-pointer tabular-nums"
                    title="Diminuir 5 BPM"
                  >
                    -5
                  </button>
                  <button
                    type="button"
                    onClick={() => setBpm((v) => Math.max(30, v - 1))}
                    className="h-10 w-10 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 flex items-center justify-center text-zinc-200 cursor-pointer"
                    title="Diminuir 1 BPM"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                </div>

                <div className="text-center">
                  <div className="text-4xl md:text-5xl font-black text-white font-mono tabular-nums leading-none">
                    {bpm}
                  </div>
                  <div className="text-[11px] font-bold text-zinc-400 uppercase tracking-widest mt-1">
                    BPM
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setBpm((v) => Math.min(240, v + 1))}
                    className="h-10 w-10 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 flex items-center justify-center text-zinc-200 cursor-pointer"
                    title="Aumentar 1 BPM"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setBpm((v) => Math.min(240, v + 5))}
                    className="h-10 px-3 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs font-bold text-zinc-200 cursor-pointer tabular-nums"
                    title="Aumentar 5 BPM"
                  >
                    +5
                  </button>
                </div>
              </div>

              {/* Slider explícito de andamento */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs text-zinc-400 font-medium">
                  <span>Andamento</span>
                  <span className="font-mono tabular-nums text-zinc-200">{bpm} BPM</span>
                </div>
                <input
                  type="range"
                  min={30}
                  max={240}
                  value={bpm}
                  onChange={(e) => setBpm(Number(e.target.value))}
                  aria-label="Andamento em BPM"
                  className="w-full accent-amber-400 cursor-pointer"
                />
                <div className="flex items-center justify-between gap-2 pt-1">
                  {[60, 80, 100, 120, 140].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setBpm(preset)}
                      className={`flex-1 py-1.5 rounded-lg text-xs font-bold tabular-nums transition-colors cursor-pointer ${
                        bpm === preset
                          ? "bg-amber-500/20 text-amber-300 border border-amber-500/40"
                          : "bg-zinc-900 text-zinc-400 hover:text-white border border-zinc-800"
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              {/* Indicador visual dos tempos do compasso + subdivisão */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold">
                  <span className="text-amber-400 font-mono">
                    {timeSignature.label}
                  </span>
                  <span className="text-zinc-400 truncate">
                    {timeSignature.description}
                  </span>
                </div>

                <div
                  className="grid gap-2"
                  style={{
                    gridTemplateColumns: `repeat(${Math.min(beatsPerBar, 6)}, minmax(0, 1fr))`,
                  }}
                >
                  {Array.from({ length: beatsPerBar }, (_, idx) => {
                    const beatNum = idx + 1;
                    const active = isPlaying && currentBeat === beatNum;
                    const isSec = secondaryAccents.has(beatNum);
                    return (
                      <div
                        key={beatNum}
                        className={`h-11 rounded-xl border flex items-center justify-center font-mono font-black text-sm tabular-nums transition-transform ${
                          active
                            ? beatNum === 1
                              ? "bg-amber-400 text-zinc-950 border-amber-300 scale-105 shadow-md"
                              : isSec
                              ? "bg-purple-400 text-zinc-950 border-purple-300 scale-105 shadow-md"
                              : "bg-cyan-400 text-zinc-950 border-cyan-300 scale-105 shadow-md"
                            : isSec
                            ? "bg-zinc-900/90 text-purple-300 border-purple-500/30"
                            : "bg-zinc-900 text-zinc-500 border-zinc-800"
                        }`}
                      >
                        {beatNum}
                      </div>
                    );
                  })}
                </div>

                {subdivision > 1 && (
                  <div className="pt-1 space-y-1">
                    <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                      <span>
                        Subdivisão:{" "}
                        {SUBDIVISION_OPTIONS.find((s) => s.value === subdivision)?.label ||
                          `${subdivision} por tempo`}
                      </span>
                      <span className="font-mono text-cyan-400">
                        {isPlaying ? `${currentSubBeat || 1}/${subdivision}` : `${subdivision}x`}
                      </span>
                    </div>
                    <div
                      className="grid gap-1"
                      style={{
                        gridTemplateColumns: `repeat(${Math.min(subdivision, 12)}, minmax(0, 1fr))`,
                      }}
                    >
                      {Array.from({ length: subdivision }, (_, idx) => {
                        const subNum = idx + 1;
                        const activeSub = isPlaying && currentSubBeat === subNum;
                        return (
                          <div
                            key={subNum}
                            className={`h-2.5 rounded-full transition-all ${
                              activeSub
                                ? subNum === 1
                                  ? "bg-amber-400 scale-y-125"
                                  : "bg-cyan-400 scale-y-125"
                                : "bg-zinc-800"
                            }`}
                          />
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Fórmula de Compasso Completa (Simples, Compostos, Irregulares, Personalizado) */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-bold text-zinc-400 uppercase tracking-wider">
                  Fórmula de Compasso
                </label>
                <div className="flex flex-wrap gap-1 bg-zinc-950 p-1 rounded-xl border border-zinc-800">
                  {[
                    { id: "simples" as const, label: "Simples" },
                    { id: "composto" as const, label: "Compostos" },
                    { id: "irregular" as const, label: "Mistos / Ímpares" },
                    { id: "personalizado" as const, label: "Personalizado" },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setMeterTab(tab.id)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-black uppercase tracking-wider cursor-pointer transition-colors ${
                        meterTab === tab.id
                          ? "bg-amber-400 text-zinc-950"
                          : "text-zinc-400 hover:text-white"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {meterTab === "personalizado" ? (
                <div className="bg-zinc-950 p-3 rounded-xl border border-zinc-800 flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-bold text-zinc-400 uppercase">Tempos / Figuras:</span>
                    <input
                      type="number"
                      min={1}
                      max={16}
                      value={customNumerator}
                      onChange={(e) => {
                        const val = Math.max(1, Math.min(16, Number(e.target.value) || 1));
                        setCustomNumerator(val);
                        handleSelectTimeSignature(buildCustomTimeSignature(val, customDenominator));
                      }}
                      className="w-16 px-2.5 py-1.5 rounded-lg bg-zinc-900 border border-zinc-700 text-white font-mono font-black text-sm text-center"
                    />
                  </div>
                  <span className="text-zinc-500 font-black">/</span>
                  <div className="flex items-center gap-1">
                    {([1, 2, 4, 8, 16] as const).map((den) => (
                      <button
                        key={den}
                        type="button"
                        onClick={() => {
                          setCustomDenominator(den);
                          handleSelectTimeSignature(buildCustomTimeSignature(customNumerator, den));
                        }}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-mono font-black cursor-pointer transition-colors ${
                          customDenominator === den
                            ? "bg-amber-400 text-zinc-950"
                            : "bg-zinc-900 text-zinc-300 border border-zinc-800 hover:text-white"
                        }`}
                      >
                        {den}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      handleSelectTimeSignature(
                        buildCustomTimeSignature(customNumerator, customDenominator)
                      )
                    }
                    className="ml-auto px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-zinc-950 text-xs font-black uppercase cursor-pointer"
                  >
                    Aplicar {customNumerator}/{customDenominator}
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-4 sm:grid-cols-6 gap-1.5 bg-zinc-950 p-1.5 rounded-xl border border-zinc-800">
                  {(meterTab === "simples"
                    ? SIMPLE_TIME_SIGNATURES
                    : meterTab === "composto"
                    ? COMPOUND_TIME_SIGNATURES
                    : IRREGULAR_TIME_SIGNATURES
                  ).map((sig) => (
                    <button
                      key={sig.id}
                      type="button"
                      onClick={() => handleSelectTimeSignature(sig)}
                      title={sig.description}
                      className={`py-2 rounded-lg text-xs font-black font-mono tabular-nums cursor-pointer transition-colors ${
                        timeSignature.id === sig.id
                          ? "bg-amber-400 text-zinc-950 shadow-sm"
                          : "bg-zinc-900/60 text-zinc-300 hover:bg-zinc-800 hover:text-white"
                      }`}
                    >
                      {sig.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Subdivisões e Quiálteras (Tercinas, Quintinas, Sextinas, Septinas, etc.) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-bold text-zinc-400 uppercase tracking-wider">
                  Subdivisão & Quiálteras (Cliques por Tempo)
                </label>
                <span className="text-[11px] font-bold text-cyan-400">
                  {SUBDIVISION_OPTIONS.find((s) => s.value === subdivision)?.tag || `${subdivision}x`}
                </span>
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5 bg-zinc-950 p-1.5 rounded-xl border border-zinc-800">
                {SUBDIVISION_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => handleSelectSubdivision(opt.value)}
                    title={`${opt.label} — ${opt.tag}`}
                    className={`py-2 px-2 rounded-lg text-[11px] font-bold cursor-pointer transition-colors flex items-center justify-between gap-1 ${
                      subdivision === opt.value
                        ? "bg-cyan-400 text-zinc-950 font-black"
                        : "bg-zinc-900/60 text-zinc-300 hover:bg-zinc-800 hover:text-white"
                    }`}
                  >
                    <span className="truncate">{opt.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Timbre do Clique */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-zinc-400 uppercase tracking-wider block">
                Timbre do Clique
              </label>
              <div className="grid grid-cols-3 gap-1.5 bg-zinc-950 p-1 rounded-xl border border-zinc-800">
                {[
                  { id: "classic" as const, label: "Clássico" },
                  { id: "wood" as const, label: "Madeira" },
                  { id: "soft" as const, label: "Suave" }
                ].map((prof) => (
                  <button
                    key={prof.id}
                    type="button"
                    onClick={() => setSoundProfile(prof.id)}
                    className={`py-2 px-1 rounded-lg text-xs font-bold cursor-pointer transition-colors whitespace-nowrap ${
                      soundProfile === prof.id
                        ? "bg-zinc-100 text-zinc-950"
                        : "text-zinc-400 hover:text-white"
                    }`}
                  >
                    {prof.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-zinc-400 font-medium">
                <span className="flex items-center gap-1.5">
                  <Sliders className="h-3.5 w-3.5" />
                  Volume do Metrônomo
                </span>
                <span className="font-mono tabular-nums text-zinc-200">{volume}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={volume}
                onChange={(e) => setVolume(Number(e.target.value))}
                aria-label="Volume do metrônomo"
                className="w-full accent-amber-400 cursor-pointer"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
            <Button
              type="button"
              onClick={() => {
                getAudioContext();
                setIsPlaying((p) => !p);
              }}
              className={`sm:col-span-2 py-6 rounded-2xl font-black text-sm uppercase tracking-wider cursor-pointer ${
                isPlaying
                  ? "bg-red-600 hover:bg-red-500 text-white"
                  : "bg-amber-400 hover:bg-amber-300 text-zinc-950"
              }`}
            >
              {isPlaying ? (
                <>
                  <Square className="h-4 w-4 mr-2" />
                  <span>Parar Metrônomo</span>
                </>
              ) : (
                <>
                  <Play className="h-4 w-4 mr-2" />
                  <span>Iniciar Metrônomo</span>
                </>
              )}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={handleTapTempo}
              className="py-6 rounded-2xl border-zinc-700 bg-zinc-950 text-zinc-100 hover:bg-zinc-800 font-black text-xs uppercase tracking-wider cursor-pointer"
              title="Toque várias vezes no ritmo desejado"
            >
              <Hand className="h-4 w-4 mr-1.5" />
              <span>Marcar Ritmo</span>
            </Button>
          </div>
        </div>
      )}

      {/* ===== AFINADOR ===== */}
      {(initialTool === "both" || initialTool === "tuner") && (
        <div className="rounded-3xl bg-zinc-900 border border-zinc-800 p-6 md:p-8 flex flex-col justify-between space-y-6 shadow-xl">
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
                  <Music2 className="h-5 w-5 text-emerald-400" />
                </div>
                <div>
                  <h3 className="text-lg md:text-xl font-black text-white uppercase tracking-tight">
                    Afinador Cromático
                  </h3>
                  <p className="text-xs text-zinc-400">
                    Por microfone ou som de referência por corda
                  </p>
                </div>
              </div>

              {/* Calibração A4 */}
              <div className="flex items-center gap-1 bg-zinc-950 p-1 rounded-xl border border-zinc-800">
                {([440, 432] as const).map((refHz) => (
                  <button
                    key={refHz}
                    type="button"
                    onClick={() => setA4Reference(refHz)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold tabular-nums cursor-pointer transition-colors ${
                      a4Reference === refHz
                        ? "bg-emerald-500 text-zinc-950"
                        : "text-zinc-400 hover:text-white"
                    }`}
                  >
                    {refHz} Hz
                  </button>
                ))}
              </div>
            </div>

            {/* Visor Principal do Afinador */}
            <div className="rounded-2xl bg-zinc-950 border border-zinc-800 p-6 space-y-5">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <div className="text-xs font-bold text-zinc-400 uppercase tracking-wider">
                    Nota Detectada
                  </div>
                  <div className="flex items-baseline gap-1 mt-1">
                    <span className="text-5xl font-black text-white font-mono tabular-nums">
                      {detectedNote ? detectedNote.noteName : "--"}
                    </span>
                    {detectedNote && (
                      <span className="text-xl font-black text-zinc-400 font-mono tabular-nums">
                        {detectedNote.octave}
                      </span>
                    )}
                  </div>
                </div>

                <div className="text-right space-y-1">
                  <div className="text-sm font-mono font-bold text-zinc-200 tabular-nums">
                    {detectedFreq ? `${detectedFreq.toFixed(1)} Hz` : "0.0 Hz"}
                  </div>
                  <div className="text-xs font-mono text-zinc-400 tabular-nums">
                    {detectedNote
                      ? `${detectedNote.cents > 0 ? "+" : ""}${detectedNote.cents} cents`
                      : "Ref: A4 = " + a4Reference + " Hz"}
                  </div>
                </div>
              </div>

              {/* Medidor de Afinação (Cents -50 a +50) */}
              <div className="space-y-2">
                <div className="relative h-4 rounded-full bg-zinc-900 border border-zinc-800 overflow-hidden">
                  {/* Zona central afinada */}
                  <div className="absolute left-[45%] w-[10%] inset-y-0 bg-emerald-500/25 border-x border-emerald-500/50" />
                  {/* Ponteiro */}
                  <div
                    className={`absolute top-0 bottom-0 w-2 -ml-1 rounded-full transition-transform duration-75 ${
                      !detectedNote
                        ? "bg-zinc-600"
                        : isInTune
                          ? "bg-emerald-400"
                          : "bg-amber-400"
                    }`}
                    style={{ left: `${clampedNeedlePercent}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] font-mono text-zinc-500 tabular-nums">
                  <span>-50 (Grave)</span>
                  <span className="text-emerald-400 font-bold">0 (Afinado)</span>
                  <span>+50 (Agudo)</span>
                </div>
              </div>

              {/* Mensagem explícita de instrução com ícone e texto */}
              <div
                className={`rounded-xl px-4 py-3 border flex items-center justify-center gap-2 text-xs font-black uppercase tracking-wider ${
                  !isTunerActive
                    ? "bg-zinc-900 border-zinc-800 text-zinc-400"
                    : !detectedNote
                      ? "bg-zinc-900 border-zinc-800 text-zinc-300"
                      : isInTune
                        ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-300"
                        : isFlat
                          ? "bg-amber-500/15 border-amber-500/40 text-amber-300"
                          : "bg-amber-500/15 border-amber-500/40 text-amber-300"
                }`}
              >
                {!isTunerActive ? (
                  <span>Toque no botão abaixo para ativar o microfone</span>
                ) : !detectedNote ? (
                  <span>Ouvindo... Toque uma corda ou nota</span>
                ) : isInTune ? (
                  <>
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>Nota Afinada</span>
                  </>
                ) : isFlat ? (
                  <>
                    <ArrowUp className="h-4 w-4 shrink-0" />
                    <span>Muito Grave — Aperte a Corda</span>
                  </>
                ) : (
                  <>
                    <ArrowDown className="h-4 w-4 shrink-0" />
                    <span>Muito Agudo — Solte a Corda</span>
                  </>
                )}
              </div>

              {tunerError && (
                <p className="text-xs text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-xl p-3 leading-relaxed">
                  {tunerError}
                </p>
              )}

              <Button
                type="button"
                onClick={() => (isTunerActive ? stopTunerMic() : startTunerMic())}
                className={`w-full py-5 rounded-xl font-black text-xs uppercase tracking-wider cursor-pointer ${
                  isTunerActive
                    ? "bg-red-600 hover:bg-red-500 text-white"
                    : "bg-emerald-500 hover:bg-emerald-400 text-zinc-950"
                }`}
              >
                {isTunerActive ? (
                  <>
                    <MicOff className="h-4 w-4 mr-2" />
                    <span>Desligar Microfone</span>
                  </>
                ) : (
                  <>
                    <Mic className="h-4 w-4 mr-2" />
                    <span>Ligar Microfone do Afinador</span>
                  </>
                )}
              </Button>
            </div>

            {/* Sons de Referência (Diapasão para afinar de ouvido) */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-zinc-300 uppercase tracking-wider flex items-center gap-1.5">
                  <Volume2 className="h-3.5 w-3.5 text-cyan-400" />
                  <span>Som de Referência (Afinar de Ouvido)</span>
                </span>
                <div className="flex flex-wrap gap-1">
                  {INSTRUMENT_TUNINGS.map((inst) => (
                    <button
                      key={inst.id}
                      type="button"
                      onClick={() => setSelectedInstrument(inst.id)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors whitespace-nowrap ${
                        selectedInstrument === inst.id
                          ? "bg-cyan-400 text-zinc-950"
                          : "bg-zinc-950 text-zinc-400 hover:text-white border border-zinc-800"
                      }`}
                    >
                      {inst.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                {currentInstrument.strings.map((st) => {
                  const key = `${currentInstrument.id}-${st.note}`;
                  const isPlayingThis = playingRefNote === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => void playReferenceTone(key, st.freq, currentInstrument.id)}
                      className={`py-3 px-2 rounded-xl border text-center transition-all cursor-pointer ${
                        isPlayingThis
                          ? "bg-cyan-400 text-zinc-950 border-cyan-300 shadow-md ring-2 ring-cyan-300/60"
                          : "bg-zinc-950 text-zinc-200 border-zinc-800 hover:border-cyan-400/50"
                      }`}
                    >
                      <span className="block text-[10px] font-bold opacity-75">
                        {st.stringLabel}
                      </span>
                      <span className="block text-sm font-black font-mono">
                        {st.note}
                      </span>
                      <span className="block text-[10px] font-mono tabular-nums opacity-70">
                        {isPlayingThis ? "Tocando..." : `${Math.round(st.freq * (a4Reference / 440))}Hz`}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="space-y-1.5 pt-1">
                <div className="flex items-center justify-between text-xs text-zinc-400 font-medium">
                  <span className="flex items-center gap-1.5">
                    <Volume2 className="h-3.5 w-3.5 text-cyan-400" />
                    Volume do Som de Referência (Amplificado)
                  </span>
                  <span className="font-mono tabular-nums text-cyan-300 font-bold">{refVolume}%</span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={100}
                  value={refVolume}
                  onChange={(e) => setRefVolume(Number(e.target.value))}
                  aria-label="Volume do som de referência"
                  className="w-full accent-cyan-400 cursor-pointer"
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
