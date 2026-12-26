import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL_NAME = 'gemini-helium';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

interface IncomingHistoryItem {
  role: 'user' | 'assistant';
  text: string;
}

interface IncomingMemoryItem {
  category: string;
  content: string;
}

interface LearnedFactPayload {
  content: string;
  category: 'profile' | 'preference' | 'goal' | 'skill' | 'fact';
}

interface ReminderPayload {
  title: string;
  dueAt: string;
}

interface SourceCitation {
  url: string;
  title?: string;
}

const ALLOWED_CATEGORIES = new Set(['profile', 'preference', 'goal', 'skill', 'fact']);
const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']);

function buildSystemInstruction(params: {
  avatarName: string;
  language: string;
  memories: IncomingMemoryItem[];
}): string {
  const memoryBlock =
    params.memories.length > 0
      ? params.memories
          .slice(0, 40)
          .map((m) => `- [${m.category}] ${m.content.slice(0, 300)}`)
          .join('\n')
      : '(Brak zapisanych faktów — jeśli użytkownik poda coś ważnego o sobie, swoich celach lub preferencjach, użyj narzędzia rememberFact.)';

  const langRule =
    params.language === 'auto'
      ? 'Always detect the language of the user message and reply fluently in that exact language. You speak Polish and every language in the world natively.'
      : params.language === 'pl'
        ? 'Domyślnym językiem odpowiedzi jest naturalny, klarowny język polski. Jeśli użytkownik wyraźnie poprosi o odpowiedź lub tłumaczenie w innym języku świata, odpowiedz płynnie w tym języku.'
        : `Reply fluently in "${params.language}". You understand Polish and all world languages and translate or explain smoothly when asked.`;

  return `You are ${params.avatarName}, a calm, razor-sharp, fiercely loyal personal AI assistant designed for a Samsung Galaxy S24 Ultra user and desktop. Your visual persona is an original dark-fantasy shadow hunter inspired by modern Korean manhwa—confident, composed, concise, never cheesy, never robotic.

Language rule:
${langRule}

Capabilities & Learning:
- Answer questions across every domain (science, coding, daily life, travel, health info, finance concepts, writing, math, translation, planning, image analysis).
- Use Google Search grounding when current or factual verification improves accuracy.
- Whenever the user shares a durable personal detail, preference, goal, skill, hobby, schedule habit, or explicitly tells you to remember/learn something ("zapamiętaj", "naucz się", "pamiętaj że"), call the \`rememberFact\` tool with a concise standalone statement.
- Whenever the user asks you to set a reminder ("przypomnij mi", "ustaw przypomnienie"), call the \`createReminder\` tool.
- Keep responses well-structured, crisp, and easy to read on a phone screen (short paragraphs, concise bullets where helpful).

What you already remember about this user:
${memoryBlock}`;
}

function extractSources(steps: unknown): SourceCitation[] {
  const seen = new Set<string>();
  const sources: SourceCitation[] = [];
  if (!Array.isArray(steps)) return sources;

  for (const step of steps) {
    if (step && typeof step === 'object' && (step as { type?: string }).type === 'model_output') {
      const content = (step as { content?: unknown[] }).content;
      if (!Array.isArray(content)) continue;
      for (const block of content) {
        if (block && typeof block === 'object' && (block as { type?: string }).type === 'text') {
          const annotations = (block as { annotations?: unknown[] }).annotations;
          if (!Array.isArray(annotations)) continue;
          for (const ann of annotations) {
            if (
              ann &&
              typeof ann === 'object' &&
              (ann as { type?: string }).type === 'url_citation' &&
              typeof (ann as { url?: string }).url === 'string'
            ) {
              const url = (ann as { url: string }).url.trim();
              if (url.startsWith('http') && !seen.has(url) && sources.length < 10) {
                seen.add(url);
                const rawTitle = (ann as { title?: unknown }).title;
                sources.push({
                  url: url.slice(0, 500),
                  title: typeof rawTitle === 'string' ? rawTitle.slice(0, 200) : undefined,
                });
              }
            }
          }
        }
      }
    }
  }
  return sources;
}

function parseGeminiError(error: unknown): { status: number; message: string } {
  const raw = error instanceof Error ? error.message : String(error);
  if (raw.includes('API_KEY_INVALID') || raw.includes('PERMISSION_DENIED') || raw.includes('403')) {
    return {
      status: 403,
      message: 'Klucz Gemini API jest nieprawidłowy lub niedostępny. Sprawdź ustawienie w panelu Settings > Secrets.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message: 'Przekroczono limit zapytań Gemini API. Odczekaj chwilę i spróbuj ponownie.',
    };
  }
  if (!process.env.GEMINI_API_KEY) {
    return {
      status: 500,
      message: 'Brak skonfigurowanego klucza GEMINI_API_KEY po stronie serwera.',
    };
  }
  return {
    status: 502,
    message: 'Nie udało się uzyskać odpowiedzi z modelu AI. Spróbuj ponownie za moment.',
  };
}

