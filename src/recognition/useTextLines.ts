import { useMemo } from 'react';
import { Platform } from 'react-native';
import { CommonResolutions, useFrameOutput } from 'react-native-vision-camera';
import { type Text, useTextRecognition } from 'react-native-vision-camera-ocr-plus';
import { scheduleOnRN } from 'react-native-worklets';
import type { TextLine } from './evidence';

export interface TextSample {
  lines: TextLine[];
  /** Size of the camera image that was read, e.g. "1920x1440 right". */
  frame: string;
}

const SAMPLE_MS = 250;
/** Kept outside the hook: a new object would create a new recognizer. */
const OCR_OPTIONS = { language: 'latin', frameSkipThreshold: 3 } as const;

/**
 * Camera output that reads text about four times a second.
 * `onSample` and `onError` must be stable (useCallback).
 */
export function useTextLines(onSample: (sample: TextSample) => void, onError: (message: string) => void) {
  const { recognizer } = useTextRecognition(OCR_OPTIONS);

  const onFrame = useMemo(() => {
    const deliver = (text: Text, frame: string) => {
      const lines = text.blocks.flatMap((b) =>
        b.lines.map(({ lineText, lineFrame: f }) => ({
          text: lineText,
          cx: f.boundingCenterX,
          cy: f.boundingCenterY,
          w: f.width,
          h: f.height,
        })),
      );
      onSample({ lines, frame });
    };
    return (frame: Parameters<NonNullable<Parameters<typeof useFrameOutput>[0]['onFrame']>>[0]) => {
      'worklet';
      try {
        const buffer = frame.getNativeBuffer();
        let result: Text | undefined;
        try {
          // Returns the last finished reading at once; new readings run in the background.
          result = recognizer.scanFrame(buffer.pointer, frame.orientation) as Text | undefined;
        } finally {
          buffer.release();
        }
        const memory = globalThis as { lastTextSample?: number };
        const now = Date.now();
        if (result && now - (memory.lastTextSample ?? 0) >= SAMPLE_MS) {
          memory.lastTextSample = now;
          scheduleOnRN(deliver, result, `${frame.width}x${frame.height} ${frame.orientation}`);
        }
      } catch (e) {
        scheduleOnRN(onError, String(e));
      } finally {
        frame.dispose();
      }
    };
  }, [recognizer, onSample, onError]);

  return useFrameOutput({
    // The set code and collector number are tiny, so the default 720p is not enough.
    targetResolution: CommonResolutions.FHD_4_3,
    pixelFormat: Platform.OS === 'android' ? 'rgb' : 'yuv', // the OCR library needs RGB on Android
    onFrame,
    onFrameDropped: ignoreDrop,
  });
}

/** Dropping frames is expected: only a few per second are needed. */
const ignoreDrop = () => {};
