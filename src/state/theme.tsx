import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

export type Mode = 'light' | 'dark' | 'system';
const KEY = 'pos.theme';
const prefersDark = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: dark)').matches;
const read = (): Mode => { try { const v = localStorage.getItem(KEY); return v === 'light' || v === 'dark' ? v : 'system'; } catch { return 'system'; } };

function apply(mode: Mode) {
  const dark = mode === 'dark' || (mode === 'system' && prefersDark());
  document.documentElement.classList.toggle('dark', dark);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#080d18' : '#059669');
  return dark;
}

const Ctx = createContext<{ mode: Mode; dark: boolean; setMode: (m: Mode) => void }>({ mode: 'system', dark: false, setMode: () => {} });
export const useTheme = () => useContext(Ctx);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<Mode>(read);
  const [dark, setDark] = useState(() => apply(read()));
  useEffect(() => {
    setDark(apply(mode));
    if (mode !== 'system') return;
    const mq = matchMedia('(prefers-color-scheme: dark)');
    const on = () => setDark(apply('system'));
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [mode]);
  const setMode = useCallback((m: Mode) => { try { localStorage.setItem(KEY, m); } catch { /* */ } setModeState(m); }, []);
  return <Ctx.Provider value={{ mode, dark, setMode }}>{children}</Ctx.Provider>;
}
