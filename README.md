# VisionAI

Asistente de navegación para personas no videntes. Usa la cámara del celular y la IA de Google Gemini para describir el entorno en tiempo real mediante voz.

## Características

- **Descripción del entorno en tiempo real** — Gemini analiza lo que ve la cámara y describe obstáculos, personas, señales y espacios.
- **Interacción por voz** — El usuario hace preguntas hablando. La app responde en audio.
- **Modo automático** — La app describe el entorno de forma continua, sin intervención del usuario.
- **Interfaz accesible** — Botones grandes, alto contraste, feedback háptico y soporte para lectores de pantalla (VoiceOver / TalkBack).
- **Solo español** — Toda la UI y las respuestas de la IA están en español.

---

## Requisitos previos

| Herramienta | Versión mínima |
|-------------|---------------|
| Node.js     | 18.x o superior |
| npm / yarn  | npm 9+ |
| Expo CLI    | `npx expo` (no requiere instalación global) |
| Expo Go     | Instalada en el celular (iOS o Android) |

---

## Setup rápido

### 1. Clonar e instalar dependencias

```bash
cd VisionAI
npm install
```

> Si hay advertencias de versión de paquetes Expo, ejecuta:
> ```bash
> npx expo install --fix
> ```

### 2. Configurar la API Key de Gemini

```bash
cp .env.example .env
```

Edita `.env` y reemplaza `tu_api_key_aqui` con tu clave real:

```
EXPO_PUBLIC_GEMINI_API_KEY=AIzaSy...tu_clave_aqui
```

**Obtener API Key gratis:**
1. Ve a [Google AI Studio](https://aistudio.google.com/app/apikey)
2. Inicia sesión con tu cuenta Google
3. Crea una nueva clave de API
4. Cópiala en el archivo `.env`

> La clave de Gemini tiene un **tier gratuito generoso** (suficiente para probar el MVP).

### 3. Iniciar el servidor de desarrollo

```bash
npx expo start
```

### 4. Abrir en el celular

1. Instala **Expo Go** desde la App Store o Google Play
2. Escanea el código QR que aparece en la terminal
3. La app cargará en tu celular

---

## Uso de la app

### Modo manual (preguntas por voz)

1. Apunta la cámara hacia el entorno
2. **Mantén presionado** el botón amarillo `HABLAR`
3. Habla tu pregunta (ej: "¿hay escaleras adelante?", "¿qué tengo frente a mí?")
4. **Suelta** el botón — la app captura la imagen y envía tu pregunta a Gemini
5. Escucha la respuesta en audio

### Modo automático (descripción continua)

1. Toca el botón `▶ MODO AUTO`
2. La app describe el entorno automáticamente cada pocos segundos
3. Toca `⏸ MODO AUTO` para desactivarlo

### Parar la narración

Mientras la app habla, aparece el botón `■ PARAR` para interrumpir el audio.

---

## Estructura del proyecto

```
VisionAI/
├── app/
│   ├── _layout.tsx          # Layout raíz (Stack sin header)
│   └── index.tsx            # Pantalla principal
├── src/
│   ├── constants/
│   │   └── prompts.ts       # Prompts del sistema en español
│   ├── hooks/
│   │   └── useVisionAI.ts   # Lógica principal: cámara + voz + Gemini
│   └── services/
│       ├── gemini.ts        # Llamadas a la API REST de Gemini
│       └── audio.ts         # Grabación de audio con expo-av
├── .env.example             # Variables de entorno requeridas
├── app.json                 # Configuración de Expo
├── package.json
└── README.md
```

---

## Arquitectura

```
Usuario habla
    │
    ▼
expo-av graba audio (M4A)
    │
    ▼
expo-camera captura frame de la cámara
    │
    ▼
expo-image-manipulator redimensiona (640px, JPEG)
    │
    ├── [Con audio] Gemini recibe imagen + audio → responde la pregunta
    └── [Sin audio] Gemini recibe imagen → describe el entorno
    │
    ▼
expo-speech lee la respuesta en español
```

---

## Variables de entorno

| Variable | Requerida | Descripción |
|----------|-----------|-------------|
| `EXPO_PUBLIC_GEMINI_API_KEY` | **Sí** | API Key de Google Gemini |
| `EXPO_PUBLIC_GEMINI_MODEL` | No | Modelo a usar (default: `gemini-2.0-flash`) |

> El prefijo `EXPO_PUBLIC_` es obligatorio para que Expo exponga la variable al bundle de la app.

---

## Build para producción (opcional)

Para generar un APK/IPA firmado se necesita EAS Build:

```bash
npm install -g eas-cli
eas login
eas build --platform android   # APK para Android
eas build --platform ios       # IPA para iOS (requiere cuenta Apple Developer)
```

---

## Limitaciones del MVP

- El modelo Gemini puede tardar 2-5 segundos por análisis según la conexión.
- En modo automático, la app espera a que termine de hablar antes del siguiente análisis.
- Se requiere conexión a internet (la IA corre en la nube).
- El reconocimiento de voz lo hace el propio Gemini (envía el audio al modelo), por lo que también requiere internet.

---

## Permisos requeridos

| Permiso | Uso |
|---------|-----|
| Cámara | Capturar imágenes del entorno |
| Micrófono | Grabar las preguntas del usuario |

---

## Tecnologías

- [Expo SDK 52](https://docs.expo.dev/) + React Native 0.76
- [expo-camera](https://docs.expo.dev/versions/latest/sdk/camera/) — captura de imagen
- [expo-av](https://docs.expo.dev/versions/latest/sdk/av/) — grabación de audio
- [expo-speech](https://docs.expo.dev/versions/latest/sdk/speech/) — text-to-speech
- [expo-haptics](https://docs.expo.dev/versions/latest/sdk/haptics/) — feedback háptico
- [expo-image-manipulator](https://docs.expo.dev/versions/latest/sdk/imagemanipulator/) — resize de imágenes
- [Google Gemini 2.0 Flash](https://ai.google.dev/gemini-api/docs) — análisis visual + comprensión de voz
