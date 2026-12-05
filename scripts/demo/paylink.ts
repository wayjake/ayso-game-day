// Prints the pay link of Zoe Rivera's family from the seeded demo.
// Run: npx tsx scripts/demo/paylink.ts
import "./guard";
import { payPath } from "../../app/utils/billing.server";
import { db, ledgerInvoices, players } from "../../app/db";
import { eq } from "drizzle-orm";
const [mia] = await db.select().from(players).where(eq(players.name, "Zoe Rivera"));
const inv = await db.select().from(ledgerInvoices);
const fam = inv.find((i) => i.familyKey.includes(mia.id))!;
console.log("PAY", payPath(fam.teamId, fam.familyKey));
