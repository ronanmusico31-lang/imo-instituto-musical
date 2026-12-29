import React from "react";
import { MONTH_NAMES_PT, getDefaultNextMonthKey, isValidMonthKey } from "../lib/billingSchedule";

interface DueMonthPickerProps {
  value: string;
  onChange: (nextMonthKey: string) => void;
  variant?: "gborges" | "insanos" | "mellodias" | "english" | "imo" | "imo-inline";
  disabled?: boolean;
  label?: string;
  helperText?: string;
}

export function DueMonthPicker({
  value,
  onChange,
  variant = "gborges",
  disabled = false,
  label,
  helperText,
}: DueMonthPickerProps) {
  const safeValue = isValidMonthKey(value) ? value : getDefaultNextMonthKey();
  const [yearStr, monthStr] = safeValue.split("-");
  const currentYear = new Date().getFullYear();

  const yearsSet = new Set<number>();
  for (let y = currentYear - 1; y <= currentYear + 3; y += 1) {
    yearsSet.add(y);
  }
  const parsedYear = Number(yearStr);
  if (Number.isFinite(parsedYear) && parsedYear >= 2020 && parsedYear <= 2040) {
    yearsSet.add(parsedYear);
  }
  const yearsList = Array.from(yearsSet).sort((a, b) => a - b);

  const handleMonthChange = (nextMonthStr: string) => {
    onChange(`${yearStr}-${nextMonthStr}`);
  };

  const handleYearChange = (nextYearStr: string) => {
    onChange(`${nextYearStr}-${monthStr}`);
  };

  const selectClass =
    variant === "imo"
      ? "bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl px-2.5 h-10 text-xs font-bold text-zinc-900 dark:text-zinc-100 outline-none focus:border-amber-500"
      : variant === "imo-inline"
        ? "bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl px-2.5 h-9 text-xs font-bold text-zinc-900 dark:text-zinc-100 outline-none focus:border-amber-500"
        : variant === "insanos"
          ? "bg-zinc-900 border border-zinc-700 rounded-xl px-2.5 h-10 text-xs font-bold text-white focus:outline-none focus:border-amber-400"
          : variant === "mellodias"
            ? "bg-zinc-900 border border-zinc-700 rounded-xl px-2.5 h-10 text-xs font-bold text-white focus:outline-none focus:border-cyan-500"
            : variant === "english"
              ? "bg-zinc-900 border border-zinc-700 rounded-xl px-2.5 h-10 text-xs font-bold text-white focus:outline-none focus:border-indigo-500"
              : "bg-zinc-900 border border-zinc-700 rounded-xl px-2.5 h-10 text-xs font-bold text-white focus:outline-none focus:border-emerald-500";

  const labelClass =
    variant === "imo" || variant === "imo-inline"
      ? "text-[10px] font-black text-zinc-400 block mb-1 uppercase"
      : "font-bold text-zinc-400 block";

  return (
    <div className="space-y-1">
      {label && <label className={labelClass}>{label}</label>}
      <div className="grid grid-cols-12 gap-2">
        <select
          aria-label="Mês de vencimento"
          disabled={disabled}
          value={monthStr}
          onChange={(e) => handleMonthChange(e.target.value)}
          className={`col-span-7 ${selectClass}`}
        >
          {MONTH_NAMES_PT.map((mName, idx) => {
            const val = String(idx + 1).padStart(2, "0");
            return (
              <option key={val} value={val}>
                {mName}
              </option>
            );
          })}
        </select>
        <select
          aria-label="Ano de vencimento"
          disabled={disabled}
          value={yearStr}
          onChange={(e) => handleYearChange(e.target.value)}
          className={`col-span-5 ${selectClass}`}
        >
          {yearsList.map((yr) => (
            <option key={yr} value={String(yr)}>
              {yr}
            </option>
          ))}
        </select>
      </div>
      {helperText && (
        <span
          className={`text-[10px] block ${
            variant === "imo" || variant === "imo-inline" ? "text-zinc-500" : "text-zinc-500"
          }`}
        >
          {helperText}
        </span>
      )}
    </div>
  );
}
