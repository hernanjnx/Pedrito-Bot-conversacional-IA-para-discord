import { env } from '../env';
import { retry } from '../utils/retry';

// Maintains a concise rolling summary of the conversation.
export async function updateSummary(prev: string, userText: string, assistantText: string): Promise<string> {
  if (!env.GEMINI_API_KEY) {
    // cheap mock: keep last two turns
    const next = `${prev}\nU: ${userText}\nA: ${assistantText}`.split(/\n/).slice(-6).join('\n');
    return next.slice(-800);
  }

  const { GoogleGenAI } = (await import('@google/genai')) as any;
  const ai = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });

  const systemInstruction = [
    'You maintain a concise running summary for a voice chat.',
    'Keep it under 800 characters. No formatting. Spanish.',
    'Include key facts, names, preferences, goals. No filler.',
  ].join(' ');

  const contents = `Resumen previo:\n${prev || '(vacío)'}\n\nNuevo turno:\nUsuario: ${userText}\nAsistente: ${assistantText}\n\nDevuelve solo el nuevo resumen actualizado.`;

  const models = [
    'gemini-2.0-flash-lite',
    'gemini-2.0-flash',
  ];

  for (const model of models) {
    try {
      const resp = await retry(() => ai.models.generateContent({
        model,
        contents,
        config: { systemInstruction, temperature: 0.2, maxOutputTokens: 256 },
      }));
      const txt: string = (resp as any).text || '';
      if (txt && txt.trim()) return txt.trim().slice(0, 800);
    } catch {
      // try next model
      continue;
    }
  }

  // Graceful fallback: append and trim locally
  const appended = `${prev}\nU: ${userText}\nA: ${assistantText}`;
  return appended.split(/\n/).slice(-20).join('\n').slice(-800);
}

