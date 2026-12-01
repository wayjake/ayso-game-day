// AI-powered roster data extraction: Claude (through OpenRouter) reads the file

import type { AIExtractionResult, ExtractedPlayer } from './types';
import type { FileCategory } from './validation';
import type { TeamKind } from '~/utils/team-words';

// On an adult team each player signs in with their own email, so the AI also
// reads it, and only when the roster clearly gives it as the player's own.
const ADULT_CONTACT_RULES = `
THIS IS AN ADULT TEAM: the players are adults who use the app themselves.
- Extract each player's own email address and phone number if present.
- Only take an email or phone that belongs to the player. If a column is clearly for a parent, guardian, spouse or emergency contact, leave email and phone out for that player.
- Never guess or invent an email. Leave it out if it's missing or unreadable.
`;

const promptFor = (kind: TeamKind) => `You are a data extraction assistant for a ${kind === 'adult' ? 'adult' : 'youth'} soccer team management app.
Your task is to extract player roster information from the provided content.
${kind === 'adult' ? ADULT_CONTACT_RULES : ''}
EXTRACTION RULES:
1. Extract player names - look for full names (first and last when available)
2. Extract jersey numbers if present (typically 1-99)
3. Extract preferred positions if mentioned (GK, CB, RB, LB, CM, CDM, CAM, RM, LM, ST, CF, LW, RW)
4. Note any additional info like "captain", age, or grade level in the notes field
5. Ignore header rows, totals, column titles, or non-player data
6. Clean up names: proper case (capitalize first letters), remove extra whitespace
7. If a row seems incomplete (name only partially visible), mark confidence as lower (0.5-0.7)
8. For clear, complete entries, use confidence 0.9-1.0

COMMON FORMATS TO RECOGNIZE:
- Spreadsheet screenshots with columns: Name, Number, Position
- Handwritten roster lists
- Team management app exports
- Email lists with player names
- PDF roster documents
- CSV/text files with player data

OUTPUT FORMAT:
Return data using the extract_roster_data tool with an array of player objects.
Each player should have: name (required), jerseyNumber (optional), preferredPositions (optional array), notes (optional), confidence (required, 0-1).`;

const contactProperties = {
  email: { type: 'string', description: "The player's own email address, only if given for the player themselves" },
  phone: { type: 'string', description: "The player's own phone number, only if given for the player themselves" },
};

const toolFor = (kind: TeamKind) =>
  kind === 'adult'
    ? {
        ...extractionTool,
        input_schema: {
          ...extractionTool.input_schema,
          properties: {
            ...extractionTool.input_schema.properties,
            players: {
              ...extractionTool.input_schema.properties.players,
              items: {
                ...extractionTool.input_schema.properties.players.items,
                properties: { ...extractionTool.input_schema.properties.players.items.properties, ...contactProperties },
              },
            },
          },
        },
      }
    : extractionTool;

const extractionTool = {
  name: 'extract_roster_data',
  description: 'Extract roster data from the provided content',
  input_schema: {
    type: 'object' as const,
    properties: {
      players: {
        type: 'array',
        description: 'Array of extracted player data',
        items: {
          type: 'object',
          properties: {
            name: {
              type: 'string',
              description: "Player's full name",
            },
            jerseyNumber: {
              type: 'number',
              description: 'Jersey number (1-99)',
            },
            preferredPositions: {
              type: 'array',
              items: { type: 'string' },
              description: 'Position abbreviations (GK, CB, RB, LB, CM, etc.)',
            },
            notes: {
              type: 'string',
              description: 'Additional extracted info (captain, age, etc.)',
            },
            confidence: {
              type: 'number',
              description: 'Extraction confidence 0-1',
            },
          },
          required: ['name', 'confidence'],
        },
      },
      extractionNotes: {
        type: 'string',
        description: 'Notes about the extraction process, any issues encountered',
      },
    },
    required: ['players'],
  },
};

// The model runs through OpenRouter (OpenAI-compatible API), the same Claude
// model as before. Needs OPENROUTER_API_KEY.
const OPENROUTER_BASE_URL = 'https://openrouter.ai/api/v1';
const MODEL = 'anthropic/claude-sonnet-4.5';

type ContentPart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string } }
  | { type: 'file'; file: { filename: string; file_data: string } };

const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'];

/**
 * Build the user message for the file: text as is, images as a data URL, and
 * PDFs as a file part (OpenRouter reads them; they used to be sent as a PNG).
 */
