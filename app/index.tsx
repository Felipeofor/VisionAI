/**
 * Pantalla principal de VisionAI.
 * Interfaz ultra-simple y accesible para personas no videntes.
 */

import React, { useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Dimensions,
  Platform,
  AccessibilityInfo,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useVisionAI, AppState } from '@/hooks/useVisionAI';

const { width, height } = Dimensions.get('window');

// ─── Paleta de colores (alto contraste) ──────────────────────────────────────
const COLORS = {
  bg: '#000000',
  surface: 'rgba(0, 0, 0, 0.78)',
  primary: '#FFDD00',       // Amarillo — botón principal
  primaryDark: '#CC9900',
  danger: '#FF3B30',        // Rojo — grabando
  success: '#30D158',       // Verde — modo continuo activo
  textPrimary: '#FFFFFF',
  textSecondary: '#CCCCCC',
  border: '#333333',
};

// ─── Pantalla de permisos ─────────────────────────────────────────────────────

function PermissionScreen({ onRequest }: { onRequest: () => void }) {
  return (
    <SafeAreaView style={styles.permScreen}>
      <Text style={styles.permTitle} accessibilityRole="header">
        VisionAI
      </Text>
      <Text style={styles.permSubtitle}>
        Asistente de navegación para personas no videntes
      </Text>
      <Text style={styles.permText}>
        Para funcionar, la app necesita acceso a tu{'\n'}
        cámara y micrófono.
      </Text>
      <TouchableOpacity
        style={styles.permButton}
        onPress={onRequest}
        accessibilityRole="button"
        accessibilityLabel="Conceder permisos de cámara y micrófono"
        accessibilityHint="Toca para otorgar los permisos necesarios y comenzar"
      >
        <Text style={styles.permButtonText}>CONCEDER PERMISOS</Text>
      </TouchableOpacity>
    </SafeAreaView>
  );
}

// ─── Componente de estado ─────────────────────────────────────────────────────

const STATE_CONFIG: Record<
  AppState,
  { label: string; color: string; icon: string }
> = {
  idle:      { label: 'Listo',       color: COLORS.textSecondary, icon: '●' },
  recording: { label: 'Escuchando',  color: COLORS.danger,        icon: '⏺' },
  analyzing: { label: 'Analizando',  color: COLORS.primary,       icon: '◌' },
  speaking:  { label: 'Respondiendo',color: COLORS.success,       icon: '◆' },
  error:     { label: 'Error',       color: COLORS.danger,        icon: '⚠' },
};

function StateIndicator({ appState }: { appState: AppState }) {
  const cfg = STATE_CONFIG[appState];
  return (
    <View style={styles.stateRow} accessibilityLiveRegion="polite">
      <Text style={[styles.stateIcon, { color: cfg.color }]}>{cfg.icon}</Text>
      <Text style={[styles.stateLabel, { color: cfg.color }]}>
        {cfg.label.toUpperCase()}
      </Text>
    </View>
  );
}

// ─── Pantalla principal ───────────────────────────────────────────────────────

