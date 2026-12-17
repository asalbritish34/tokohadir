export type ThemePresetId =
  | "emerald-slate"
  | "ocean-blue"
  | "warm-amber"
  | "royal-violet"
  | "clean-light";

export interface ThemePreset {
  id: ThemePresetId;
  label: string;
  swatch: string;
  bgStyle: string;
  isLight?: boolean;
}

export const STORE_THEMES: ThemePreset[] = [
  {
    id: "emerald-slate",
    label: "Emerald Dark",
    swatch: "#10B981",
    bgStyle:
      "radial-gradient(circle at 15% 15%, rgba(16,185,129,0.14), transparent 45%), radial-gradient(circle at 85% 10%, rgba(34,211,238,0.12), transparent 40%), #070B14",
  },
  {
    id: "ocean-blue",
    label: "Ocean Blue",
    swatch: "#3B82F6",
    bgStyle:
      "radial-gradient(circle at 20% 15%, rgba(59,130,246,0.18), transparent 45%), radial-gradient(circle at 85% 15%, rgba(6,182,212,0.14), transparent 40%), #060D1F",
  },
  {
    id: "warm-amber",
    label: "Warm Amber",
    swatch: "#F59E0B",
    bgStyle:
      "radial-gradient(circle at 15% 15%, rgba(245,158,11,0.16), transparent 45%), radial-gradient(circle at 85% 10%, rgba(249,115,22,0.12), transparent 40%), #140D06",
  },
  {
    id: "royal-violet",
    label: "Royal Violet",
    swatch: "#A855F7",
    bgStyle:
      "radial-gradient(circle at 15% 15%, rgba(168,85,247,0.18), transparent 45%), radial-gradient(circle at 85% 10%, rgba(236,72,153,0.12), transparent 40%), #10091D",
  },
  {
    id: "clean-light",
    label: "Clean Light",
    swatch: "#E2E8F0",
    bgStyle:
      "radial-gradient(circle at 15% 15%, rgba(16,185,129,0.15), transparent 45%), radial-gradient(circle at 85% 10%, rgba(56,189,248,0.15), transparent 40%), #E2E8F0",
    isLight: true,
  },
];

export function getThemePreset(id?: string | null): ThemePreset {
  return STORE_THEMES.find((t) => t.id === id) ?? STORE_THEMES[0];
}
