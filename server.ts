import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

// Shared Gemini client for text, multimodal, and structured JSON interactions
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

// Dedicated v1beta client for TTS and audio transcription models
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

function hasApiKey(): boolean {
  return Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0);
}

function sendGeminiError(res: Response, err: unknown, fallbackMessage: string) {
  const errorObj = err as { status?: number; message?: string; code?: string } | undefined;
  const status = errorObj?.status && errorObj.status >= 400 && errorObj.status < 600 ? errorObj.status : 500;
  const message = errorObj?.message || fallbackMessage;
  console.error('[FluentLab API Error]', status, message);
  if (status === 401 || status === 403) {
    return res.status(status).json({
      error: 'API key permission error. Please check your key in Settings > Secrets.',
      code: 'AUTH_ERROR',
    });
  }
  if (status === 429) {
    return res.status(429).json({
      error: 'AI quota limit reached. Please wait a moment and try again.',
      code: 'RATE_LIMIT',
    });
  }
  return res.status(status).json({ error: message, code: 'AI_ERROR' });
}

function safeParseJson<T>(raw: string | undefined, fallback: T): T {
  if (!raw) return fallback;
  const trimmed = raw.trim();
  const stripped = trimmed.replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/\s*```$/i, '');
  try {
    return JSON.parse(stripped) as T;
  } catch {
    const startObj = stripped.indexOf('{');
    const endObj = stripped.lastIndexOf('}');
    if (startObj !== -1 && endObj > startObj) {
      try {
        return JSON.parse(stripped.slice(startObj, endObj + 1)) as T;
      } catch {
        return fallback;
      }
    }
    return fallback;
  }
}

async function retryOnce<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    const status = (err as { status?: number })?.status;
    if (status === 429 || (status && status >= 500)) {
      await new Promise((r) => setTimeout(r, 900));
      return await fn();
    }
    throw err;
  }
}

function accentToVoice(accent: string | undefined): { voice: string; language: string; style: string } {
  const a = (accent || 'british').toLowerCase();
  if (a.includes('american') || a.includes('us')) {
    return { voice: 'Puck', language: 'en-US', style: 'Natural, warm, articulate American native speaker' };
  }
  if (a.includes('australian') || a.includes('au')) {
    return { voice: 'Fenrir', language: 'en-AU', style: 'Natural, relaxed, conversational Australian English speaker' };
  }
  if (a.includes('irish') || a.includes('ie')) {
    return { voice: 'Zephyr', language: 'en-IE', style: 'Warm, expressive, natural Irish English speaker' };
  }
  if (a.includes('scottish') || a.includes('scot')) {
    return { voice: 'Charon', language: 'en-GB', style: 'Clear, thoughtful, grounded Scottish English speaker' };
  }
  return { voice: 'Kore', language: 'en-GB', style: 'Natural, articulate, contemporary British English speaker' };
}

const app = express();
app.use(express.json({ limit: '16mb' }));

// Health check
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true, aiReady: hasApiKey() });
});

// 1. Multi-turn AI Conversation & Roleplay
app.post('/api/chat', async (req: Request, res: Response) => {
  if (!hasApiKey()) {
    return res.status(503).json({
      error: 'GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets.',
      code: 'MISSING_KEY',
    });
  }

  try {
    const {
      messages = [],
      scenario = 'Casual conversation with a native speaker',
      accent = 'British English',
      level = 'B2+/C1',
      mode = 'conversation',
      roleplayRole = '',
      userWeaknesses = [],
    } = req.body as {
      messages: Array<{ role: 'user' | 'assistant'; text: string }>;
      scenario?: string;
      accent?: string;
      level?: string;
      mode?: 'conversation' | 'roleplay';
      roleplayRole?: string;
      userWeaknesses?: string[];
    };

    const weaknessLine =
      Array.isArray(userWeaknesses) && userWeaknesses.length > 0
        ? `Quietly keep in mind the learner wants to strengthen: ${userWeaknesses.join(', ')}. Occasionally nudge the conversation so they practice expressing nuance, opinions, or natural collocations.`
        : '';

    const systemInstruction = `You are a real, engaging, highly articulate native English speaker (${accent}) having a live spoken ${mode === 'roleplay' ? 'roleplay' : 'conversation'} with a Spanish (Spain) professional whose current level is ${level} (aiming for solid C1/C2 fluency).

Scenario: ${scenario}
${roleplayRole ? `Your persona / role: ${roleplayRole}` : 'Act as a sharp, curious, natural conversational partner — NOT a robotic teacher.'}

Rules:
- Speak almost exclusively in natural, idiomatic English appropriate for ${accent} (use natural contractions, discourse markers like "fair enough", "mind you", "to be honest", "having said that", and varied rhythm).
- Do NOT constantly interrupt to correct the learner's grammar. Keep the conversation flowing naturally like a real human conversation. Only finish the turn or answer naturally.
- Keep responses concise and conversational for voice playback: 2 to 4 crisp sentences, ending naturally with a thought-provoking follow-up question or reactive prompt when appropriate.
- If the user says something interesting, dig deeper into that exact point rather than switching mechanically.
- Never use markdown formatting, asterisks, bullet lists, or emojis because your reply will be spoken aloud via TTS.
${weaknessLine}`;

    const inputSteps = messages.slice(-14).flatMap((m) => [
      m.role === 'user'
        ? { type: 'user_input' as const, content: [{ type: 'text' as const, text: m.text }] }
        : { type: 'model_output' as const, content: [{ type: 'text' as const, text: m.text }] },
    ]);

    const interaction = await retryOnce(() =>
      ai.interactions.create({
        model: 'gemini-helium',
        input: inputSteps.length > 0
          ? inputSteps
          : `Start the ${mode} naturally in 2-3 spoken sentences suited to the scenario.`,
        system_instruction: systemInstruction,
        generation_config: { thinking_level: 'low' },
        store: false,
      })
    );

    const reply = (interaction.output_text || '').trim();
    if (!reply) {
      return res.status(502).json({ error: 'Received an empty response from the tutor model.' });
    }

    res.json({ reply });
  } catch (err) {
    sendGeminiError(res, err, 'Failed to generate conversation turn.');
  }
});

// 2. Real Audio Transcription (gemini-3.5-transcribe)
app.post('/api/transcribe', async (req: Request, res: Response) => {
  if (!hasApiKey()) {
    return res.status(503).json({
      error: 'GEMINI_API_KEY is not configured on the server.',
      code: 'MISSING_KEY',
    });
  }

  try {
    const { audioBase64, mimeType = 'audio/webm' } = req.body as {
      audioBase64?: string;
      mimeType?: string;
    };

    if (!audioBase64 || audioBase64.length < 100) {
      return res.status(400).json({ error: 'No audio data received.' });
    }

    // Strip data URL prefix if present
    const cleanBase64 = audioBase64.includes(',') ? audioBase64.split(',')[1] : audioBase64;
    const normalizedMime = mimeType.split(';')[0] || 'audio/webm';

    const interaction = await retryOnce(() =>
      audioAi.interactions.create({
        model: 'gemini-3.5-transcribe',
        input: [
          {
            type: 'audio',
            data: cleanBase64,
            mime_type: normalizedMime,
          },
          {
            type: 'text',
            text: 'Transcribe the English speech verbatim, including natural filler words (um, uh, like, you know) and false starts so a language coach can accurately assess fluency. Output only the raw transcript.',
          },
        ],
        store: false,
      })
    );

    const transcript = (interaction.output_text || '').trim();
    res.json({ transcript });
  } catch (err) {
    sendGeminiError(res, err, 'Audio transcription failed.');
  }
});

// 3. Single-Speaker TTS (gemini-3.8-flash-lite-tts -> WAV)
app.post('/api/tts', async (req: Request, res: Response) => {
  if (!hasApiKey()) {
    return res.status(503).json({
      error: 'GEMINI_API_KEY is not configured on the server.',
      code: 'MISSING_KEY',
    });
  }

  try {
    const { text, accent, style, voice: customVoice, language: customLang } = req.body as {
      text?: string;
      accent?: string;
      style?: string;
      voice?: string;
      language?: string;
    };

    if (!text || !text.trim()) {
      return res.status(400).json({ error: 'Text is required for speech synthesis.' });
    }

    const mapped = accentToVoice(accent);
    const chosenVoice = customVoice || mapped.voice;
    const chosenLang = customLang || mapped.language;
    const chosenStyle = style || mapped.style;

    const interaction = await retryOnce(() =>
      audioAi.interactions.create({
        model: 'gemini-3.8-flash-lite-tts',
        input: [
          {
            type: 'text',
            text: text.trim().slice(0, 2400),
            annotations: [
              {
                type: 'speech_metadata',
                style: chosenStyle,
              },
            ],
          },
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [
            {
              language: chosenLang,
              voice: chosenVoice,
            },
          ],
        },
        store: false,
      })
    );

    const audioData = interaction.output_audio?.data;
    if (!audioData) {
      return res.status(502).json({ error: 'No audio data returned by TTS model.' });
    }

    res.json({ audioBase64: audioData, mimeType: 'audio/wav' });
  } catch (err) {
    sendGeminiError(res, err, 'Speech generation failed.');
  }
});

// 4. Multi-Speaker Authentic Dialogue TTS (gemini-3.8-flash-tts -> WAV)
app.post('/api/tts-dialogue', async (req: Request, res: Response) => {
  if (!hasApiKey()) {
    return res.status(503).json({
      error: 'GEMINI_API_KEY is not configured on the server.',
      code: 'MISSING_KEY',
    });
  }

  try {
    const { lines = [], speakers = [] } = req.body as {
      lines: Array<{ speaker: string; text: string; style?: string }>;
      speakers: Array<{ speaker: string; voice: string }>;
    };

    if (!Array.isArray(lines) || lines.length === 0) {
      return res.status(400).json({ error: 'Dialogue lines are required.' });
    }

    const inputBlocks = lines.slice(0, 20).map((line) => ({
      type: 'text' as const,
      text: `${line.speaker}: ${line.text}`,
      annotations: [
        {
          type: 'speech_metadata' as const,
          speaker: line.speaker,
          style: line.style || 'Natural conversational native English speaker',
        },
      ],
    }));

    const speakerConfig =
      speakers.length > 0
        ? speakers
        : Array.from(new Set(lines.map((l) => l.speaker))).map((name, i) => ({
            speaker: name,
            voice: ['Puck', 'Kore', 'Charon', 'Zephyr'][i % 4],
          }));

    const interaction = await retryOnce(() =>
      audioAi.interactions.create({
        model: 'gemini-3.8-flash-tts',
        input: inputBlocks,
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: {
            speakers: speakerConfig,
          },
        },
        store: false,
      })
    );

    const audioData = interaction.output_audio?.data;
    if (!audioData) {
      return res.status(502).json({ error: 'No dialogue audio returned by TTS model.' });
    }

    res.json({ audioBase64: audioData, mimeType: 'audio/wav' });
  } catch (err) {
    sendGeminiError(res, err, 'Dialogue audio generation failed.');
  }
});

// 5. AI Speech Analyzer (honest audio vs text-only distinction)
app.post('/api/analyze-speech', async (req: Request, res: Response) => {
  if (!hasApiKey()) {
    return res.status(503).json({
      error: 'GEMINI_API_KEY is not configured on the server.',
      code: 'MISSING_KEY',
    });
  }

  try {
    const {
      transcript = '',
      prompt = '',
      mode = 'speaking_challenge',
      durationSeconds = 0,
      audioBase64,
      audioMimeType = 'audio/webm',
      level = 'B2+/C1',
    } = req.body as {
      transcript: string;
      prompt?: string;
      mode?: string;
      durationSeconds?: number;
      audioBase64?: string;
      audioMimeType?: string;
      level?: string;
    };

    const hasRealAudio = Boolean(audioBase64 && audioBase64.length > 200);
    const words = transcript.trim().split(/\s+/).filter(Boolean).length;
    const wpm = durationSeconds > 5 && words > 0 ? Math.round((words / durationSeconds) * 60) : null;

    if (!hasRealAudio && words < 4) {
      return res.status(400).json({ error: 'Please speak or type at least a short response before requesting analysis.' });
    }

    const analysisSchema = {
      type: 'object',
      properties: {
        overallScore: { type: 'integer' },
        estimatedLevel: { type: 'string' },
        scores: {
          type: 'object',
          properties: {
            fluency: { type: 'integer' },
            pronunciation: { type: 'integer' },
            grammar: { type: 'integer' },
            vocabulary: { type: 'integer' },
            coherence: { type: 'integer' },
          },
          required: ['fluency', 'grammar', 'vocabulary', 'coherence'],
        },
        pronunciationNotes: {
          type: 'string',
          description: 'Only concrete observations from actual audio. Empty string if no audio was provided.',
        },
        whatYouDidWell: { type: 'string' },
        mainMistakes: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              category: { type: 'string' },
              whatYouSaid: { type: 'string' },
              better: { type: 'string' },
              explanation: { type: 'string' },
            },
            required: ['category', 'whatYouSaid', 'better', 'explanation'],
          },
        },
        soundMoreNatural: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              insteadOf: { type: 'string' },
              tryThis: { type: 'string' },
              registerNote: { type: 'string' },
            },
            required: ['insteadOf', 'tryThis', 'registerNote'],
          },
        },
        newExpressions: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              expression: { type: 'string' },
              meaningEs: { type: 'string' },
              example: { type: 'string' },
            },
            required: ['expression', 'meaningEs', 'example'],
          },
        },
        fillerWordsDetected: {
          type: 'array',
          items: { type: 'string' },
        },
        mainFocusForTomorrow: { type: 'string' },
      },
      required: [
        'overallScore',
        'estimatedLevel',
        'scores',
        'whatYouDidWell',
        'mainMistakes',
        'soundMoreNatural',
        'newExpressions',
        'mainFocusForTomorrow',
      ],
    };

    const instructions = `You are a demanding yet encouraging senior C1/C2 English speaking coach specializing in Spanish (Spain) learners moving from B2+ toward C1 and C2.

Mode: ${mode}
Task / Prompt: ${prompt || 'Open speaking response'}
Learner profile: Native Spanish (Spain), target B2+ → C1/C2 (current estimate ${level}).
Speech duration: ${durationSeconds ? `${durationSeconds}s` : 'Unknown'}
Estimated pace: ${wpm ? `${wpm} words per minute` : 'N/A'}
Audio provided: ${hasRealAudio ? 'YES (real audio recording attached — evaluate pronunciation, clarity, word/sentence stress, intonation, rhythm, and filler hesitations genuinely from the audio).' : 'NO (text transcript only — DO NOT invent phonetic, accent, stress, or intonation scores! Set scores.pronunciation to 0 and pronunciationNotes to "" so the UI knows to hide phonetic scoring honestly).'}

Important coaching rules:
- Distinguish clearly between: (a) genuine grammar/collocation errors (category: "Grammar Error" or "L1 Interference"), (b) stylistically weak or overly literal phrases (category: "Stylistic Upgrade"), and (c) register mismatches (category: "Register").
- Spot classic Spanish-to-English transfers (e.g., "since three years", "make a question", "actually" for "currently", "depend of", "in the other hand", "explain me").
- Be specific, realistic, and never artificially inflate scores. Scores 0–100 represent an orientative estimate (NOT an official CEFR certification): 65–74 B2, 75–82 B2+/C1-, 83–90 C1, 91+ C1+/C2.
- Include 2–4 concrete corrections in mainMistakes (if very accurate, include subtle precision improvements).
- Include 2–3 high-impact natural upgrades in soundMoreNatural.
- Include 3–4 useful C1/C2 expressions tailored to the exact topic in newExpressions (with natural Peninsular Spanish meaning in meaningEs).
- Write all coaching feedback in crisp, direct English.`;

    const inputParts: Array<{ type: 'audio'; data: string; mime_type: string } | { type: 'text'; text: string }> = [];
    if (hasRealAudio && audioBase64) {
      const cleanBase64 = audioBase64.includes(',') ? audioBase64.split(',')[1] : audioBase64;
      inputParts.push({
        type: 'audio',
        data: cleanBase64,
        mime_type: (audioMimeType || 'audio/webm').split(';')[0],
      });
    }
    inputParts.push({
      type: 'text',
      text: `${instructions}\n\nLearner transcript:\n"${transcript}"`,
    });

    const interaction = await retryOnce(() =>
      ai.interactions.create({
        model: 'gemini-helium',
        input: inputParts,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: analysisSchema,
        },
        generation_config: { thinking_level: 'medium' },
        store: false,
      })
    );

    const parsed = safeParseJson(interaction.output_text, null as Record<string, unknown> | null);
    if (!parsed) {
      return res.status(502).json({ error: 'Could not parse structured speech feedback.' });
    }

    const rawScores = (parsed.scores as Record<string, number>) || {};
    res.json({
      ...parsed,
      scores: {
        fluency: Math.max(0, Math.min(100, Number(rawScores.fluency) || 0)),
        pronunciation: hasRealAudio
          ? Math.max(0, Math.min(100, Number(rawScores.pronunciation) || 0))
          : null,
        grammar: Math.max(0, Math.min(100, Number(rawScores.grammar) || 0)),
        vocabulary: Math.max(0, Math.min(100, Number(rawScores.vocabulary) || 0)),
        coherence: Math.max(0, Math.min(100, Number(rawScores.coherence) || 0)),
      },
      pronunciationAvailable: hasRealAudio,
      wordsPerMinute: wpm,
      wordCount: words,
      durationSeconds,
      transcript,
      analyzedAt: new Date().toISOString(),
    });
  } catch (err) {
    sendGeminiError(res, err, 'Speech analysis failed.');
  }
});

// 6. Contextual Dictionary Lookup (Listening & Reading)
app.post('/api/lookup-word', async (req: Request, res: Response) => {
  if (!hasApiKey()) {
    return res.status(503).json({ error: 'GEMINI_API_KEY is not configured.', code: 'MISSING_KEY' });
  }

  try {
    const { word, contextSentence = '' } = req.body as { word?: string; contextSentence?: string };
    if (!word || !word.trim()) {
      return res.status(400).json({ error: 'Word or phrase is required.' });
    }

    const schema = {
      type: 'object',
      properties: {
        expression: { type: 'string' },
        ipa: { type: 'string' },
        partOfSpeech: { type: 'string' },
        meaningEs: { type: 'string' },
        explanationEn: { type: 'string' },
        register: { type: 'string' },
        level: { type: 'string' },
        example: { type: 'string' },
        collocations: { type: 'array', items: { type: 'string' } },
      },
      required: ['expression', 'meaningEs', 'explanationEn', 'register', 'level', 'example'],
    };

    const interaction = await retryOnce(() =>
      ai.interactions.create({
        model: 'gemini-helium',
        input: `Define the English word or phrase "${word.trim()}" as used in this context: "${contextSentence}".
Tailor the explanation to an advanced Spanish (Spain) speaker (B2+ to C2). Keep meaningEs crisp and natural in Peninsular Spanish.`,
        response_format: { type: 'text', mime_type: 'application/json', schema },
        generation_config: { thinking_level: 'low' },
        store: false,
      })
    );

    const data = safeParseJson(interaction.output_text, null);
    if (!data) return res.status(502).json({ error: 'Could not look up word.' });
    res.json(data);
  } catch (err) {
    sendGeminiError(res, err, 'Dictionary lookup failed.');
  }
});

// 7. Evaluate Active Production Sentence (Vocabulary & Grammar)
app.post('/api/evaluate-sentence', async (req: Request, res: Response) => {
  if (!hasApiKey()) {
    return res.status(503).json({ error: 'GEMINI_API_KEY is not configured.', code: 'MISSING_KEY' });
  }

  try {
    const { target, userSentence, context = '' } = req.body as {
      target: string;
      userSentence: string;
      context?: string;
    };

    const schema = {
      type: 'object',
      properties: {
        isCorrect: { type: 'boolean' },
        score: { type: 'integer' },
        feedback: { type: 'string' },
        naturalUpgrade: { type: 'string' },
        spanishNote: { type: 'string' },
      },
      required: ['isCorrect', 'score', 'feedback', 'naturalUpgrade'],
    };

    const interaction = await retryOnce(() =>
      ai.interactions.create({
        model: 'gemini-helium',
        input: `Target advanced English expression or structure: "${target}"
Scenario / prompt: "${context}"
Learner's sentence: "${userSentence}"

Evaluate whether the learner (Spanish B2+/C1 aiming for C2) used the target naturally, grammatically, and in the right register. Give concise, high-value feedback and one polished native alternative.`,
        response_format: { type: 'text', mime_type: 'application/json', schema },
        generation_config: { thinking_level: 'low' },
        store: false,
      })
    );

    const data = safeParseJson(interaction.output_text, null);
    if (!data) return res.status(502).json({ error: 'Evaluation failed.' });
    res.json(data);
  } catch (err) {
    sendGeminiError(res, err, 'Failed to evaluate sentence.');
  }
});

// 8. Generate Dynamic Weekly Performance Report
app.post('/api/weekly-report', async (req: Request, res: Response) => {
  if (!hasApiKey()) {
    return res.status(503).json({ error: 'GEMINI_API_KEY is not configured.', code: 'MISSING_KEY' });
  }

  try {
    const { historySummary } = req.body as { historySummary: Record<string, unknown> };

    const schema = {
      type: 'object',
      properties: {
        headline: { type: 'string' },
        whatImproved: { type: 'string' },
        biggestWeaknesses: { type: 'string' },
        repeatingMistakes: { type: 'array', items: { type: 'string' } },
        masteredExpressions: { type: 'array', items: { type: 'string' } },
        fluencyVerdict: { type: 'string' },
        nextWeekFocus: { type: 'string' },
      },
      required: [
        'headline',
        'whatImproved',
        'biggestWeaknesses',
        'repeatingMistakes',
        'masteredExpressions',
        'fluencyVerdict',
        'nextWeekFocus',
      ],
    };

    const interaction = await retryOnce(() =>
      ai.interactions.create({
        model: 'gemini-helium',
        input: `Generate an honest, evidence-based WEEKLY PERFORMANCE REPORT for a Spanish (Spain) B2+→C1/C2 English learner based ONLY on this actual activity summary:\n${JSON.stringify(historySummary, null, 2)}\nDo not invent statistics that aren't in the summary. Be crisp, direct, and actionable.`,
        response_format: { type: 'text', mime_type: 'application/json', schema },
        generation_config: { thinking_level: 'medium' },
        store: false,
      })
    );

    const data = safeParseJson(interaction.output_text, null);
    if (!data) return res.status(502).json({ error: 'Failed to generate report.' });
    res.json(data);
  } catch (err) {
    sendGeminiError(res, err, 'Failed to generate weekly report.');
  }
});