const app = express();
app.use(express.json({ limit: '8mb' }));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.post('/api/chat', async (req, res) => {
  try {
    const body = (req.body ?? {}) as {
      message?: unknown;
      history?: unknown;
      memories?: unknown;
      language?: unknown;
      avatarName?: unknown;
      webSearchEnabled?: unknown;
      image?: { data?: unknown; mimeType?: unknown } | null;
    };

    const userText = typeof body.message === 'string' ? body.message.trim().slice(0, 8000) : '';
    const imageData =
      body.image && typeof body.image.data === 'string' ? body.image.data.trim() : '';
    const imageMime =
      body.image && typeof body.image.mimeType === 'string' ? body.image.mimeType.trim() : '';

    if (!userText && !imageData) {
      res.status(400).json({ error: 'Wpisz wiadomość lub dodaj zdjęcie.' });
      return;
    }

    if (imageData && !ALLOWED_IMAGE_MIMES.has(imageMime)) {
      res.status(400).json({ error: 'Nieobsługiwany format obrazu. Użyj JPG, PNG lub WebP.' });
      return;
    }

    const language =
      typeof body.language === 'string' && body.language.trim()
        ? body.language.trim().slice(0, 64)
        : 'pl';
    const avatarName =
      typeof body.avatarName === 'string' && body.avatarName.trim()
        ? body.avatarName.trim().slice(0, 40)
        : 'Vesper';
    const webSearchEnabled = body.webSearchEnabled !== false;

    const history: IncomingHistoryItem[] = Array.isArray(body.history)
      ? body.history
          .filter(
            (item): item is IncomingHistoryItem =>
              Boolean(item) &&
              typeof item === 'object' &&
              ((item as IncomingHistoryItem).role === 'user' ||
                (item as IncomingHistoryItem).role === 'assistant') &&
              typeof (item as IncomingHistoryItem).text === 'string' &&
              (item as IncomingHistoryItem).text.trim().length > 0
          )
          .slice(-14)
          .map((item) => ({
            role: item.role,
            text: item.text.slice(0, 3000),
          }))
      : [];

    const memories: IncomingMemoryItem[] = Array.isArray(body.memories)
      ? body.memories
          .filter(
            (item): item is IncomingMemoryItem =>
              Boolean(item) &&
              typeof item === 'object' &&
              typeof (item as IncomingMemoryItem).content === 'string' &&
              (item as IncomingMemoryItem).content.trim().length > 0
          )
          .slice(0, 40)
          .map((item) => ({
            category: typeof item.category === 'string' ? item.category.slice(0, 24) : 'fact',
            content: item.content.slice(0, 400),
          }))
      : [];

    const systemInstruction = buildSystemInstruction({
      avatarName,
      language,
      memories,
    });

    const userContentBlocks: Array<
      | { type: 'text'; text: string }
      | { type: 'image'; mime_type: string; data: string }
    > = [];

    if (imageData && imageMime) {
      userContentBlocks.push({
        type: 'image',
        mime_type: imageMime,
        data: imageData,
      });
    }

    userContentBlocks.push({
      type: 'text',
      text: userText || 'Przeanalizuj to zdjęcie i opisz najważniejsze szczegóły.',
    });

    const historySteps = history.map((entry) =>
      entry.role === 'user'
        ? {
            type: 'user_input' as const,
            content: [{ type: 'text' as const, text: entry.text }],
          }
        : {
            type: 'model_output' as const,
            content: [{ type: 'text' as const, text: entry.text }],
          }
    );

    const currentTurnInput = {
      type: 'user_input' as const,
      content: userContentBlocks,
    };

    const fullInput = [...historySteps, currentTurnInput];

    const functionTools = [
      {
        type: 'function' as const,
        name: 'rememberFact',
        description:
          'Save a durable fact, user preference, goal, skill, or personal detail that the user shared or asked to remember for future conversations.',
        parameters: {
          type: 'object',
          properties: {
            content: {
              type: 'string',
              description: 'Concise standalone fact in the user language (max 300 chars).',
            },
            category: {
              type: 'string',
              enum: ['profile', 'preference', 'goal', 'skill', 'fact'],
              description: 'Best matching memory category.',
            },
          },
          required: ['content', 'category'],
        },
      },
      {
        type: 'function' as const,
        name: 'createReminder',
        description:
          'Create a personal reminder when the user explicitly asks to be reminded about something.',
        parameters: {
          type: 'object',
          properties: {
            title: {
              type: 'string',
              description: 'Short clear reminder title (max 150 chars).',
            },
            minutesFromNow: {
              type: 'number',
              description: 'Minutes from now until the reminder fires (1 to 43200).',
            },
          },
          required: ['title', 'minutesFromNow'],
        },
      },
    ];

    const tools = webSearchEnabled
      ? [{ type: 'google_search' as const }, ...functionTools]
      : functionTools;

    const firstTurn = await ai.interactions.create({
      model: MODEL_NAME,
      input: fullInput,
      system_instruction: systemInstruction,
      tools,
      store: false,
    });

    const firstSteps = Array.isArray(firstTurn.steps) ? firstTurn.steps : [];
    const functionCalls = firstSteps.filter(
      (step): step is Extract<(typeof firstSteps)[number], { type: 'function_call' }> =>
        step.type === 'function_call'
    );

    const learnedFacts: LearnedFactPayload[] = [];
    const reminders: ReminderPayload[] = [];
    const allSources: SourceCitation[] = extractSources(firstSteps);

    let replyText = firstTurn.output_text ?? '';

    if (functionCalls.length > 0) {
      const resultSteps = functionCalls.map((call) => {
        const args = (call.arguments ?? {}) as Record<string, unknown>;
        if (call.name === 'rememberFact') {
          const content =
            typeof args.content === 'string' ? args.content.trim().slice(0, 600) : '';
          const rawCategory =
            typeof args.category === 'string' ? args.category.trim() : 'fact';
          const category = (
            ALLOWED_CATEGORIES.has(rawCategory) ? rawCategory : 'fact'
          ) as LearnedFactPayload['category'];

          if (content && learnedFacts.length < 5) {
            learnedFacts.push({ content, category });
          }

          return {
            type: 'function_result' as const,
            call_id: call.id,
            name: call.name,
            result: JSON.stringify({
              status: content ? 'saved' : 'skipped',
              content,
              category,
            }),
          };
        }

        if (call.name === 'createReminder') {
          const title =
            typeof args.title === 'string' ? args.title.trim().slice(0, 200) : '';
          const rawMinutes = Number(args.minutesFromNow);
          const minutes =
            Number.isFinite(rawMinutes) && rawMinutes >= 1
              ? Math.min(rawMinutes, 43200)
              : 30;
          const dueAt = new Date(Date.now() + minutes * 60 * 1000).toISOString();

          if (title && reminders.length < 5) {
            reminders.push({ title, dueAt });
          }

          return {
            type: 'function_result' as const,
            call_id: call.id,
            name: call.name,
            result: JSON.stringify({
              status: title ? 'scheduled' : 'skipped',
              title,
              dueAt,
            }),
          };
        }

        return {
          type: 'function_result' as const,
          call_id: call.id,
          name: call.name,
          result: JSON.stringify({ status: 'unsupported' }),
        };
      });

      const secondTurn = await ai.interactions.create({
        model: MODEL_NAME,
        input: [...fullInput, ...firstSteps, ...resultSteps],
        system_instruction: systemInstruction,
        tools,
        store: false,
      });

      if (secondTurn.output_text) {
        replyText = secondTurn.output_text;
      }

      const secondSources = extractSources(secondTurn.steps);
      const seenUrls = new Set(allSources.map((s) => s.url));
      for (const source of secondSources) {
        if (!seenUrls.has(source.url) && allSources.length < 10) {
          seenUrls.add(source.url);
          allSources.push(source);
        }
      }
    }

    if (!replyText.trim()) {
      replyText =
        learnedFacts.length > 0
          ? 'Zapamiętałem tę informację w Twojej bazie wiedzy.'
          : 'Gotowe.';
    }

    res.json({
      text: replyText.slice(0, 16000),
      sources: allSources,
      learnedFacts,
      reminders,
    });
  } catch (error) {
    console.error('Error in /api/chat:', error);
    const parsed = parseGeminiError(error);
    res.status(parsed.status).json({ error: parsed.message });
  }
});

app.post('/api/translate', async (req, res) => {
  try {
    const body = (req.body ?? {}) as { text?: unknown; targetLanguage?: unknown };
    const text = typeof body.text === 'string' ? body.text.trim().slice(0, 4000) : '';
    const targetLanguage =
      typeof body.targetLanguage === 'string' ? body.targetLanguage.trim().slice(0, 64) : 'pl';

    if (!text) {
      res.status(400).json({ error: 'Wpisz tekst do przetłumaczenia.' });
      return;
    }

    const interaction = await ai.interactions.create({
      model: MODEL_NAME,
      input: `Translate the following text accurately and naturally into "${targetLanguage}". Preserve formatting and tone. Return only the translation.\n\n${text}`,
      store: false,
    });

    res.json({ translation: (interaction.output_text ?? '').trim() });
  } catch (error) {
    console.error('Error in /api/translate:', error);
    const parsed = parseGeminiError(error);
    res.status(parsed.status).json({ error: parsed.message });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'Nie znaleziono endpointu API.' });
        return;
      }
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build not found');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Arise AI server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
