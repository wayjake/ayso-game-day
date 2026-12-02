import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from "react";
import { useFetcher } from "react-router";
import { newClientId, outboxReducer, outcomeOf, revive, type OutboxAction, type OutboxItem } from "~/utils/outbox";

// Chat sends that haven't reached the list yet, and the ones that failed. Mounted
// in both app layouts, so a send carries on while you move between the
// list and a thread. Each send has its own fetcher (SendJob), so its result still
// lands on it after you've left the thread. Failed sends are saved in localStorage
// (per account) and come back after a reload, until they're sent or taken back.

export type OutboxDraft = {
  conversationId: string;
  actionPath: string;
  body: string;
  replyTo: string | null;
  alsoEmail: boolean;
};

/** Edit took a failed send back: the composer it belongs to puts the text in its box */
export type OutboxRestore = OutboxDraft & { id: number };

export type Outbox = {
  items: OutboxItem[];
  send: (draft: OutboxDraft) => void;
  retry: (clientId: string) => void;
  edit: (clientId: string) => void;
  /** Sends the list now shows: they're out of the outbox */
  delivered: (clientIds: string[]) => void;
  restore: OutboxRestore | null;
  consumeRestore: () => void;
};

const OutboxContext = createContext<Outbox | null>(null);

export function useOutbox(): Outbox {
  const outbox = useContext(OutboxContext);
  if (!outbox) throw new Error("useOutbox needs an OutboxProvider (both app layouts have one)");
  return outbox;
}

/** For components that also render outside a thread (the announcement reply box): null without a provider */
export function useOutboxIfAny(): Outbox | null {
  return useContext(OutboxContext);
}

export function OutboxProvider({ userId, children }: { userId: string; children: ReactNode }) {
  const storageKey = `benchtalk-outbox:${userId}`;
  const [items, dispatch] = useReducer(outboxReducer, []);
  const [hydrated, setHydrated] = useState(false);
  const [restore, setRestore] = useState<OutboxRestore | null>(null);
  const restoreCount = useRef(0);
  const itemsRef = useRef(items);
  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  // The saved copy is read once the page is up (there's no localStorage on the server)
  useEffect(() => {
    let saved: unknown = null;
    try {
      saved = JSON.parse(localStorage.getItem(storageKey) ?? "null");
    } catch {}
    dispatch({ type: "hydrate", items: revive(saved) });
    setHydrated(true);
  }, [storageKey]);

  // Only what hasn't been delivered is kept
  useEffect(() => {
    if (!hydrated) return;
    try {
      const keep = items.filter((i) => i.status !== "sent");
      if (keep.length) localStorage.setItem(storageKey, JSON.stringify(keep));
      else localStorage.removeItem(storageKey);
    } catch {}
  }, [items, hydrated, storageKey]);

  const send = useCallback((draft: OutboxDraft) => {
    dispatch({
      type: "add",
      item: { ...draft, clientId: newClientId(), status: "queued", failure: null, error: null, createdAt: new Date().toISOString() },
    });
  }, []);

  const retry = useCallback((clientId: string) => dispatch({ type: "retry", clientId }), []);

  const edit = useCallback((clientId: string) => {
    const item = itemsRef.current.find((i) => i.clientId === clientId);
    if (!item) return;
    dispatch({ type: "remove", clientId });
    restoreCount.current += 1;
    setRestore({
      id: restoreCount.current,
      conversationId: item.conversationId,
      actionPath: item.actionPath,
      replyTo: item.replyTo,
      body: item.body,
      alsoEmail: item.alsoEmail,
    });
  }, []);

  const delivered = useCallback((clientIds: string[]) => dispatch({ type: "delivered", clientIds }), []);
  const consumeRestore = useCallback(() => setRestore(null), []);

  const value = useMemo<Outbox>(
    () => ({ items, send, retry, edit, delivered, restore, consumeRestore }),
    [items, send, retry, edit, delivered, restore, consumeRestore]
  );

  return (
    <OutboxContext.Provider value={value}>
      {children}
      {items.map((item) => (
        <SendJob key={item.clientId} item={item} dispatch={dispatch} />
      ))}
    </OutboxContext.Provider>
  );
}

// Posts one send and reports how it went. Renders nothing; it lives as long as
// its item is in the outbox, which keeps its fetcher.
function SendJob({ item, dispatch }: { item: OutboxItem; dispatch: (action: OutboxAction) => void }) {
  const fetcher = useFetcher({ key: `outbox-${item.clientId}` });
  // The response from before this attempt, so a retry doesn't take the old failure for its own
  const before = useRef<unknown>(undefined);

  useEffect(() => {
    if (item.status !== "queued") return;
    const form = new FormData();
    form.set("_action", "send");
    form.set("body", item.body);
    form.set("clientId", item.clientId);
    if (item.replyTo) form.set("replyTo", item.replyTo);
    if (item.alsoEmail) form.set("alsoEmail", "1");
    before.current = fetcher.data;
    dispatch({ type: "sending", clientId: item.clientId });
    fetcher.submit(form, { method: "post", action: item.actionPath });
    // Only a change of status starts a send; the fetcher isn't a dependency
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item.status]);

  useEffect(() => {
    if (item.status !== "sending" || fetcher.state !== "idle" || fetcher.data === undefined || fetcher.data === before.current) return;
    dispatch({ type: "result", clientId: item.clientId, outcome: outcomeOf(fetcher.data) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item.status, fetcher.state, fetcher.data]);

  return null;
}
