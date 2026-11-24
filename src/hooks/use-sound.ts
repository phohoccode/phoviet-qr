'use client';

import { useState, useEffect, useCallback } from 'react';
import { soundManager, type SoundRole } from '@/lib/audio/sound-manager';

export function useSound() {
  const [isEnabled, setIsEnabled] = useState<boolean>(() => soundManager.isEnabled());
  const [volume, setVolumeState] = useState<number>(() => soundManager.getVolume());
  const [isUnlocked, setIsUnlocked] = useState<boolean>(() => soundManager.isUnlocked());

  useEffect(() => {
    setIsEnabled(soundManager.isEnabled());
    setVolumeState(soundManager.getVolume());
    setIsUnlocked(soundManager.isUnlocked());
  }, []);

  const toggleSound = useCallback(() => {
    if (soundManager.isEnabled()) {
      soundManager.disable();
      setIsEnabled(false);
    } else {
      soundManager.enable();
      setIsEnabled(true);
      void soundManager.unlock().then((unlocked) => {
        setIsUnlocked(unlocked);
      });
    }
  }, []);

  const setVolume = useCallback((val: number) => {
    soundManager.setVolume(val);
    setVolumeState(soundManager.getVolume());
  }, []);

  const unlockAudio = useCallback(async () => {
    const success = await soundManager.unlock();
    setIsUnlocked(success);
    return success;
  }, []);

  const playNewOrder = useCallback((role: 'admin' | 'kitchen' = 'admin') => {
    return soundManager.playNewOrder(role);
  }, []);

  const playOrderReady = useCallback((role: 'admin' | 'customer' = 'admin') => {
    return soundManager.playOrderReady(role);
  }, []);

  const playPaymentSuccess = useCallback((role: 'admin' | 'customer' = 'admin') => {
    return soundManager.playPaymentSuccess(role);
  }, []);

  const playTestSound = useCallback((type?: Parameters<typeof soundManager.playTestSound>[0]) => {
    return soundManager.playTestSound(type);
  }, []);

  return {
    isEnabled,
    volume,
    isUnlocked,
    toggleSound,
    setVolume,
    unlockAudio,
    playNewOrder,
    playOrderReady,
    playPaymentSuccess,
    playTestSound,
  };
}
