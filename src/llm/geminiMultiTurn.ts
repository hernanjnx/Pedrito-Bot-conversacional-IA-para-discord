import { env } from '../env';
import { Persona } from '../core/session';
import { buildPersonaPrompt } from './persona';
import { retry } from '../utils/retry';
import { createHash } from 'node:crypto';

type ChatHandle = any; // Using any to be resilient to SDK shape changes

type CacheKey = string; // `${guildId}:${personaSig}`

const chatCache = new Map<CacheKey, ChatHandle>();

function personaSignature(p: Persona): string {
  const obj = {
    name: p.name,
    apodos: Array.isArray(p.apodos) ? [...p.apodos] : [],
    personality: p.personality,
    backstory: p.backstory,
    scenario: p.scenario,
    interactionStyle: p.interactionStyle,
    limits: p.limits,
    extra: p.extra ?? '',
  };
  const raw = JSON.stringify(obj);
  return createHash('sha1').update(raw).digest('hex');
}

function sanitizeAndTrim(output: string, maxChars: number): string {
  let out = (output || '').replace(/[\*_`]+/g, '').trim();
  if (out.length > maxChars + 150) out = out.slice(0, maxChars);
  return out;
}

function seedHistory(persona: Persona) {
  // Seed a minimal two-turn history so the chat is not empty.
  // Keep this generic and short; persona style comes from systemInstruction.
  const user = { role: 'user', parts: [{ text: 'Contexto: sigue las instrucciones del sistema (persona) y responde en consecuencia.' }] } as any;
  const model = { role: 'model', parts: [{ text: 'Entendido. Mantendré el estilo y los límites.' }] } as any;
  return [user, model];
}

async function getOrCreateChat(guildId: string, persona: Persona, memory?: string): Promise<ChatHandle> {
  const sig = personaSignature(persona);
  const key = `${guildId}:${sig}`;
  const cached = chatCache.get(key);
  if (cached) return cached;

  // No API key -> throw to let caller fallback to single-turn
  if (!env.GEMINI_API_KEY) throw new Error('GEMINI_API_KEY missing');

  const { GoogleGenAI } = (await import('@google/genai')) as any;
  
  const ai = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });

  let systemInstruction = buildPersonaPrompt(persona);
  if (memory && memory.trim()) {
    systemInstruction += `\n\nCONTEXT MEMORY (compressed):\n${memory.trim()}`;
  }

  const maxOutputTokens = persona.limits.maxChars * 4; // ~4 chars per token
  const model = env.GEMINI_MODEL || 'gemini-2.5-flash';

  const history = seedHistory(persona);
  let chat: ChatHandle | null = null;

  const tools = [  // Allows the model to search in internet if needed
    { googleSearch: {} },
  ];


  // Preferred API path: ai.chats.create (newer SDKs)
  try {
    const hasChatsCreate = !!(ai as any)?.chats && typeof (ai as any).chats.create === 'function';
    if (hasChatsCreate) {
      console.log(`[llm-mt] creating chat via ai.chats.create model=${model} hist=${history.length} memLen=${memory?.length || 0}`);
      chat = await (ai as any).chats.create({
        model,
        history,
        config: { 
          systemInstruction, 
          temperature: 1, 
          responseMimeType: 'text/plain', 
          thinkingConfig: {
            thinkingBudget: 1000,
          },
          tools: tools, // With googleSearch tool
        }
      });
    }
  } catch (e) {
    console.warn('[llm-mt] chats.create failed; will try startChat fallback', e instanceof Error ? e.message : String(e));
  }

  // Fallback for older SDKs: getGenerativeModel().startChat
  if (!chat) {
    try {
      console.log(`[llm-mt] creating chat via model.startChat model=${model} hist=${history.length} memLen=${memory?.length || 0}`);
      const genModel = (ai as any).getGenerativeModel({ model, systemInstruction });
      chat = genModel.startChat({ history, generationConfig: { temperature: 0.7, maxOutputTokens, responseMimeType: 'text/plain' } });
    } catch (e) {
      console.error('[llm-mt] startChat fallback failed', e instanceof Error ? e.stack || e.message : String(e));
      throw e;
    }
  }

  chatCache.set(key, chat as ChatHandle);
  return chat as ChatHandle;
}

function extractText(res: any): string {
  if (!res) return "";
  if (typeof res.text === "string" && res.text) return res.text; // por si tu wrapper la añade
  const chunks =
    (res.candidates ?? [])
      .flatMap((c: any) => c?.content?.parts ?? [])
      .map((p: any) => typeof p?.text === "string" ? p.text : "")
      .filter(Boolean);
  return chunks.join("").trim();
}

export async function llmGeminiMultiTurn(
  guildId: string,
  text: string,
  persona: Persona,
  memory?: string,
  speakerName?: string,
): Promise<string> {
  // Mock or fallback when API key is absent
  if (!env.GEMINI_API_KEY) {
    return `[mock-mt] ${text}`.slice(0, Math.max(16, persona.limits.maxChars));
  }

  try {
    const chat = await getOrCreateChat(guildId, persona, memory);
    console.log('[llm-mt] sendMessage start');
    const prefix = speakerName ? `${speakerName} said: ` : 'User said (ASR): ';
    const res: any = await retry<any>(() => (chat as any).sendMessage({ message: `${prefix}"${text}"` }));
    let out = extractText(res);
    if (!out || typeof out !== 'string') out = '';
    if (!out) {
      const c0 = (res as any)?.candidates?.[0];
      const finish = c0?.finishReason;
      const block = (res as any)?.promptFeedback?.blockReason;
      console.warn('[llm-mt] empty output; finishReason=%s blockReason=%s keys=%j', finish, block, Object.keys(res || {}));
      // If recitation/safety/blocklist, retry by asking for a paraphrase (no literal quotes)
      if (finish === 'RECITATION' || block) {
        const paraphrase = `${prefix}"${text}"\nPor favor, responde en tus propias palabras sin citas literales.`;
        const res2: any = await retry<any>(() => (chat as any).sendMessage({ message: paraphrase }));
        out = (res2 as any)?.text ?? '';
      }
    }
    const clean = sanitizeAndTrim(out || '', persona.limits.maxChars);
    console.log(`[llm-mt] sendMessage done len=${clean.length}`);
    return clean || '...';
  } catch (err) {
    // Drop cached chat for this signature and retry once by recreating
    try {
      const sig = personaSignature(persona);
      const key = `${guildId}:${sig}`;
      chatCache.delete(key);
      console.warn('[llm-mt] first attempt failed; recreating chat. Reason:', err instanceof Error ? err.message : String(err));
      const chat = await getOrCreateChat(guildId, persona, memory);
      const prefix = speakerName ? `${speakerName} said: ` : 'User said (ASR): ';
      const res: any = await retry<any>(() => (chat as any).sendMessage({ message: `${prefix}"${text}"` }));
      let out: string = (res as any)?.text ?? '';
      if (!out || typeof out !== 'string') out = '';
      if (!out) {
        const c0 = (res as any)?.candidates?.[0];
        const finish = c0?.finishReason;
        const block = (res as any)?.promptFeedback?.blockReason;
        console.warn('[llm-mt] empty output after recreate; finishReason=%s blockReason=%s', finish, block);
      }
      const clean = sanitizeAndTrim(out || '', persona.limits.maxChars);
      if (!clean) throw new Error('empty output');
      return clean;
    } catch (e2) {
      // Final fallback to single-turn to keep the pipeline responsive
      console.warn('[llm-mt] second attempt failed; falling back to single-turn. Reason:', e2 instanceof Error ? e2.stack || e2.message : String(e2));
      const { llmGemini } = await import('./gemini');
      return llmGemini(text, persona, memory, speakerName);
    }
  }
}

export function clearMultiTurnCacheForGuild(guildId: string) {
  const prefix = `${guildId}:`;
  for (const k of chatCache.keys()) {
    if (k.startsWith(prefix)) chatCache.delete(k);
  }
}


