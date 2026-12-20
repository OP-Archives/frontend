import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { BackHandler } from 'react-native';

/**
 * Minimal stack navigator: enough for the first screens and the TV remote's Back button.
 * Swap for expo-router once deep links (overpowered.tv/<tenant>/vods/<id>) are needed.
 */
export type Route =
  | { name: 'tenants' }
  | { name: 'vods'; tenant: string; displayName: string }
  | { name: 'player'; tenant: string; vodId: string; title: string }
  | { name: 'sync' };

interface Nav {
  route: Route;
  push: (route: Route) => void;
  back: () => boolean;
}

const NavContext = createContext<Nav | null>(null);

export function NavigationProvider({ children }: { children: ReactNode }) {
  const [stack, setStack] = useState<Route[]>([{ name: 'tenants' }]);

  const depth = stack.length;
  const push = useCallback((route: Route) => setStack((s) => [...s, route]), []);
  const back = useCallback(() => {
    if (depth <= 1) return false; // let the OS handle it (exit app)
    setStack((s) => s.slice(0, -1));
    return true;
  }, [depth]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', back);
    return () => sub.remove();
  }, [back]);

  const value = useMemo(() => ({ route: stack[stack.length - 1], push, back }), [stack, push, back]);
  return <NavContext.Provider value={value}>{children}</NavContext.Provider>;
}

export function useNav(): Nav {
  const nav = useContext(NavContext);
  if (!nav) throw new Error('useNav must be used inside NavigationProvider');
  return nav;
}
