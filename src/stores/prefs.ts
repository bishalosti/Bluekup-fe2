import { create } from "zustand";
import { persist } from "zustand/middleware";

export type ThemePref = "light" | "dark" | "system";
export type Density = "comfortable" | "compact";

interface PrefsState {
  theme: ThemePref;
  resolvedTheme: "light" | "dark";
  density: Density;
  rowsPerPage: 25 | 50 | 100;
  sidebarCollapsed: boolean;
  setTheme: (t: ThemePref) => void;
  setDensity: (d: Density) => void;
  setRowsPerPage: (n: 25 | 50 | 100) => void;
  toggleSidebar: () => void;
}

const media = typeof window !== "undefined" ? window.matchMedia("(prefers-color-scheme: dark)") : null;
const resolve = (t: ThemePref): "light" | "dark" => (t === "system" ? (media?.matches ? "dark" : "light") : t);

function apply(theme: "light" | "dark", density: Density) {
  const root = document.documentElement;
  root.classList.toggle("dark", theme === "dark");
  root.style.colorScheme = theme;
  if (density === "compact") root.dataset.density = "compact";
  else delete root.dataset.density;
}

/** User preferences (spec 6.15): theme, density, default rows per page. Stored locally. */
export const usePrefs = create<PrefsState>()(
  persist(
    (set, get) => ({
      theme: "system",
      resolvedTheme: resolve("system"),
      density: "comfortable",
      rowsPerPage: 50,
      sidebarCollapsed: false,
      setTheme: (theme) => {
        const resolvedTheme = resolve(theme);
        apply(resolvedTheme, get().density);
        set({ theme, resolvedTheme });
      },
      setDensity: (density) => {
        apply(get().resolvedTheme, density);
        set({ density });
      },
      setRowsPerPage: (rowsPerPage) => set({ rowsPerPage }),
      toggleSidebar: () => set({ sidebarCollapsed: !get().sidebarCollapsed }),
    }),
    {
      name: "bluekup.prefs",
      partialize: (s) => ({ theme: s.theme, density: s.density, rowsPerPage: s.rowsPerPage, sidebarCollapsed: s.sidebarCollapsed }),
      // Hydration is synchronous (localStorage), so derive the resolved theme here rather than in a callback.
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<PrefsState>;
        const theme = p.theme ?? current.theme;
        return { ...current, ...p, theme, resolvedTheme: resolve(theme) };
      },
    },
  ),
);

{
  const { resolvedTheme, density } = usePrefs.getState();
  if (typeof document !== "undefined") apply(resolvedTheme, density);
}

// Follow the OS theme when the preference is "system".
media?.addEventListener("change", () => {
  const { theme, density } = usePrefs.getState();
  if (theme !== "system") return;
  const resolvedTheme = resolve("system");
  apply(resolvedTheme, density);
  usePrefs.setState({ resolvedTheme });
});
