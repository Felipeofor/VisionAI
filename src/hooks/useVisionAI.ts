/**
 * Hook principal de VisionAI.
 * Orquesta cámara, grabación de voz, Gemini y TTS.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { CameraView } from 'expo-camera';
import * as ImageManipulator from 'expo-image-manipulator';
import * as Speech from 'expo-speech';
import * as Haptics from 'expo-haptics';

import { analyzeWithGemini } from '@/services/gemini';
import {
  startRecording,
  stopRecording,
  cancelRecording,
  restoreAudioMode,
  setupAudio,
  AudioResult,
} from '@/services/audio';
import {
  SYSTEM_PROMPT,
  DESCRIBE_ENVIRONMENT_PROMPT,
  ANSWER_QUESTION_PROMPT,
  UI_MESSAGES,
} from '@/constants/prompts';

// ─── Tipos ──────────────────────────────────────────────────────────────────

export type AppState =
  | 'idle'
  | 'recording'
  | 'analyzing'
  | 'speaking'
  | 'error';

export interface VisionAIState {
  appState: AppState;
  message: string;
  isContinuous: boolean;
  isAudioReady: boolean;
  lastError: string | null;
}

export interface VisionAIActions {
  startVoice: () => Promise<void>;
  stopVoice: () => Promise<void>;
  cancelVoice: () => Promise<void>;
  toggleContinuous: () => void;
  stopSpeaking: () => void;
}

// ─── Constantes ──────────────────────────────────────────────────────────────

/** Intervalo entre análisis en modo continuo (ms). Se aplica DESPUÉS del TTS. */
const CONTINUOUS_PAUSE_MS = 2000;

/** Ancho máximo de imagen enviada a Gemini (reduce tamaño y latencia) */
const IMAGE_MAX_WIDTH = 640;

// ─── Hook ────────────────────────────────────────────────────────────────────

