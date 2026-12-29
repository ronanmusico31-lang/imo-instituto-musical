export type MeterCategory = "simples" | "composto" | "irregular" | "personalizado";

export interface TimeSignatureSpec {
  id: string;
  label: string;
  numerator: number;
  denominator: 1 | 2 | 4 | 8 | 16;
  category: MeterCategory;
  /** Number of main conducted beats per bar (e.g. 6/8 -> 2 compound beats; 4/4 -> 4 simple beats) */
  beatsPerBar: number;
  /** Optional grouping pattern for irregular/compound meters when subdivided */
  grouping?: number[];
  description: string;
}

export interface SubdivisionSpec {
  value: number;
  label: string;
  shortLabel: string;
  tag: string;
}

export const SIMPLE_TIME_SIGNATURES: TimeSignatureSpec[] = [
  { id: "1/4", label: "1/4", numerator: 1, denominator: 4, category: "simples", beatsPerBar: 1, description: "Unário Simples (Semínima)" },
  { id: "2/4", label: "2/4", numerator: 2, denominator: 4, category: "simples", beatsPerBar: 2, description: "Binário Simples (Semínima)" },
  { id: "3/4", label: "3/4", numerator: 3, denominator: 4, category: "simples", beatsPerBar: 3, description: "Ternário Simples (Semínima)" },
  { id: "4/4", label: "4/4", numerator: 4, denominator: 4, category: "simples", beatsPerBar: 4, description: "Quaternário Simples (Semínima)" },

  { id: "2/2", label: "2/2", numerator: 2, denominator: 2, category: "simples", beatsPerBar: 2, description: "Binário Simples (Mínima / Alla Breve)" },
  { id: "3/2", label: "3/2", numerator: 3, denominator: 2, category: "simples", beatsPerBar: 3, description: "Ternário Simples (Mínima)" },
  { id: "4/2", label: "4/2", numerator: 4, denominator: 2, category: "simples", beatsPerBar: 4, description: "Quaternário Simples (Mínima)" },

  { id: "2/8", label: "2/8", numerator: 2, denominator: 8, category: "simples", beatsPerBar: 2, description: "Binário Simples (Colcheia)" },
  { id: "3/8", label: "3/8", numerator: 3, denominator: 8, category: "simples", beatsPerBar: 3, description: "Ternário Simples (Colcheia)" },
  { id: "4/8", label: "4/8", numerator: 4, denominator: 8, category: "simples", beatsPerBar: 4, description: "Quaternário Simples (Colcheia)" },

  { id: "2/16", label: "2/16", numerator: 2, denominator: 16, category: "simples", beatsPerBar: 2, description: "Binário Simples (Semicolcheia)" },
  { id: "3/16", label: "3/16", numerator: 3, denominator: 16, category: "simples", beatsPerBar: 3, description: "Ternário Simples (Semicolcheia)" },
  { id: "4/16", label: "4/16", numerator: 4, denominator: 16, category: "simples", beatsPerBar: 4, description: "Quaternário Simples (Semicolcheia)" },

  { id: "2/1", label: "2/1", numerator: 2, denominator: 1, category: "simples", beatsPerBar: 2, description: "Binário Simples (Semibreve)" },
  { id: "3/1", label: "3/1", numerator: 3, denominator: 1, category: "simples", beatsPerBar: 3, description: "Ternário Simples (Semibreve)" },
  { id: "4/1", label: "4/1", numerator: 4, denominator: 1, category: "simples", beatsPerBar: 4, description: "Quaternário Simples (Semibreve)" },
];

