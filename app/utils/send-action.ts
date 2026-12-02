import { data, isRouteErrorResponse } from "react-router";

// A fetcher whose request fails (no connection, or the server errors) sends its
// route to the error boundary, so the page would go blank over one message. On
// the thread routes, the sending intents are caught here and come back as data
// the outbox can show and retry (components/Outbox.tsx).
const SENDING = new Set(["send", "retryEmail"]);

/** The route's clientAction: runs the server action, turning a failed send into data */
export async function sendAction(request: Request, serverAction: () => Promise<unknown>) {
  const intent = (await request.clone().formData()).get("_action");
  if (typeof intent !== "string" || !SENDING.has(intent)) return serverAction();
  try {
    return await serverAction();
  } catch (error) {
    // The request never got an answer: fetch rejects with a TypeError
    if (error instanceof TypeError) return data({ failed: "network" as const });
    // The server answered with an error (a 4xx/5xx thrown as a route error response)
    if (isRouteErrorResponse(error)) return data({ failed: "server" as const });
    throw error;
  }
}