export function useVisionAI(cameraRef: React.RefObject<CameraView | null>) {
  const [appState, setAppState] = useState<AppState>('idle');
  const [message, setMessage] = useState(UI_MESSAGES.idle);
  const [isContinuous, setIsContinuous] = useState(false);
  const [isAudioReady, setIsAudioReady] = useState(false);
  const [lastError, setLastError] = useState<string | null>(null);

  // Refs para evitar closures obsoletas en callbacks asíncronos
  const isContinuousRef = useRef(false);
  const appStateRef = useRef<AppState>('idle');
  const continuousTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Sincronizar refs con state
  useEffect(() => {
    isContinuousRef.current = isContinuous;
  }, [isContinuous]);

  useEffect(() => {
    appStateRef.current = appState;
  }, [appState]);

  // ─── Inicialización ───────────────────────────────────────────────────────

  useEffect(() => {
    let mounted = true;
    setupAudio().then((granted) => {
      if (mounted) setIsAudioReady(granted);
    });
    return () => {
      mounted = false;
    };
  }, []);

  // ─── TTS helpers ──────────────────────────────────────────────────────────

  /** Habla el texto en español y devuelve una promesa que resuelve al terminar */
  const speak = useCallback((text: string): Promise<void> => {
    return new Promise((resolve) => {
      Speech.stop(); // Cortar cualquier TTS activo
      Speech.speak(text, {
        language: 'es-ES',
        pitch: 1.0,
        rate: 0.95,
        onDone: resolve,
        onError: resolve, // Si hay error, seguir igualmente
        onStopped: resolve,
      });
    });
  }, []);

  const stopSpeaking = useCallback(() => {
    Speech.stop();
  }, []);

  // ─── Captura y análisis ───────────────────────────────────────────────────

  const captureAndAnalyze = useCallback(
    async (audioData?: AudioResult) => {
      const camera = cameraRef.current;
      if (!camera) {
        setMessage('Cámara no disponible.');
        setAppState('idle');
        return;
      }

      setAppState('analyzing');
      setMessage(UI_MESSAGES.analyzing);
      appStateRef.current = 'analyzing';

      try {
        // 1. Capturar foto
        const photo = await camera.takePictureAsync({
          base64: false,
          quality: 0.85,
          exif: false,
          skipProcessing: true,
        });

        if (!photo?.uri) {
          throw new Error('No se pudo capturar la imagen.');
        }

        // 2. Redimensionar para reducir tamaño de payload
        const resized = await ImageManipulator.manipulateAsync(
          photo.uri,
          [{ resize: { width: IMAGE_MAX_WIDTH } }],
          {
            compress: 0.75,
            format: ImageManipulator.SaveFormat.JPEG,
            base64: true,
          }
        );

        if (!resized.base64) {
          throw new Error('Error al procesar la imagen.');
        }

        // 3. Elegir prompt según si hay audio o no
        const textPrompt = audioData
          ? ANSWER_QUESTION_PROMPT
          : DESCRIBE_ENVIRONMENT_PROMPT;

        // 4. Llamar a Gemini
        const { text } = await analyzeWithGemini({
          imageBase64: resized.base64,
          textPrompt,
          systemPrompt: SYSTEM_PROMPT,
          audioBase64: audioData?.base64,
          audioMimeType: audioData?.mimeType,
        });

        // 5. Restablecer audio mode antes de TTS
        await restoreAudioMode();

        // 6. Mostrar y leer respuesta
        setMessage(text);
        setAppState('speaking');
        appStateRef.current = 'speaking';

        await speak(text);

      } catch (error: unknown) {
        const msg =
          error instanceof Error
            ? error.message
            : 'Error desconocido al analizar el entorno.';
        console.error('VisionAI error:', msg);
        setLastError(msg);

        await restoreAudioMode();

        const errorMsg = 'No pude analizar el entorno. Revisa tu conexión e intenta de nuevo.';
        setMessage(errorMsg);
        setAppState('error');
        appStateRef.current = 'error';

        await speak(errorMsg);
      }

      setAppState('idle');
      appStateRef.current = 'idle';
      setLastError(null);
    },
    [cameraRef, speak]
  );

  // ─── Modo continuo ────────────────────────────────────────────────────────

  useEffect(() => {
    if (!isContinuous) {
      if (continuousTimerRef.current) {
        clearTimeout(continuousTimerRef.current);
        continuousTimerRef.current = null;
      }
      return;
    }

    let cancelled = false;

    const loop = async () => {
      while (isContinuousRef.current && !cancelled) {
        // Solo analizar cuando está en reposo
        if (appStateRef.current === 'idle') {
          await captureAndAnalyze();
        }
        // Esperar pausa antes del próximo análisis
        await new Promise<void>((resolve) => {
          continuousTimerRef.current = setTimeout(resolve, CONTINUOUS_PAUSE_MS);
        });
      }
    };

    loop();

    return () => {
      cancelled = true;
      if (continuousTimerRef.current) {
        clearTimeout(continuousTimerRef.current);
      }
    };
  }, [isContinuous, captureAndAnalyze]);

  // ─── Acciones de voz ──────────────────────────────────────────────────────

  const startVoice = useCallback(async () => {
    if (appStateRef.current !== 'idle') return;
    if (!isAudioReady) {
      const granted = await setupAudio();
      if (!granted) {
        setMessage('Sin permiso de micrófono. Actívalo en la configuración.');
        return;
      }
      setIsAudioReady(true);
    }

    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    // Pausar modo continuo durante la grabación
    const wasContinuous = isContinuousRef.current;
    if (wasContinuous) {
      setIsContinuous(false);
    }

    setAppState('recording');
    appStateRef.current = 'recording';
    setMessage(UI_MESSAGES.recording);

    try {
      await startRecording();
    } catch (error) {
      console.error('Error al iniciar grabación:', error);
      setAppState('idle');
      appStateRef.current = 'idle';
      setMessage(UI_MESSAGES.idle);
      if (wasContinuous) setIsContinuous(true);
    }
  }, [isAudioReady]);

  const stopVoice = useCallback(async () => {
    if (appStateRef.current !== 'recording') return;

    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    const audioData = await stopRecording();

    // Si el audio es muy corto (< 0.5s), ignorarlo
    if (!audioData || audioData.durationMs < 500) {
      setAppState('idle');
      appStateRef.current = 'idle';
      setMessage(UI_MESSAGES.idle);
      return;
    }

    await captureAndAnalyze(audioData);
  }, [captureAndAnalyze]);

  const cancelVoice = useCallback(async () => {
    if (appStateRef.current !== 'recording') return;
    await cancelRecording();
    setAppState('idle');
    appStateRef.current = 'idle';
    setMessage(UI_MESSAGES.idle);
  }, []);

  // ─── Toggle modo continuo ─────────────────────────────────────────────────

  const toggleContinuous = useCallback(async () => {
    const next = !isContinuousRef.current;
    setIsContinuous(next);

    await Haptics.impactAsync(
      next
        ? Haptics.ImpactFeedbackStyle.Heavy
        : Haptics.ImpactFeedbackStyle.Light
    );

    const msg = next ? UI_MESSAGES.continuousOn : UI_MESSAGES.continuousOff;
    setMessage(msg);

    // Anunciar el cambio de modo por voz
    await restoreAudioMode();
    await speak(msg);
  }, [speak]);

  return {
    // Estado
    appState,
    message,
    isContinuous,
    isAudioReady,
    lastError,
    // Acciones
    startVoice,
    stopVoice,
    cancelVoice,
    toggleContinuous,
    stopSpeaking,
  };
}
