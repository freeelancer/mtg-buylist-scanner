import { setAudioModeAsync, useAudioPlayer } from 'expo-audio';
import { useCallback, useEffect } from 'react';
import type { Bucket } from '../lists/model';

/** Returns a function that plays the sound for a list. Follows the phone's silent switch and leaves music playing. */
export function useScanSounds(): (bucket: Bucket) => void {
  const above = useAudioPlayer(require('../../assets/sounds/above.wav'));
  const below = useAudioPlayer(require('../../assets/sounds/below.wav'));
  const notBuying = useAudioPlayer(require('../../assets/sounds/notBuying.wav'));
  useEffect(() => {
    setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' }).catch(() => {});
  }, []);
  return useCallback(
    async (bucket) => {
      try {
        const player = { above, below, notBuying }[bucket];
        await player.seekTo(0);
        player.play();
      } catch {} // a missing sound, or one closed with the screen, must never stop scanning
    },
    [above, below, notBuying],
  );
}
