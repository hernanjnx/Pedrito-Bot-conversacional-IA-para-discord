# 🤖 Pedrito – Bot de voz con IA para Discord

_Asistente, amigo o roleplayer conversacional para canales de Discord._

## Índice rápido

1. [Introducción](#introducción)
2. [Características principales](#características-principales)
3. [Configuración inicial](#configuración-inicial)
4. [Variables de entorno (.env)](#variables-de-entorno-env)
5. [Próximos cambios](#próximos-cambios)

---

## Introducción

Pedrito es un bot de voz para Discord que combina reconocimiento de voz, modelos de lenguaje y síntesis de audio para conversar de manera natural en tu canal. Su arquitectura mezcla varios servicios cloud y librerías open-source:

- **Groq + Whisper Large V3 Turbo**: transcribe audio de los usuarios con latencia muy baja.
- **Discord Bot API (`discord.js` + `@discordjs/voice`)**: maneja eventos, conecta a canales de voz y administra slash commands.
- **Gemini (Google AI)**: genera respuestas contextuales en español, adaptadas a cada persona configurada.
- **Azure Speech TTS**: sintetiza la respuesta en voz, con streaming Ogg Opus y fallback WAV.

### ¿Cómo fluye una interacción típica?

1. El bot escucha a través del gateway de Discord (captura en PCM 48 kHz).
2. Normaliza y filtra el audio (ignora clips muy cortos o ruido con RMS bajo).
3. Envía el segmento a Groq/Whisper para obtener texto.
4. Aplica filtros (wake words, fuzzing, comandos de voz) y decide si responde.
5. Construye el prompt con la **persona activa** + memoria resumida y llama a Gemini.
6. Formatea la respuesta según los límites de verbosidad y pasa el texto a Azure TTS.
7. Emite la respuesta en el mismo canal de voz, manteniendo el turno.

> **PD:** El bot arranca con la persona "Pedrito" como perfil por defecto, pero cada servidor puede crear y activar sus propias configuraciones.

---

## Características principales

### Slash commands (por servidor)

| Comando | Descripción breve |
|---------|-------------------|
| `/connect` / `/leave` | Conecta o desconecta al canal de voz actual. |
| `/persona get edit;create;use;save;list` | Administra la personalidad activa, incluyendo verbosidad (`low`/`mid`/`high`), apodos y privacidad. |
| `/memory get;clear` | Inspecciona o limpia el resumen de memoria conversacional. |
| `/voice guide;get;set` | Muestra y ajusta la voz de Azure (idioma, estilo, rate). |
| `/ignore add;remove;list` | Gestiona usuarios ignorados para STT. |

### Wake words y detección difusa

- Usa el **nombre** y los **apodos** de la persona activa como wake words.
- Permite coincidencias aproximadas (fuzzy matching) para tolerar errores de pronunciación.
- Puede exigir wake word siempre (`REQUIRE_WAKE_WORD=true`) o sólo tras autospeak para follow-ups.

### Comandos de voz

- **Muteo**: "cállate", "callate un rato", "silencio", "shh" → pausa las respuestas un tiempo configurable.
- **Unmute**: "habla", "sigue", "continúa", "ya puedes hablar" → reanuda las respuestas.

### Voz y audio

- Filtra clips muy cortos o con energía insuficiente antes de llamar a Whisper.
- Aplica verificación de usuarios ignorados para evitar ruido o spam.
- Capacidar de cambiar la voz a través de comandos en discord.

### Personalidades y memoria

- Crea, guarda y reutiliza personas por servidor, incluyendo verbosidad predefinida.
- Soporta perfiles privados: sólo el creador puede ver los detalles completos.
- Persiste memoria resumida por servidor para mantener contexto entre turnos.
- Puede cambiar su **nickname** en cada guild según la persona activa.
- Capacidad para buscar información en internet a través de google.


### Autospeak

- El bot lanza respuestas espontáneas cada cierto intervalo y abre una ventana de respuesta sin wake-up word.
- Se escoge aleatoriamente un numero dentro de una ventana de tiempo, por ejemplo, si la ventana es de 10 - 15 minutos, el bot podría hablar automáticamente tras 12 minutos, y posteriormente 14, etc.
- Configurable por el usuario, se puede desactivar o bien configurar las ventanas de tiempo.

---

## Configuración inicial

> **Requisito previo:** Node.js 18+ y Yarn/NPM. Instala dependencias con `npm install`.

### 1. Tokens y credenciales necesarias


| Servicio | Token / clave | Dónde obtenerla | Notas |
|----------|---------------|-----------------|-------|
| Discord | `DISCORD_BOT_TOKEN` | [Portal de Desarrolladores](https://discord.com/developers/applications) | Activa intents de **Guilds** y **Voice States**. |
| Azure Speech | `AZURE_TTS_KEY`, `AZURE_TTS_REGION` | [Portal de Azure](https://portal.azure.com/#home) | Crea un recurso **Speech**. |
| Groq | `GROQ_API_KEY` | [Console Groq](https://console.groq.com/keys) | Habilita modelo `whisper-large-v3-turbo`. |
| Google AI | `GOOGLE_API_KEY` | [Google AI Studio](https://aistudio.google.com/app/api-keys) | Acceso a Gemini 2.5 Flash (o modelo equivalente). |

> 👀 Ojito con tus tokens en `.env`

### 2. Pasos básicos

1. Clona este repositorio y renombra `.env.example` a `.env` con tus claves.
2. Ejecuta `npm install` para descargar dependencias.
3. Compila con `npm run build` y luego inicia con `npm start`.
4. Invita el bot a tu servidor con el scope `bot` y permisos de **Conectar**, **Hablar**, **Enviar mensajes**.
5. Corre `/connect` en el canal de voz deseado y saluda a pedrito!

### 3. Demos 🎬  

- **1: Memoria**  
[![Video Title](https://img.youtube.com/vi/RgEZhsG_bpQ/0.jpg)](https://www.youtube.com/watch?v=RgEZhsG_bpQ)
- **2: Get persona / edit**  
[![Video Title](https://img.youtube.com/vi/F1PigW0ISxA/0.jpg)](https://www.youtube.com/watch?v=F1PigW0ISxA)
---

## Variables de entorno (.env)

La siguiente tabla resume las variables más relevantes. Los valores por defecto son orientativos; ajusta según tu caso. Si necesitas afinar parámetros poco comunes, revisa la sección [Comandos avanzados](#comandos-avanzados) (plegada por defecto).

| Variable | Valor por defecto | Descripción |
|----------|------------------|-------------|
| `DISCORD_BOT_TOKEN` | _(sin default)_ | Token del bot para autenticarse contra la API de Discord. |
| `GROQ_API_KEY` | _(sin default)_ | Key usado por Whisper (Groq). |
| `GOOGLE_API_KEY` | _(sin default)_ | Key para Gemini. |
| `AZURE_TTS_KEY` | _(sin default)_ | Key del recurso Azure Speech. |
| `AZURE_TTS_REGION` | `eastus` | Región del recurso Speech (debe coincidir con tu key). |
| `AZURE_TTS_ENDPOINT` | `https://eastus.api.cognitive.microsoft.com/` | URL completa del endpoint; si se omite se infiere desde la región. |
| `AZURE_TTS_VOICE` | `es-ES-Tristan:DragonHDLatestNeural` | Voz usada por defecto en respuestas habladas. |
| `AZURE_TTS_LANGUAGE` | `es-MX` | Locale base para la voz elegida. |
| `REQUIRE_WAKE_WORD` | `true` | Si está en `true`, siempre exige wake word (nombre/apodo) para responder. |
| `WAKE_WORDS` | `pedrito (nombre default del bot)`  | Wake words globales separadas por coma. |
| `AUTOSPEAK_ENABLED` | `true` | Permite que el bot hable automáticamente cada cierto intervalo. |
| `AUTOSPEAK_MIN_S` | `600` | Mínimo de segundos entre mensajes automáticos. Mínimo 10 minutos de espera por default |
| `AUTOSPEAK_MAX_S` | `900` | Máximo de segundos entre mensajes automáticos. Máximo 15 minutos de espera por default.|
| `AUTOSPEAK_FOLLOWUP_S` | `10` | Ventana (en segundos) para responder sin wake word tras un autospeak. |

### Consejos de ajuste

- **Wake word:** Se aconseja dejar `REQUIRE_WAKE_WORD` en default, de lo contrario responderá a cada vez que alguien hable. 
- **AutoSpeak:** Desactiva `AUTOSPEAK_ENABLED` si no te interesa que el bot intente introducirse en las conversaciones por si solo.

### Otras variables

<!-- markdownlint-disable MD033 -->
<details>
<summary>Variables avanzadas (haz clic para desplegar)</summary>

### Gemini

| Variable | Ejemplo | Uso |
|----------|---------|-----|
| `GEMINI_API_KEY_2` | `AIza...` | Segunda API key como respaldo: el bot cambia automáticamente si la principal queda sin cuota. |
| `GEMINI_MODEL` | `gemini-2.5-flash` | Define el modelo usado por defecto para respuestas.|
| `USE_MULTI_TURN` | `true` | Activa el flujo multi-turn con memoria extendida para diálogos largos. Pon `false` si quieres respuestas aisladas. |
| `MAX_MEMORY_TOKENS` | `2048` | Límite aproximado de tokens en la memoria comprimida. |

### Azure TTS

| Variable | Ejemplo | Uso |
|----------|---------|-----|
| `AZURE_TTS_STYLE` | _(vacío)_ | Estilo prosódico (por ejemplo `chat`, `cheerful`). Déjalo vacío para default. |
| `AZURE_TTS_STYLEDEGREE` | `1.1` | Intensidad del estilo; valores mayores aumentan dramatismo. |
| `AZURE_TTS_RATE` | `+10%` | Velocidad de habla. Usa negativos para respuestas más pausadas. |

### Voz y wake words

| Variable | Ejemplo | Uso |
|----------|---------|-----|
| `WAKE_FUZZY` | `true` | Habilita coincidencias difusas (Levenshtein) para tolerar errores. |
| `WAKE_MAX_EDITS` | `12` | Sensibilidad del fuzzy matching; números altos permiten diferencias mayores. |

### Audio

| Variable | Ejemplo | Uso |
|----------|---------|-----|
| `AUDIO_MIN_RMS` | `750` | Umbral mínimo de energía para considerar el audio como válido. |
| `NOISE_PEAK_RMS_RATIO` | `28` | Filtro contra ruidos impulsivos (relación peak/RMS). |
| `MIN_CHARS` | `12` | Número mínimo de caracteres transcritos para responder (salvo wake word). |
| `MIN_WORDS` | `3` | Número mínimo de palabras transcritas para responder (salvo wake word). |
| `MUTE_DEFAULT_SECONDS` | `120` | Duración del muteo activado por comandos de voz. |

> **AUDIO_MIN_RMS** : Disminuyelo si sientes que el bot no alcanza a reconocer los micrófonos, aumentalo si se activa demasiado facil. 
</details>
<!-- markdownlint-enable MD033 -->

---

## Próximos cambios (maybe)

- Facilitar despliegue con Docker.
- Integración de servicios gratuitos de TTS.
- Despliegue en servidores cloud serverless.
- Capacidad de reproducir música con comandos de voz.