function buildMessageContent(
  fileContent: string | ArrayBuffer,
  fileCategory: FileCategory,
  mimeType: string
): ContentPart[] {
  if (fileCategory === 'text') {
    return [
      {
        type: 'text',
        text: `Please extract player roster data from this text content:\n\n${fileContent as string}`,
      },
    ];
  }

  const base64Data = Buffer.from(fileContent as ArrayBuffer).toString('base64');
  const ask = {
    type: 'text' as const,
    text: 'Please extract all player roster data from this file. Look for player names, jersey numbers, and positions.',
  };

  if (fileCategory === 'pdf') {
    return [
      { type: 'file', file: { filename: 'roster.pdf', file_data: `data:application/pdf;base64,${base64Data}` } },
      ask,
    ];
  }

  const mediaType = IMAGE_TYPES.includes(mimeType) ? mimeType : 'image/jpeg';
  return [{ type: 'image_url', image_url: { url: `data:${mediaType};base64,${base64Data}` } }, ask];
}

/**
 * Generate unique temporary IDs for extracted players
 */
function generateTempId(): string {
  return `temp_${Date.now()}_${Math.random().toString(36).slice(2, 11)}`;
}

/**
 * Extract roster data from a file with Claude, through OpenRouter
 */
export async function extractRosterData(
  fileContent: string | ArrayBuffer,
  fileCategory: FileCategory,
  mimeType: string,
  kind: TeamKind = 'youth'
): Promise<{ success: true; players: ExtractedPlayer[]; extractionNotes?: string } | { success: false; error: string }> {
  if (!process.env.OPENROUTER_API_KEY) {
    console.error('Roster import: OPENROUTER_API_KEY is not set');
    return { success: false, error: 'Service configuration error. Please contact support.' };
  }

  try {
    const OpenAI = (await import('openai')).default;
    const client = new OpenAI({
      apiKey: process.env.OPENROUTER_API_KEY,
      baseURL: OPENROUTER_BASE_URL,
      defaultHeaders: { 'X-Title': 'BenchTalk' },
    });

    const tool = toolFor(kind);
    const completion = await client.chat.completions.create({
      model: MODEL,
      max_tokens: 4000,
      messages: [
        { role: 'system', content: promptFor(kind) },
        { role: 'user', content: buildMessageContent(fileContent, fileCategory, mimeType) as any },
      ],
      tools: [{ type: 'function', function: { name: tool.name, description: tool.description, parameters: tool.input_schema } }],
      tool_choice: { type: 'function', function: { name: tool.name } },
    });

    // The tool call's arguments are the extracted roster, as JSON
    const call = completion.choices[0]?.message?.tool_calls?.find(
      (c) => c.type === 'function' && c.function.name === tool.name
    );
    let result: AIExtractionResult | null = null;
    try {
      result = call && call.type === 'function' ? (JSON.parse(call.function.arguments) as AIExtractionResult) : null;
    } catch {
      result = null;
    }

    if (!result || !Array.isArray(result.players)) {
      return {
        success: false,
        error: 'AI could not extract roster data from this file. Please try a clearer image or different format.',
      };
    }

    // Youth teams never take contacts from an import (parents are added on
    // their own pages), whatever the model returned
    const playersWithIds: ExtractedPlayer[] = result.players.map(({ email, phone, ...player }) => ({
      ...player,
      ...(kind === 'adult' ? { email: email?.trim() || undefined, phone: phone?.trim() || undefined } : {}),
      tempId: generateTempId(),
    }));

    // Filter out any entries with empty names
    const validPlayers = playersWithIds.filter(
      (p) => p.name && p.name.trim().length > 0
    );

    if (validPlayers.length === 0) {
      return {
        success: false,
        error: 'No player names could be extracted from this file. Please ensure the roster is clearly visible.',
      };
    }

    return {
      success: true,
      players: validPlayers,
      extractionNotes: result.extractionNotes,
    };
  } catch (error) {
    console.error('AI extraction error:', error);

    const status = (error as { status?: number })?.status;
    if (status === 429) {
      return { success: false, error: 'Service temporarily busy. Please try again in a moment.' };
    }
    // 401: bad key; 402: the OpenRouter account is out of credits
    if (status === 401 || status === 402 || status === 403) {
      return { success: false, error: 'Service configuration error. Please contact support.' };
    }

    return {
      success: false,
      error: 'Failed to extract roster data. Please try again or use a different file.',
    };
  }
}