export const COMPOUND_TIME_SIGNATURES: TimeSignatureSpec[] = [
  { id: "6/8", label: "6/8", numerator: 6, denominator: 8, category: "composto", beatsPerBar: 2, grouping: [3, 3], description: "Binário Composto (2 tempos · 3 colcheias/tempo)" },
  { id: "9/8", label: "9/8", numerator: 9, denominator: 8, category: "composto", beatsPerBar: 3, grouping: [3, 3, 3], description: "Ternário Composto (3 tempos · 3 colcheias/tempo)" },
  { id: "12/8", label: "12/8", numerator: 12, denominator: 8, category: "composto", beatsPerBar: 4, grouping: [3, 3, 3, 3], description: "Quaternário Composto (4 tempos · 3 colcheias/tempo)" },

  { id: "6/4", label: "6/4", numerator: 6, denominator: 4, category: "composto", beatsPerBar: 2, grouping: [3, 3], description: "Binário Composto (2 tempos · 3 semínimas/tempo)" },
  { id: "9/4", label: "9/4", numerator: 9, denominator: 4, category: "composto", beatsPerBar: 3, grouping: [3, 3, 3], description: "Ternário Composto (3 tempos · 3 semínimas/tempo)" },
  { id: "12/4", label: "12/4", numerator: 12, denominator: 4, category: "composto", beatsPerBar: 4, grouping: [3, 3, 3, 3], description: "Quaternário Composto (4 tempos · 3 semínimas/tempo)" },

  { id: "6/16", label: "6/16", numerator: 6, denominator: 16, category: "composto", beatsPerBar: 2, grouping: [3, 3], description: "Binário Composto (2 tempos · 3 semicolcheias/tempo)" },
  { id: "9/16", label: "9/16", numerator: 9, denominator: 16, category: "composto", beatsPerBar: 3, grouping: [3, 3, 3], description: "Ternário Composto (3 tempos · 3 semicolcheias/tempo)" },
  { id: "12/16", label: "12/16", numerator: 12, denominator: 16, category: "composto", beatsPerBar: 4, grouping: [3, 3, 3, 3], description: "Quaternário Composto (4 tempos · 3 semicolcheias/tempo)" },

  { id: "6/2", label: "6/2", numerator: 6, denominator: 2, category: "composto", beatsPerBar: 2, grouping: [3, 3], description: "Binário Composto (2 tempos · 3 mínimas/tempo)" },
  { id: "9/2", label: "9/2", numerator: 9, denominator: 2, category: "composto", beatsPerBar: 3, grouping: [3, 3, 3], description: "Ternário Composto (3 tempos · 3 mínimas/tempo)" },
  { id: "12/2", label: "12/2", numerator: 12, denominator: 2, category: "composto", beatsPerBar: 4, grouping: [3, 3, 3, 3], description: "Quaternário Composto (4 tempos · 3 mínimas/tempo)" },
];

export const IRREGULAR_TIME_SIGNATURES: TimeSignatureSpec[] = [
  { id: "5/4", label: "5/4", numerator: 5, denominator: 4, category: "irregular", beatsPerBar: 5, grouping: [3, 2], description: "Quinário / Misto (3+2)" },
  { id: "7/4", label: "7/4", numerator: 7, denominator: 4, category: "irregular", beatsPerBar: 7, grouping: [4, 3], description: "Setenário / Misto (4+3)" },
  { id: "5/8", label: "5/8", numerator: 5, denominator: 8, category: "irregular", beatsPerBar: 5, grouping: [3, 2], description: "Misto Assimétrico (3+2)" },
  { id: "7/8", label: "7/8", numerator: 7, denominator: 8, category: "irregular", beatsPerBar: 7, grouping: [2, 2, 3], description: "Misto Assimétrico (2+2+3)" },
  { id: "8/8", label: "8/8", numerator: 8, denominator: 8, category: "irregular", beatsPerBar: 8, grouping: [3, 3, 2], description: "Assimétrico / Tresillo (3+3+2)" },
  { id: "10/8", label: "10/8", numerator: 10, denominator: 8, category: "irregular", beatsPerBar: 10, grouping: [3, 3, 2, 2], description: "Misto (3+3+2+2)" },
  { id: "11/8", label: "11/8", numerator: 11, denominator: 8, category: "irregular", beatsPerBar: 11, grouping: [3, 3, 3, 2], description: "Misto (3+3+3+2)" },
  { id: "15/8", label: "15/8", numerator: 15, denominator: 8, category: "irregular", beatsPerBar: 5, grouping: [3, 3, 3, 3, 3], description: "Quinário Composto (5 tempos · 3 colcheias/tempo)" },
  { id: "5/16", label: "5/16", numerator: 5, denominator: 16, category: "irregular", beatsPerBar: 5, grouping: [3, 2], description: "Assimétrico (3+2)" },
  { id: "7/16", label: "7/16", numerator: 7, denominator: 16, category: "irregular", beatsPerBar: 7, grouping: [2, 2, 3], description: "Assimétrico (2+2+3)" },
];

