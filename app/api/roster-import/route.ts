// API route for AI-powered roster import

import { data } from 'react-router';
import type { Route } from './+types/route';
import { getUser } from '~/utils/auth.server';
import { canAccessTeam } from '~/utils/team-access.server';
import { db, teams, players } from '~/db';
import { eq, and } from 'drizzle-orm';
import { validateFile, getFileCategory } from './validation';
import { extractRosterData } from './ai-extractor';
import { matchExtractedToExisting } from './name-matcher';
import type { ExtractResponse, ImportResponse, ImportPlayerData } from './types';
import { parseId } from "~/utils/ids";
import { teamKindOf } from "~/utils/team-words";
import { planImportContacts } from "~/utils/player-contacts";
import { addImportedOwnContact, ownEmailsOnTeam } from "~/utils/player-contacts.server";

export async function action({ request }: Route.ActionArgs) {
  const user = await getUser(request);

  if (!user) {
    return data({ success: false, error: 'Unauthorized' } as ExtractResponse, { status: 401 });
  }

  const formData = await request.formData();
  const _action = formData.get('_action') as string;

  if (_action === 'extract') {
    return handleExtract(formData, user);
  }

  if (_action === 'import') {
    return handleImport(formData, user);
  }

  return data({ success: false, error: 'Invalid action' } as ExtractResponse, { status: 400 });
}

async function handleExtract(
  formData: FormData,
  user: { id: string }
): Promise<ReturnType<typeof data<ExtractResponse>>> {
  const teamId = parseId(formData.get("teamId"));
  const file = formData.get('file') as File | null;

  if (!teamId) {
    return data({ success: false, error: 'Team ID is required' }, { status: 400 });
  }

  if (!file) {
    return data({ success: false, error: 'File is required' }, { status: 400 });
  }

  // Verify team ownership
  const [team] = await db
    .select({ id: teams.id, kind: teams.kind })
    .from(teams)
    .where(and(eq(teams.id, teamId), canAccessTeam(user.id)))
    .limit(1);

  if (!team) {
    return data({ success: false, error: 'Team not found' }, { status: 404 });
  }

  // Validate file
  const validation = validateFile(file);
  if (!validation.valid) {
    return data({ success: false, error: validation.error }, { status: 400 });
  }

  const fileCategory = validation.fileCategory!;

  // Read file content
  let fileContent: string | ArrayBuffer;
  if (fileCategory === 'text') {
    fileContent = await file.text();
  } else {
    fileContent = await file.arrayBuffer();
  }

  // Extract roster data using AI
  const extractionResult = await extractRosterData(fileContent, fileCategory, file.type, teamKindOf(team.kind));

  if (!extractionResult.success) {
    return data({ success: false, error: extractionResult.error }, { status: 400 });
  }

  // Get existing players for matching
  const existingPlayers = await db
    .select({ id: players.id, name: players.name })
    .from(players)
    .where(eq(players.teamId, teamId));

  // Match extracted players to existing roster
  const matchResults = matchExtractedToExisting(
    extractionResult.players,
    existingPlayers
  );

  return data({
    success: true,
    extractedPlayers: extractionResult.players,
    matchResults,
    extractionNotes: extractionResult.extractionNotes,
  });
}

async function handleImport(
  formData: FormData,
  user: { id: string }
): Promise<ReturnType<typeof data<ImportResponse>>> {
  const teamId = parseId(formData.get("teamId"));
  const playersJson = formData.get('players') as string;

  if (!teamId) {
    return data({ success: false, created: 0, updated: 0, skipped: 0, errors: ['Team ID is required'] }, { status: 400 });
  }

  if (!playersJson) {
    return data({ success: false, created: 0, updated: 0, skipped: 0, errors: ['Players data is required'] }, { status: 400 });
  }

  // Verify team ownership
  const [team] = await db
    .select({ id: teams.id, kind: teams.kind })
    .from(teams)
    .where(and(eq(teams.id, teamId), canAccessTeam(user.id)))
    .limit(1);

  if (!team) {
    return data({ success: false, created: 0, updated: 0, skipped: 0, errors: ['Team not found'] }, { status: 404 });
  }

  let importPlayers: ImportPlayerData[];
  try {
    importPlayers = JSON.parse(playersJson);
  } catch {
    return data({ success: false, created: 0, updated: 0, skipped: 0, errors: ['Invalid players data'] }, { status: 400 });
  }

  const results = {
    created: 0,
    updated: 0,
    skipped: 0,
    errors: [] as string[],
    notes: [] as string[],
  };

  // Adult teams: each player's own email becomes their sign-in (self contact).
  // Youth teams ignore any contact sent, as before.
  const adult = teamKindOf(team.kind) === 'adult';
  const plan = adult
    ? planImportContacts(
        importPlayers
          .filter((p) => p.action !== 'skip')
          .map((p) => ({
            key: p.tempId,
            name: p.name.trim(),
            email: p.email,
            phone: p.phone,
            existingPlayerId: p.action === 'update' ? parseId(p.existingPlayerId) : null,
          })),
        await ownEmailsOnTeam(teamId)
      )
    : null;
  if (plan) results.notes.push(...plan.notes);
  const ownContact = (player: ImportPlayerData) => plan?.contacts.get(player.tempId);

  for (const player of importPlayers) {
    try {
      if (player.action === 'skip') {
        results.skipped++;
        continue;
      }

      if (player.action === 'create') {
        const [created] = await db.insert(players).values({
          teamId,
          coachId: user.id,
          name: player.name.trim(),
          preferredPositions: player.preferredPositions?.length
            ? JSON.stringify(player.preferredPositions)
            : null,
          description: player.notes || null,
          jerseyNumber: player.jerseyNumber ?? null,
        }).returning({ id: players.id });
        const contact = ownContact(player);
        if (contact) await addImportedOwnContact(teamId, created.id, player.name.trim(), contact);
        results.created++;
      }

      const existingPlayerId = parseId(player.existingPlayerId);
      if (player.action === 'update' && existingPlayerId) {
        // Build update data - only include fields that were extracted
        const updateData: Record<string, any> = {
          name: player.name.trim(),
        };

        if (player.preferredPositions?.length) {
          updateData.preferredPositions = JSON.stringify(player.preferredPositions);
        }

        if (player.notes) {
          updateData.description = player.notes;
        }

        if (player.jerseyNumber !== undefined) {
          updateData.jerseyNumber = player.jerseyNumber;
        }

        const [updated] = await db
          .update(players)
          .set(updateData)
          .where(
            and(
              eq(players.id, existingPlayerId),
              eq(players.teamId, teamId) // Security: ensure player belongs to team
            )
          )
          .returning({ id: players.id });
        const contact = ownContact(player);
        if (updated && contact) await addImportedOwnContact(teamId, updated.id, player.name.trim(), contact);
        results.updated++;
      }
    } catch (error) {
      console.error(`Failed to process player ${player.name}:`, error);
      results.errors.push(`Failed to process ${player.name}`);
    }
  }

  return data({
    success: results.errors.length === 0,
    ...results,
  });
}
