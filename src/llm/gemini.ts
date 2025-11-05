import { env } from '../env';
import { Persona } from '../core/session';
import { buildPersonaPrompt } from './persona';
import { retry } from '../utils/retry';

export async function llmGemini(text: string, persona: Persona, memory?: string, speakerName?: string): Promise<string> {
  if (!env.GEMINI_API_KEY) {
    return `[mock] ${text}`.slice(0, Math.max(16, persona.limits.maxChars));
  }

  // Use @google/genai; dynamic import to avoid ESM/CJS issues
  const { GoogleGenAI } = (await import('@google/genai')) as any;
  const ai = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });

  // Build system instruction from persona, with optional compressed memory
  let systemInstruction = buildPersonaPrompt(persona);
  systemInstruction += `\n\nCONVERSATION RULES:\n- Multiple users may speak; each input will be prefixed with "<Name> said: \"...\"".\n- Use names to keep context and personalize replies when appropriate.`;
  if (memory && memory.trim()) {
    systemInstruction += `\n\nCONTEXT MEMORY (compressed):\n${memory.trim()}`;
  }
  const prefix = speakerName ? `${speakerName} said: ` : 'User said (ASR): ';
  const userContents = `${prefix}"${text}"`;

  const maxOutputTokens = Math.max(32, Math.floor(persona.limits.maxChars / 4));
  const primary = env.GEMINI_MODEL || 'gemini-2.5-flash';
  const models = [primary, 'gemini-2.5-flash-lite', 'gemini-2.0-flash', 'gemini-2.0-flash-lite'];
  const seen = new Set<string>();

  for (const model of models) {
    if (seen.has(model)) continue; seen.add(model);
    try {
      const response = await retry(() => ai.models.generateContent({
        model,
        contents: userContents,
        config: { systemInstruction, temperature: 0.7, maxOutputTokens, thinkingBudget: 0 },
      }));
      let output: string = (response as any).text ?? '';
      if (!output || typeof output !== 'string') throw new Error('empty output');
      output = output.replace(/[\*_`]+/g, '').trim();
      if (output.length > persona.limits.maxChars + 75) output = output.slice(0, persona.limits.maxChars); // Has an error range of 75 char
      return output;
    } catch (_err) {
      // try next model (e.g., 503 overloaded)
      continue;
    }
  }

  // Final fallback string to keep the pipeline responsive
  const fallback = 'Estoy temporalmente ocupado. Intenta de nuevo en unos segundos.';
  return fallback.slice(0, persona.limits.maxChars);
}
