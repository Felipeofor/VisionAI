/**
 * Servicio para comunicarse con la API de Google Gemini (REST).
 * Soporta entradas multimodales: imagen + audio + texto.
 */

const GEMINI_BASE_URL =
  'https://generativelanguage.googleapis.com/v1beta/models';

function getApiKey(): string {
  const key = process.env.EXPO_PUBLIC_GEMINI_API_KEY;
  if (!key || key === 'tu_api_key_aqui') {
    throw new Error(
      'EXPO_PUBLIC_GEMINI_API_KEY no está configurada en el archivo .env'
    );
  }
  return key;
}

function getModel(): string {
  return process.env.EXPO_PUBLIC_GEMINI_MODEL ?? 'gemini-2.5-flash';
}

export interface GeminiRequest {
  /** Base64 de la imagen JPEG capturada por la cámara */
  imageBase64: string;
  /** Prompt de texto principal */
  textPrompt: string;
  /** Prompt del sistema (instrucciones del asistente) */
  systemPrompt: string;
  /** Base64 del audio grabado por el usuario (opcional) */
  audioBase64?: string;
  /** MIME type del audio: 'audio/mp4', 'audio/mpeg', etc. */
  audioMimeType?: string;
}

export interface GeminiResponse {
  text: string;
}

/**
 * Envía imagen (y opcionalmente audio) a Gemini y devuelve la descripción.
 */
export async function analyzeWithGemini(
  request: GeminiRequest
): Promise<GeminiResponse> {
  const apiKey = getApiKey();
  const model = getModel();
  const url = `${GEMINI_BASE_URL}/${model}:generateContent?key=${apiKey}`;

  // Construir las partes del mensaje
  const parts: object[] = [];

  // 1. Imagen de la cámara (siempre presente)
  parts.push({
    inlineData: {
      mimeType: 'image/jpeg',
      data: request.imageBase64,
    },
  });

  // 2. Audio de la pregunta del usuario (si existe)
  if (request.audioBase64 && request.audioMimeType) {
    parts.push({
      inlineData: {
        mimeType: request.audioMimeType,
        data: request.audioBase64,
      },
    });
  }

  // 3. Instrucción de texto
  parts.push({ text: request.textPrompt });

  const body = {
    systemInstruction: {
      parts: [{ text: request.systemPrompt }],
    },
    contents: [
      {
        role: 'user',
        parts,
      },
    ],
    generationConfig: {
      maxOutputTokens: 1024,
      temperature: 0.4,
      topP: 0.9,
    },
    safetySettings: [
      {
        category: 'HARM_CATEGORY_HARASSMENT',
        threshold: 'BLOCK_NONE',
      },
      {
        category: 'HARM_CATEGORY_DANGEROUS_CONTENT',
        threshold: 'BLOCK_NONE',
      },
    ],
  };

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(
      `Error de Gemini (${response.status}): ${errorBody}`
    );
  }

  const data = await response.json();

  // Extraer el texto de la respuesta
  const text: string | undefined =
    data?.candidates?.[0]?.content?.parts?.[0]?.text;

  if (!text) {
    // Verificar si fue bloqueado por seguridad
    const finishReason = data?.candidates?.[0]?.finishReason;
    if (finishReason === 'SAFETY') {
      return { text: 'No pude analizar esta imagen por motivos de seguridad.' };
    }
    throw new Error('Respuesta vacía de Gemini');
  }

  return { text: text.trim() };
}
