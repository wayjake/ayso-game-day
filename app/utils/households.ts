// Households: the families a coach thinks in, made of the email-keyed
// families the app tracks. Every parent's email is its own family (invites,
// threads and notes go per email), but two parents of the same kids are one
// household, and "families on the app" counts households.
//
// Pure, so node --test can load it.

type FamilyLike = { status: string; kids: { id: string; reached: boolean }[] };

const kidsKey = (f: { kids: { id: string }[] }) => f.kids.map((k) => k.id).sort().join(",");

// Groups email-keyed families into households: the emails whose kids match exactly
export function groupHouseholds<F extends { kids: { id: string }[] }>(families: F[]): F[][] {
  const groups = new Map<string, F[]>();
  for (const f of families) {
    const key = kidsKey(f);
    groups.set(key, [...(groups.get(key) ?? []), f]);
  }
  return [...groups.values()];
}

// A household is on the app when one of its parents has joined, or when every
// one of its kids has a parent on the app already (a second parent whose kids
// don't match the first's exactly is a household of their own, but the team
// chat already reaches those kids' family). One parent on is enough to
// communicate with.
export function householdOnApp(household: FamilyLike[]): boolean {
  if (household.some((f) => f.status === "joined")) return true;
  const kids = household.flatMap((f) => f.kids);
  return kids.length > 0 && kids.every((k) => k.reached);
}

// Every household, split into those on the app and those not
export function householdsOnApp<F extends FamilyLike>(families: F[]) {
  const households = groupHouseholds(families);
  return {
    households,
    onApp: households.filter(householdOnApp),
    notOnApp: households.filter((h) => !householdOnApp(h)),
  };
}

// Where a household not on the app is in the invite flow: the furthest any of
// its parents got
const STATUS_ORDER = ["invited", "expired", "not-invited"];
export function householdStatus<S extends string>(household: { status: S }[]): S {
  const rank = (s: string) => {
    const i = STATUS_ORDER.indexOf(s);
    return i === -1 ? -1 : i;
  };
  return household.map((f) => f.status).sort((a, b) => rank(a) - rank(b))[0];
}
