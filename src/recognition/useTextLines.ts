import { useMemo } from 'react';
import { Platform } from 'react-native';
import { CommonResolutions, useFrameOutput } from 'react-native-vision-camera';
import { type Text, useTextRecognition } from 'react-native-vision-camera-ocr-plus';
import { scheduleOnRN } from 'react-native-worklets';
import type { Bitmap } from './artMatch';
import type { TextLine } from './evidence';
import { shrinkFrame } from './shrinkFrame';

export interface TextSample {
  lines: TextLine[];
  /** Small upright copy of the camera image, for comparing artwork. Missing when it could not be read. */
  photo?: Bitmap;
  /** Camera pixels per photo pixel. */
  scale: number;
}

const SAMPLE_MS = 250;
const PHOTO_WIDTH = 270;
/** Kept outside the hook: a new object would create a new recognizer. */
const OCR_OPTIONS = { language: 'latin', frameSkipThreshold: 3 } as const;

/**
 * Camera output that reads text about four times a second.
 * `onSample` and `onError` must be stable (useCallback).
 */
export function useTextLines(onSample: (sample: TextSample) => void, onError: (message: string) => void) {
  const { recognizer } = useTextRecognition(OCR_OPTIONS);

  const onFrame = useMemo(() => {
    const deliver = (text: Text, photo: Bitmap | undefined, scale: number) => {
      const lines = text.blocks.flatMap((b) =>
        b.lines.map(({ lineText, lineFrame: f }) => ({
          text: lineText,
          cx: f.boundingCenterX,
          cy: f.boundingCenterY,
          w: f.width,
          h: f.height,
        })),
      );
      onSample({ lines, photo, scale });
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
          const sideways = frame.orientation === 'left' || frame.orientation === 'right';
          const scale = (sideways ? frame.height : frame.width) / PHOTO_WIDTH;
          let photo: Bitmap | undefined;
          if (result.blocks.length > 0 && frame.hasPixelBuffer && !frame.isPlanar) {
            try {
              photo = shrinkFrame(
                new Uint8Array(frame.getPixelBuffer()),
                frame.width,
                frame.height,
                frame.bytesPerRow,
                frame.orientation,
                frame.pixelFormat === 'rgb-bgra-8-bit',
                PHOTO_WIDTH,
              );
            } catch {
              // Scanning still works from the text alone.
            }
          }
          scheduleOnRN(deliver, result, photo, scale);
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
