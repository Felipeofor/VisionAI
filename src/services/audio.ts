/**
 * Servicio de grabación de audio usando expo-av.
 * Graba en formato M4A/AAC compatible con la API de Gemini.
 */

import { Audio } from 'expo-av';
import * as FileSystem from 'expo-file-system/legacy';

// Opciones de grabación: M4A/AAC en ambas plataformas.
// Se usan valores numéricos directos para evitar que los enums de expo-av
// sean undefined en runtime tras la migración a v16 (SDK 54).
const RECORDING_OPTIONS: Audio.RecordingOptions = {
  android: {
    extension: '.m4a',
    outputFormat: 2,  // MPEG_4 = 2
    audioEncoder: 3,  // AAC = 3
    sampleRate: 16000,
    numberOfChannels: 1,
    bitRate: 64000,
  },
  ios: {
    extension: '.m4a',
    audioQuality: 96, // IOSAudioQuality.MEDIUM = 96
    sampleRate: 16000,
    numberOfChannels: 1,
    bitRate: 64000,
    linearPCMBitDepth: 16,
    linearPCMIsBigEndian: false,
    linearPCMIsFloat: false,
  },
  web: {
    mimeType: 'audio/webm',
    bitsPerSecond: 64000,
  },
};

export interface AudioResult {
  base64: string;
  mimeType: string;
  durationMs: number;
}

let activeRecording: Audio.Recording | null = null;

/** Solicita permisos y configura el modo de audio */
export async function setupAudio(): Promise<boolean> {
  const { granted } = await Audio.requestPermissionsAsync();
  if (!granted) return false;

  await Audio.setAudioModeAsync({
    allowsRecordingIOS: true,
    playsInSilentModeIOS: true,
    staysActiveInBackground: false,
    shouldDuckAndroid: true,
  });

  return true;
}

/** Inicia la grabación de audio */
export async function startRecording(): Promise<void> {
  if (activeRecording) {
    // Ya hay una grabación activa, cancelarla primero
    await cancelRecording();
  }

  const { recording } = await Audio.Recording.createAsync(RECORDING_OPTIONS);
  activeRecording = recording;
}

/**
 * Detiene la grabación y devuelve el audio como base64.
 * @returns AudioResult o null si hubo un error
 */
export async function stopRecording(): Promise<AudioResult | null> {
  if (!activeRecording) return null;

  const recording = activeRecording;
  activeRecording = null;

  try {
    // Obtener duración ANTES de detener (mientras isRecording es true,
    // durationMillis ya refleja el tiempo grabado correctamente).
    const status = await recording.getStatusAsync();
    const durationMs = (status as any).durationMillis ?? 1000;

    await recording.stopAndUnloadAsync();

    const uri = recording.getURI();
    if (!uri) return null;

    // Leer como base64 usando string literal (EncodingType es undefined en SDK 54).
    const base64 = await FileSystem.readAsStringAsync(uri, {
      encoding: 'base64' as any,
    });

    // Limpiar archivo temporal
    await FileSystem.deleteAsync(uri, { idempotent: true });

    return {
      base64,
      mimeType: 'audio/mp4', // M4A = audio/mp4
      durationMs,
    };
  } catch (error) {
    console.error('Error al detener grabación:', error);
    return null;
  }
}

/** Cancela la grabación activa sin devolver resultado */
export async function cancelRecording(): Promise<void> {
  if (!activeRecording) return;

  const recording = activeRecording;
  activeRecording = null;

  try {
    await recording.stopAndUnloadAsync();
    const uri = recording.getURI();
    if (uri) {
      await FileSystem.deleteAsync(uri, { idempotent: true });
    }
  } catch {
    // Ignorar errores de limpieza
  }
}

/** Restaura el modo de audio para reproducción después de grabar */
export async function restoreAudioMode(): Promise<void> {
  await Audio.setAudioModeAsync({
    allowsRecordingIOS: false,
    playsInSilentModeIOS: true,
    staysActiveInBackground: false,
    shouldDuckAndroid: false,
  });
}
