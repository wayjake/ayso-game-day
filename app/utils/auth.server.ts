import bcrypt from "bcryptjs";
import { db, users } from "~/db";
import { createTeam, type NewTeam } from "~/utils/team-create.server";
import { eq } from "drizzle-orm";
import { getSession } from "~/sessions.server";
import { redirect } from "react-router";
import { parseId } from "~/utils/ids";

export async function hashPassword(password: string) {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, hashedPassword: string) {
  return bcrypt.compare(password, hashedPassword);
}

export async function createUser(
  email: string,
  password: string,
  {
    name,
    role = 'coach',
    team,
  }: {
    name?: string;
    role?: 'coach' | 'admin' | 'assistant-coach' | 'parent';
    // Leave it out to create an account with no team (e.g. an invited coach)
    team?: Omit<NewTeam, 'coachId'>;
  } = {}
) {
  const hashedPassword = await hashPassword(password);
  
  const [user] = await db.insert(users).values({
    email,
    password: hashedPassword,
    name,
    role,
    // Legacy copies of the first team's details, from before teams had their own
    teamName: team?.name,
    gameFormat: team?.format,
    region: team?.region ?? undefined,
  }).returning();
  
  if (team && user) await createTeam({ ...team, coachId: user.id });
  
  return user;
}

export async function authenticateUser(email: string, password: string) {
  const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  
  if (!user) {
    return null;
  }
  
  const isValid = await verifyPassword(password, user.password);
  
  if (!isValid) {
    return null;
  }
  
  return user;
}

// Only follow same-site paths after login, never "//evil.com" or full URLs
export function safeRedirect(to: FormDataEntryValue | string | null | undefined, fallback = "/dashboard") {
  if (typeof to !== "string" || !to.startsWith("/") || to.startsWith("//") || to.startsWith("/\\")) {
    return fallback;
  }
  return to;
}

// The signed-in user's id, or null. A session that doesn't hold a UUID (one
// from before ids were UUIDs, under the old cookie name) counts as signed out.
async function sessionUserId(request: Request) {
  const session = await getSession(request.headers.get("Cookie"));
  return parseId(session.get("userId"));
}

export async function requireUserId(request: Request) {
  const userId = await sessionUserId(request);
  
  if (!userId) {
    throw redirect("/user/login");
  }
  
  return userId;
}

type User = typeof users.$inferSelect;

// Overload: when shouldRedirect is true (default), always returns User (throws on null)
export async function getUser(request: Request, shouldRedirect?: true): Promise<User>;
// Overload: when shouldRedirect is false, may return null
export async function getUser(request: Request, shouldRedirect: false): Promise<User | null>;
// Implementation
export async function getUser(request: Request, shouldRedirect = true): Promise<User | null> {
  const userId = await sessionUserId(request);

  if (!userId) {
    if (shouldRedirect) {
      throw redirect("/user/login");
    }
    return null;
  }

  const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);

  if (!user) {
    if (shouldRedirect) {
      throw redirect("/user/login");
    }
    return null;
  }

  return user;
}