export const ALL_TIME_SIGNATURES: TimeSignatureSpec[] = [
  ...SIMPLE_TIME_SIGNATURES,
  ...COMPOUND_TIME_SIGNATURES,
  ...IRREGULAR_TIME_SIGNATURES,
];

export const SUBDIVISION_OPTIONS: SubdivisionSpec[] = [
  { value: 1, label: "Pulso (1)", shortLabel: "1x", tag: "Sem subdivisão" },
  { value: 2, label: "Colcheias (2)", shortLabel: "2x", tag: "Duína" },
  { value: 3, label: "Tercina (3)", shortLabel: "3x", tag: "Quiáltera de 3" },
  { value: 4, label: "Semicolcheia (4)", shortLabel: "4x", tag: "Quartina" },
  { value: 5, label: "Quintina (5)", shortLabel: "5x", tag: "Quiáltera de 5" },
  { value: 6, label: "Sextina (6)", shortLabel: "6x", tag: "Quiáltera de 6" },
  { value: 7, label: "Septina (7)", shortLabel: "7x", tag: "Quiáltera de 7" },
  { value: 8, label: "Fusa (8)", shortLabel: "8x", tag: "Octina" },
  { value: 9, label: "Nonina (9)", shortLabel: "9x", tag: "Quiáltera de 9" },
  { value: 10, label: "Decina (10)", shortLabel: "10x", tag: "Quiáltera de 10" },
  { value: 12, label: "Duodecina (12)", shortLabel: "12x", tag: "Quiáltera de 12" },
];

export function buildCustomTimeSignature(
  numerator: number,
  denominator: 1 | 2 | 4 | 8 | 16
): TimeSignatureSpec {
  const safeNum = Math.max(1, Math.min(16, Math.round(numerator)));
  const existing = ALL_TIME_SIGNATURES.find(
    (s) => s.numerator === safeNum && s.denominator === denominator
  );
  if (existing) return existing;

  const isCompound = safeNum >= 6 && safeNum % 3 === 0;
  const beatsPerBar = isCompound ? safeNum / 3 : safeNum;
  return {
    id: `${safeNum}/${denominator}`,
    label: `${safeNum}/${denominator}`,
    numerator: safeNum,
    denominator,
    category: isCompound ? "composto" : "personalizado",
    beatsPerBar,
    description: isCompound
      ? `Composto (${beatsPerBar} tempos · 3 figuras/tempo)`
      : `Personalizado (${safeNum} tempos de 1/${denominator})`,
  };
}

/** Returns indices (1-based) of secondary beat accents inside a bar (e.g. grouping [3,2] -> beat 4 gets medium accent) */
export function getSecondaryAccentBeats(spec: TimeSignatureSpec): Set<number> {
  const accents = new Set<number>();
  if (spec.category === "composto") {
    // In compound mode we display conducted beats (2, 3, 4), so beat 1 is strong and others are normal main beats
    return accents;
  }
  if (spec.grouping && spec.grouping.length > 1) {
    let cursor = 1;
    for (let i = 0; i < spec.grouping.length - 1; i++) {
      cursor += spec.grouping[i];
      if (cursor <= spec.beatsPerBar) {
        accents.add(cursor);
      }
    }
  }
  return accents;
}
