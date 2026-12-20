import { useEffect } from 'react';
import { DesktopPet } from './DesktopPet';
import { replaceStatus, type AppStatus } from '../lib/statusBus';

export function PetSurface() {
  useEffect(() => {
    const offStatus = window.minitok.pet?.onStatus?.((status) => {
      replaceStatus((status ?? {}) as AppStatus);
    });
    const offSettings = window.minitok.pet?.onSettings?.((settings) => {
      window.dispatchEvent(new CustomEvent('minitok:settings-changed', { detail: settings }));
    });
    return () => {
      offStatus?.();
      offSettings?.();
    };
  }, []);

  return <DesktopPet />;
}
