import { useState, useEffect } from 'react';
import { Pressable, Image, Alert } from 'react-native';
import * as ScreenCapture from 'expo-screen-capture';

type DeterredPhotoProps = {
  uri: string;
  aspectRatio?: number;
};

export function DeterredPhoto({ uri, aspectRatio = 3 / 2 }: DeterredPhotoProps) {
  const [reveal, setReveal] = useState(false);
  return (
    <Pressable
      delayLongPress={150}
      onLongPress={() => setReveal(true)}
      onPressOut={() => setReveal(false)}
    >
      <Image
        source={{ uri }}                 // watermarked by the server
        blurRadius={reveal ? 0 : 12}     // tune on real devices
        style={{ width: '100%', aspectRatio }}
      />
    </Pressable>
  );
}

export function useScreenshotWarning(isPaid: boolean) {
  useEffect(() => {
    if (isPaid) return;
    let sub: { remove: () => void } | undefined;
    try {
      sub = ScreenCapture.addScreenshotListener(() =>
        Alert.alert('Preview only', 'Pay with M-Pesa to get the clean photos.')
      );
    } catch {
      // detection may be unavailable
    }
    return () => { sub?.remove(); };
  }, [isPaid]);
}
