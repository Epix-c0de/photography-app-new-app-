import { useEffect } from 'react';
import { Alert } from 'react-native';
import * as ScreenCapture from 'expo-screen-capture';

/**
 * Hook to listen for screenshots only when an unpaid gallery is open.
 * Shows a gentle "Pay to get clean photos" alert with a Pay button.
 * Does NOT block screenshots, flag users, or request READ_MEDIA_IMAGES.
 * Gracefully degrades where screenshot detection is unsupported.
 */
export function useUnpaidGalleryScreenshotListener(
  isUnpaid: boolean,
  onPayPress?: () => void
) {
  useEffect(() => {
    if (!isUnpaid) return;

    let subscription: { remove: () => void } | undefined;

    try {
      subscription = ScreenCapture.addScreenshotListener(() => {
        Alert.alert(
          'Pay to get clean photos',
          'This gallery is locked. Pay with M-Pesa to unlock clean, high-resolution photos.',
          [
            { text: 'Not now', style: 'cancel' },
            { text: 'Pay', onPress: onPayPress },
          ]
        );
      });
    } catch {
      // Screenshot detection unavailable on this platform/OS version
      // Silently skip - no blocking, no flagging
    }

    return () => {
      subscription?.remove();
    };
  }, [isUnpaid, onPayPress]);
}