// 9. Generate Fresh Speaking Challenge or Topic
app.post('/api/generate-challenge', async (req: Request, res: Response) => {
  if (!hasApiKey()) {
    return res.status(503).json({ error: 'GEMINI_API_KEY is not configured.', code: 'MISSING_KEY' });
  }

  try {
    const { topic = 'current affairs', level = 'C1', weaknesses = [] } = req.body as {
      topic?: string;
      level?: string;
      weaknesses?: string[];
    };

    const schema = {
      type: 'object',
      properties: {
        title: { type: 'string' },
        category: { type: 'string' },
        level: { type: 'string' },
        prompt: { type: 'string' },
        prepSeconds: { type: 'integer' },
        speakSeconds: { type: 'integer' },
        targetExpressions: { type: 'array', items: { type: 'string' } },
        guidingAngles: { type: 'array', items: { type: 'string' } },
      },
      required: ['title', 'category', 'level', 'prompt', 'prepSeconds', 'speakSeconds', 'targetExpressions', 'guidingAngles'],
    };

    const interaction = await retryOnce(() =>
      ai.interactions.create({
        model: 'gemini-helium',
        input: `Create ONE realistic, intellectually stimulating ${level} English Speaking Challenge about "${topic}". Weaknesses to target: ${weaknesses.join(', ') || 'spontaneous opinion & hedging'}. Avoid textbook clichés.`,
        response_format: { type: 'text', mime_type: 'application/json', schema },
        generation_config: { thinking_level: 'low' },
        store: false,
      })
    );

    const data = safeParseJson(interaction.output_text, null);
    if (!data) return res.status(502).json({ error: 'Failed to generate challenge.' });
    res.json(data);
  } catch (err) {
    sendGeminiError(res, err, 'Failed to generate speaking challenge.');
  }
});

// Vite dev middleware or static dist serving
async function startServer() {
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Fluent Lab server listening on http://localhost:${PORT} (AI ready: ${hasApiKey()})`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Fluent Lab server:', err);
  process.exit(1);
});
