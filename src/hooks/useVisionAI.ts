/**
 * Hook principal de VisionAI.
 * Captura un frame de la cámara, lo envía a Gemini y lee la respuesta en voz alta.
 */

import { useCallback, useRef, useState } from 'react';
import { CameraView } from 'expo-camera';
import * as ImageManipulator from 'expo-image-manipulator';
import * as Speech from 'expo-speech';
import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

import { analyzeWithGemini } from '@/services/gemini';
import { SYSTEM_PROMPT, DESCRIBE_ENVIRONMENT_PROMPT, UI_MESSAGES } from '@/constants/prompts';

export type AppState = 'idle' | 'analyzing' | 'speaking' | 'error';

const IMAGE_MAX_WIDTH = 640;

export function useVisionAI(cameraRef: React.RefObject<CameraView | null>) {
  const [appState, setAppState] = useState<AppState>('idle');
  const [message, setMessage] = useState(UI_MESSAGES.idle);
  const appStateRef = useRef<AppState>('idle');

  const updateState = (s: AppState, msg: string) => {
    setAppState(s);
    appStateRef.current = s;
    setMessage(msg);
  };

  const speak = useCallback((text: string): Promise<void> => {
    return new Promise((resolve) => {
      Speech.stop();
      Speech.speak(text, {
        language: 'es-ES',
        pitch: 1.0,
        rate: 0.95,
        onDone: resolve,
        onError: () => resolve(),
        onStopped: resolve,
      });
    });
  }, []);

  const stopSpeaking = useCallback(() => Speech.stop(), []);

  const capture = useCallback(async () => {
    if (appStateRef.current !== 'idle') return;

    if (Platform.OS !== 'web') {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    }

    const camera = cameraRef.current;
    if (!camera) {
      updateState('error', 'Cámara no disponible.');
      return;
    }

    updateState('analyzing', UI_MESSAGES.analyzing);

    try {
      const photo = await camera.takePictureAsync({
        base64: false,
        quality: 0.85,
        exif: false,
        skipProcessing: true,
      });

      if (!photo?.uri) throw new Error('No se pudo capturar la imagen.');

      const resized = await ImageManipulator.manipulateAsync(
        photo.uri,
        [{ resize: { width: IMAGE_MAX_WIDTH } }],
        { compress: 0.75, format: ImageManipulator.SaveFormat.JPEG, base64: true }
      );

      if (!resized.base64) throw new Error('Error al procesar la imagen.');

      const { text } = await analyzeWithGemini({
        imageBase64: resized.base64,
        textPrompt: DESCRIBE_ENVIRONMENT_PROMPT,
        systemPrompt: SYSTEM_PROMPT,
      });

      updateState('speaking', text);
      await speak(text);

    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Error desconocido.';
      const errorMsg = 'No pude analizar el entorno. Revisá tu conexión e intentá de nuevo.';
      updateState('error', errorMsg);
      await speak(errorMsg);
      console.error('VisionAI:', msg);
    }

    updateState('idle', UI_MESSAGES.idle);
  }, [cameraRef, speak]);

  return { appState, message, capture, stopSpeaking };
}
