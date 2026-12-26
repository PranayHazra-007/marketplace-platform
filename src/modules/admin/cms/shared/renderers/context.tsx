import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Device } from '../types/domain';

/**
 * What a renderer needs from its host. The Customer Website provides the same shape with its own
 * router and image loader. Nothing in this folder imports an Admin component.
 */
export type RenderContext = {
  /** Fixed device for a preview frame. Without it the viewport width decides. */
  device?: Device;
  /** Turns a stored image reference into something an <img> can load. */
  resolveImage: (ref: string) => Promise<string>;
  /** In an administrator preview, links are shown but do not navigate. */
  preview: boolean;
};
const Context = createContext<RenderContext>({ resolveImage: async (r) => r, preview: false });
export const RenderProvider = ({
  value,
  children,
}: {
  value: RenderContext;
  children: ReactNode;
}) => <Context.Provider value={value}>{children}</Context.Provider>;
export const useRender = () => useContext(Context);
const byWidth = (w: number): Device => (w < 640 ? 'Mobile' : w < 1024 ? 'Tablet' : 'Desktop');
export function useDevice(): Device {
  const { device } = useRender();
  const [auto, set] = useState<Device>(() =>
    typeof window === 'undefined' ? 'Desktop' : byWidth(window.innerWidth),
  );
  useEffect(() => {
    if (device) return;
    const on = () => set(byWidth(window.innerWidth));
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, [device]);
  return device ?? auto;
}
export const columnsFor = (c: { desktop: number; tablet: number; mobile: number }, d: Device) =>
  d === 'Desktop' ? c.desktop : d === 'Tablet' ? c.tablet : c.mobile;
export const price = (minor: number) =>
  (minor / 100).toLocaleString('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: minor % 100 ? 2 : 0,
  });
export const useReducedMotion = () => {
  const [reduced, set] = useState(
    () =>
      typeof window !== 'undefined' &&
      !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
  );
  useEffect(() => {
    const q = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!q) return;
    const on = () => set(q.matches);
    q.addEventListener('change', on);
    return () => q.removeEventListener('change', on);
  }, []);
  return reduced;
};
