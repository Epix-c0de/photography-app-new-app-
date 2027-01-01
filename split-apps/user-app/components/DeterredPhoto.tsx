import { useState, useEffect, useRef, useCallback } from 'react';
import { Pressable, View, Text, StyleSheet, AppState } from 'react-native';
import { Image } from 'expo-image';

type DeterredPhotoProps = {
  uri: string;
  aspectRatio?: number;
  isUnpaid: boolean;
  style?: any;
  contentFit?: 'cover' | 'contain' | 'fill' | 'none' | 'scale-down';
  cachePolicy?: 'none' | 'disk' | 'memory' | 'memory-disk';
  transition?: number;
  priority?: 'low' | 'normal' | 'high';
  /** Called on a short tap (not when the user held to preview). */
  onPress?: () => void;
};

const REVEAL_DELAY_MS = 200;

/**
 * DeterredPhoto - Shows watermarked/preview images for unpaid galleries.
 *
 * Behavior (unpaid only):
 * - Blurred by default
 * - Clear while finger is pressed and held
 * - Re-blurs on release, when a parent scroll/swipe takes over, or when the app backgrounds
 * - Shows "Hold to preview" hint
 * - A short tap still calls onPress (e.g. to open the viewer)
 *
 * Paid galleries (isUnpaid=false): renders a normal Image with no blur, no hint.
 */
export function DeterredPhoto({
  uri,
  aspectRatio = 3 / 2,
  isUnpaid,
  style,
  contentFit = 'cover',
  cachePolicy,
  transition,
  priority,
  onPress,
}: DeterredPhotoProps) {
  const [revealed, setRevealed] = useState(false);
  const [appVisible, setAppVisible] = useState(true);
  const pressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isPressingRef = useRef(false);
  const wasRevealedRef = useRef(false);

  const clearTimer = useCallback(() => {
    if (pressTimerRef.current) {
      clearTimeout(pressTimerRef.current);
      pressTimerRef.current = null;
    }
  }, []);

  // Re-blur when app goes to background (unpaid previews only)
  useEffect(() => {
    if (!isUnpaid) return undefined;

    const handleAppStateChange = (nextAppState: string) => {
      if (nextAppState === 'background' || nextAppState === 'inactive') {
        isPressingRef.current = false;
        clearTimer();
        setRevealed(false);
        setAppVisible(false);
      } else if (nextAppState === 'active') {
        setAppVisible(true);
      }
    };

    const subscription = AppState.addEventListener('change', handleAppStateChange);
    return () => {
      clearTimer();
      subscription?.remove?.();
    };
  }, [isUnpaid, clearTimer]);

  // Reset reveal state when unpaid status changes
  useEffect(() => {
    if (!isUnpaid) {
      isPressingRef.current = false;
      wasRevealedRef.current = false;
      clearTimer();
      setRevealed(false);
    }
  }, [isUnpaid, clearTimer]);

  const handlePressIn = useCallback(() => {
    if (!isUnpaid) return;
    isPressingRef.current = true;
    wasRevealedRef.current = false;
    clearTimer();
    // Small delay so taps and the start of a scroll don't flash the photo
    pressTimerRef.current = setTimeout(() => {
      if (isPressingRef.current) {
        wasRevealedRef.current = true;
        setRevealed(true);
      }
    }, REVEAL_DELAY_MS);
  }, [isUnpaid, clearTimer]);

  const handlePressOut = useCallback(() => {
    isPressingRef.current = false;
    clearTimer();
    setRevealed(false);
  }, [clearTimer]);

  const handleResponderTerminate = useCallback(() => {
    // Called when a gesture is interrupted (e.g. the list scroll takes over)
    isPressingRef.current = false;
    clearTimer();
    setRevealed(false);
  }, [clearTimer]);

  const handlePress = useCallback(() => {
    // A long hold was a preview, not a tap: don't also open the viewer
    if (wasRevealedRef.current) {
      wasRevealedRef.current = false;
      return;
    }
    onPress?.();
  }, [onPress]);

  if (!isUnpaid) {
    // Paid gallery - normal image, no deterrence
    return (
      <Image
        source={{ uri }}
        style={[{ width: '100%', aspectRatio }, style]}
        contentFit={contentFit}
        cachePolicy={cachePolicy}
        transition={transition}
        priority={priority}
      />
    );
  }

  const visible = revealed && appVisible;

  return (
    <Pressable
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      onResponderTerminate={handleResponderTerminate}
      onPress={handlePress}
      style={[{ width: '100%', aspectRatio }, style]}
    >
      <View style={styles.container}>
        <Image
          source={{ uri }}
          style={styles.image}
          contentFit={contentFit}
          cachePolicy={cachePolicy}
          transition={transition}
          priority={priority}
          blurRadius={visible ? 0 : 12}
        />
        {/* Dim overlay while blurred to make it harder to read through */}
        {!visible ? (
          <View style={styles.blurOverlay} pointerEvents="none" />
        ) : null}
        {!visible ? (
          <View style={styles.hintContainer} pointerEvents="none">
            <Text style={styles.hintText}>Hold to preview</Text>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    height: '100%',
    position: 'relative',
    overflow: 'hidden',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  blurOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.18)',
  },
  hintContainer: {
    position: 'absolute',
    bottom: 10,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  hintText: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: 12,
    fontWeight: '500',
    backgroundColor: 'rgba(0,0,0,0.55)',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 20,
    textAlign: 'center',
    overflow: 'hidden',
  },
});

export default DeterredPhoto;
