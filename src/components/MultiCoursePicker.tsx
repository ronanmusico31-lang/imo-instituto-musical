import React, { useState } from "react";
import { Check, Plus, X, Music } from "lucide-react";
import {
  WORKSPACE_COURSE_PRESETS,
  sanitizeCoursesList,
} from "../lib/studentCourses";

interface MultiCoursePickerProps {
  selectedCourses: string[];
  onChange: (nextCourses: string[]) => void;
  presetOptions?: readonly string[];
  variant?: "imo" | "gborges" | "insanos" | "mellodias" | "auth";
  label?: string;
  helperText?: string;
}

export function MultiCoursePicker({
  selectedCourses,
  onChange,
  presetOptions = WORKSPACE_COURSE_PRESETS,
  variant = "imo",
  label = "Cursos / Instrumentos Estudados",
  helperText = "Selecione quantos cursos quiser para este aluno ou adicione um novo abaixo.",
}: MultiCoursePickerProps) {
  const [customCourse, setCustomCourse] = useState("");

  const normalizedSelected = sanitizeCoursesList(selectedCourses);
  const selectedLower = new Set(normalizedSelected.map((c) => c.toLowerCase()));

  // Include both preset options and any custom courses currently selected
  const allOptions = sanitizeCoursesList([
    ...presetOptions,
    ...normalizedSelected,
  ]);

  const toggleCourse = (course: string) => {
    const key = course.toLowerCase();
    if (selectedLower.has(key)) {
      onChange(normalizedSelected.filter((c) => c.toLowerCase() !== key));
    } else {
      onChange(sanitizeCoursesList([...normalizedSelected, course]));
    }
  };

  const handleAddCustomCourse = () => {
    const clean = customCourse.trim().slice(0, 80);
    if (!clean) return;
    if (!selectedLower.has(clean.toLowerCase())) {
      onChange(sanitizeCoursesList([...normalizedSelected, clean]));
    }
    setCustomCourse("");
  };

  const isLightCapable = variant === "imo";

  const containerCls =
    variant === "imo"
      ? "bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-3.5 space-y-3"
      : variant === "gborges"
        ? "bg-zinc-950/80 border border-emerald-500/25 rounded-2xl p-3.5 space-y-3"
        : variant === "mellodias"
          ? "bg-zinc-950/80 border border-cyan-500/25 rounded-2xl p-3.5 space-y-3"
          : variant === "auth"
            ? "bg-[#010B1A]/90 border border-white/15 rounded-xl p-3 space-y-2.5"
            : "bg-zinc-950/80 border border-zinc-700 rounded-2xl p-3.5 space-y-3";

  const activeChipCls =
    variant === "gborges"
      ? "bg-emerald-500 text-zinc-950 border-emerald-400 shadow-sm"
      : variant === "mellodias"
        ? "bg-cyan-500 text-zinc-950 border-cyan-400 shadow-sm"
        : variant === "insanos"
          ? "bg-zinc-100 text-zinc-950 border-white shadow-sm"
          : variant === "auth"
            ? "bg-amber-400 text-zinc-950 border-amber-300 shadow-sm"
            : "bg-amber-500 text-zinc-950 border-amber-400 shadow-sm";

  const inactiveChipCls = isLightCapable
    ? "bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700 hover:border-amber-500/60"
    : "bg-zinc-900 text-zinc-300 border-zinc-700 hover:border-zinc-500";

  const addButtonCls =
    variant === "gborges"
      ? "bg-emerald-500 hover:bg-emerald-400 text-zinc-950"
      : variant === "mellodias"
        ? "bg-cyan-500 hover:bg-cyan-400 text-zinc-950"
        : variant === "insanos"
          ? "bg-zinc-100 hover:bg-white text-zinc-950"
          : "bg-amber-500 hover:bg-amber-400 text-zinc-950";

  const inputCls = isLightCapable
    ? "flex-1 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-xl px-3 h-9 text-xs font-semibold text-zinc-900 dark:text-white placeholder:text-zinc-400 focus:outline-none focus:border-amber-500"
    : "flex-1 bg-zinc-900 border border-zinc-700 rounded-xl px-3 h-9 text-xs font-semibold text-white placeholder:text-zinc-500 focus:outline-none focus:border-zinc-400";

  return (
    <div className={containerCls}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label
          className={`text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 ${
            isLightCapable
              ? "text-zinc-600 dark:text-zinc-300"
              : "text-zinc-200"
          }`}
        >
          <Music className="h-3.5 w-3.5 text-amber-500 shrink-0" />
          <span>{label}</span>
        </label>
        <span
          className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
            normalizedSelected.length > 0
              ? variant === "gborges"
                ? "bg-emerald-500/20 text-emerald-300"
                : variant === "mellodias"
                  ? "bg-cyan-500/20 text-cyan-300"
                  : "bg-amber-500/20 text-amber-500 dark:text-amber-300"
              : "bg-red-500/15 text-red-400"
          }`}
        >
          {normalizedSelected.length}{" "}
          {normalizedSelected.length === 1
            ? "curso selecionado"
            : "cursos selecionados"}
        </span>
      </div>

      {helperText && (
        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-snug">
          {helperText}
        </p>
      )}

      {/* Selected summary bar with remove buttons */}
      {normalizedSelected.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {normalizedSelected.map((course) => (
            <span
              key={`selected-${course}`}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-black border ${activeChipCls}`}
            >
              <Check className="h-3 w-3 shrink-0" />
              <span>{course}</span>
              <button
                type="button"
                onClick={() => toggleCourse(course)}
                className="ml-0.5 opacity-75 hover:opacity-100 rounded p-0.5 cursor-pointer"
                title={`Remover ${course}`}
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
      ) : (
        <p className="text-[11px] font-bold text-amber-500">
          Selecione ao menos 1 curso abaixo ou adicione um curso personalizado.
        </p>
      )}

      {/* Preset toggleable course chips */}
      <div className="flex flex-wrap gap-1.5">
        {allOptions.map((option) => {
          const isSelected = selectedLower.has(option.toLowerCase());
          return (
            <button
              key={`opt-${option}`}
              type="button"
              onClick={() => toggleCourse(option)}
              className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-bold transition-all cursor-pointer flex items-center gap-1 ${
                isSelected ? activeChipCls : inactiveChipCls
              }`}
            >
              {isSelected ? (
                <Check className="h-3 w-3 shrink-0" />
              ) : (
                <Plus className="h-3 w-3 shrink-0 opacity-60" />
              )}
              <span>{option}</span>
            </button>
          );
        })}
      </div>

      {/* Add any custom course */}
      <div className="flex items-center gap-2 pt-0.5">
        <input
          type="text"
          value={customCourse}
          onChange={(e) => setCustomCourse(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              e.stopPropagation();
              handleAddCustomCourse();
            }
          }}
          placeholder="Adicionar outro curso (ex: Saxofone, Ukulele, Harmonia...)"
          className={inputCls}
        />
        <button
          type="button"
          onClick={handleAddCustomCourse}
          className={`h-9 px-3 rounded-xl text-[11px] font-black uppercase flex items-center gap-1 shrink-0 cursor-pointer transition-colors ${addButtonCls}`}
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Adicionar</span>
        </button>
      </div>
    </div>
  );
}