export default function HomeScreen() {
  const cameraRef = useRef<CameraView>(null);
  const [camPermission, requestCamPermission] = useCameraPermissions();

  const {
    appState,
    message,
    isContinuous,
    startVoice,
    stopVoice,
    cancelVoice,
    toggleContinuous,
    stopSpeaking,
  } = useVisionAI(cameraRef);

  // ── Permisos de cámara ──────────────────────────────────────────────────────
  if (!camPermission) {
    return (
      <View style={styles.loadingScreen}>
        <Text style={styles.loadingText}>Iniciando...</Text>
      </View>
    );
  }

  if (!camPermission.granted) {
    return (
      <PermissionScreen
        onRequest={async () => {
          await requestCamPermission();
        }}
      />
    );
  }

  // ── Estado del botón principal ─────────────────────────────────────────────
  const isRecording = appState === 'recording';
  const isBusy = appState === 'analyzing' || appState === 'speaking';

  const voiceButtonLabel = isRecording
    ? 'Suelta para enviar tu pregunta'
    : isBusy
    ? 'Procesando...'
    : 'Mantén presionado para hacer una pregunta';

  return (
    <View style={styles.container}>
      {/* Cámara en fondo completo */}
      <CameraView
        ref={cameraRef}
        style={StyleSheet.absoluteFill}
        facing="back"
        animateShutter={false}
        accessibilityLabel="Vista de la cámara trasera"
        accessibilityElementsHidden={true}
      />

      {/* Overlay de UI */}
      <SafeAreaView style={styles.overlay} edges={['top', 'bottom']}>

        {/* ─── Cabecera ───────────────────────────────────────────────────── */}
        <View style={styles.header}>
          <Text style={styles.appTitle} accessibilityRole="header">
            VisionAI
          </Text>
          <StateIndicator appState={appState} />
        </View>

        {/* ─── Caja de mensaje ────────────────────────────────────────────── */}
        <View
          style={styles.messageBox}
          accessible={true}
          accessibilityLabel={`Descripción: ${message}`}
          accessibilityLiveRegion="polite"
        >
          <Text style={styles.messageText} numberOfLines={6}>
            {message}
          </Text>
          {/* Botón para parar TTS */}
          {appState === 'speaking' && (
            <TouchableOpacity
              style={styles.stopSpeakButton}
              onPress={stopSpeaking}
              accessibilityRole="button"
              accessibilityLabel="Parar narración"
            >
              <Text style={styles.stopSpeakText}>■ PARAR</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Espaciador flexible */}
        <View style={styles.spacer} />

        {/* ─── Controles ──────────────────────────────────────────────────── */}
        <View style={styles.controls}>

          {/* Botón modo continuo */}
          <TouchableOpacity
            style={[
              styles.toggleButton,
              isContinuous && styles.toggleButtonActive,
            ]}
            onPress={toggleContinuous}
            disabled={isRecording}
            accessibilityRole="switch"
            accessibilityState={{ checked: isContinuous }}
            accessibilityLabel={
              isContinuous
                ? 'Modo automático activado. Toca para desactivar'
                : 'Modo automático desactivado. Toca para activar'
            }
            accessibilityHint="En modo automático, la app describe el entorno continuamente"
          >
            <Text style={[styles.toggleIcon, isContinuous && styles.toggleIconActive]}>
              {isContinuous ? '⏸' : '▶'}
            </Text>
            <Text style={[styles.toggleText, isContinuous && styles.toggleTextActive]}>
              MODO AUTO{'\n'}
              <Text style={styles.toggleSubText}>
                {isContinuous ? 'ACTIVO' : 'INACTIVO'}
              </Text>
            </Text>
          </TouchableOpacity>

          {/* Botón principal de voz */}
          <TouchableOpacity
            style={[
              styles.voiceButton,
              isRecording && styles.voiceButtonRecording,
              isBusy && styles.voiceButtonBusy,
            ]}
            onPressIn={startVoice}
            onPressOut={stopVoice}
            onLongPress={() => {/* ya manejado por onPressIn */}}
            delayLongPress={10000}
            disabled={isBusy && !isRecording}
            accessibilityRole="button"
            accessibilityLabel={voiceButtonLabel}
            accessibilityHint="Mantén presionado para hablar, suelta para enviar"
            accessible={true}
          >
            <Text style={styles.voiceButtonIcon}>
              {isRecording ? '🔴' : isBusy ? '⏳' : '🎤'}
            </Text>
            <Text style={styles.voiceButtonText}>
              {isRecording
                ? 'ESCUCHANDO...'
                : isBusy
                ? 'UN MOMENTO...'
                : 'HABLAR'}
            </Text>
            {!isRecording && !isBusy && (
              <Text style={styles.voiceButtonHint}>mantén presionado</Text>
            )}
          </TouchableOpacity>

        </View>

        {/* ─── Pie con instrucciones ───────────────────────────────────────── */}
        <View
          style={styles.footer}
          accessibilityLabel="Instrucciones: Usa el botón HABLAR para preguntar. El modo auto describe el entorno constantemente."
        >
          <Text style={styles.footerText}>
            {isRecording
              ? 'Suelta para enviar tu pregunta'
              : '🎤 Mantén HABLAR para preguntar · ▶ Activa el modo auto'}
          </Text>
        </View>

      </SafeAreaView>
    </View>
  );
}

// ─── Estilos ──────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  // Pantallas de carga / permisos
  loadingScreen: {
    flex: 1,
    backgroundColor: COLORS.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    color: COLORS.textPrimary,
    fontSize: 18,
  },
  permScreen: {
    flex: 1,
    backgroundColor: COLORS.bg,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  permTitle: {
    color: COLORS.primary,
    fontSize: 48,
    fontWeight: '900',
    letterSpacing: 2,
    marginBottom: 8,
  },
  permSubtitle: {
    color: COLORS.textSecondary,
    fontSize: 16,
    textAlign: 'center',
    marginBottom: 32,
  },
  permText: {
    color: COLORS.textPrimary,
    fontSize: 18,
    textAlign: 'center',
    lineHeight: 28,
    marginBottom: 48,
  },
  permButton: {
    backgroundColor: COLORS.primary,
    paddingVertical: 20,
    paddingHorizontal: 40,
    borderRadius: 16,
    minWidth: 260,
    alignItems: 'center',
  },
  permButtonText: {
    color: COLORS.bg,
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: 1,
  },

  // Layout principal
  container: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  overlay: {
    flex: 1,
    justifyContent: 'space-between',
  },

  // Cabecera
  header: {
    backgroundColor: COLORS.surface,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  appTitle: {
    color: COLORS.primary,
    fontSize: 26,
    fontWeight: '900',
    letterSpacing: 2,
  },
  stateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  stateIcon: {
    fontSize: 14,
  },
  stateLabel: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1,
  },

  // Caja de mensaje
  messageBox: {
    backgroundColor: COLORS.surface,
    marginHorizontal: 16,
    marginTop: 12,
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
    minHeight: 120,
  },
  messageText: {
    color: COLORS.textPrimary,
    fontSize: 18,
    lineHeight: 28,
    fontWeight: '500',
  },
  stopSpeakButton: {
    marginTop: 12,
    alignSelf: 'flex-end',
    backgroundColor: COLORS.danger,
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 8,
  },
  stopSpeakText: {
    color: COLORS.textPrimary,
    fontSize: 14,
    fontWeight: '700',
  },

  spacer: {
    flex: 1,
  },

  // Controles
  controls: {
    backgroundColor: COLORS.surface,
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: Platform.OS === 'android' ? 16 : 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    gap: 16,
  },

  // Botón modo continuo
  toggleButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.border,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 20,
    gap: 14,
    minHeight: 64,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  toggleButtonActive: {
    backgroundColor: 'rgba(48, 209, 88, 0.15)',
    borderColor: COLORS.success,
  },
  toggleIcon: {
    fontSize: 24,
    color: COLORS.textSecondary,
  },
  toggleIconActive: {
    color: COLORS.success,
  },
  toggleText: {
    color: COLORS.textSecondary,
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: 0.5,
    lineHeight: 20,
  },
  toggleTextActive: {
    color: COLORS.success,
  },
  toggleSubText: {
    fontSize: 12,
    fontWeight: '500',
    letterSpacing: 1,
  },

  // Botón principal de voz
  voiceButton: {
    backgroundColor: COLORS.primary,
    borderRadius: 20,
    paddingVertical: 24,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 110,
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 12,
    elevation: 8,
    gap: 4,
  },
  voiceButtonRecording: {
    backgroundColor: COLORS.danger,
    shadowColor: COLORS.danger,
  },
  voiceButtonBusy: {
    backgroundColor: COLORS.border,
    shadowOpacity: 0,
    elevation: 0,
  },
  voiceButtonIcon: {
    fontSize: 36,
  },
  voiceButtonText: {
    color: COLORS.bg,
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: 2,
  },
  voiceButtonHint: {
    color: 'rgba(0,0,0,0.6)',
    fontSize: 13,
    fontWeight: '500',
    letterSpacing: 0.5,
  },

  // Pie
  footer: {
    backgroundColor: COLORS.surface,
    paddingVertical: 10,
    paddingHorizontal: 20,
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  footerText: {
    color: COLORS.textSecondary,
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 20,
  },
});
