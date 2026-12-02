# Logs (Vercel)

How the app writes logs, and how to find a problem in them.

## Server

- Each server log is one JSON line from `logEvent(event, fields, level)` in `app/utils/log.server.ts`. Search `vercel logs` for `"event":"<name>"`.
- Timing: a loader or action wrapped in `timedRoute("loader.team", fn)` logs `ms` and `outcome`. `ok` is a normal return, `response` is a redirect or a response thrown on purpose (a 404, a login redirect), and `throw` is a real failure, logged at error level.
- Wrapped today: the `dashboard`, `team` and `family` layouts, the messages and thread routes, the families routes, and the invite and join routes. Add the wrapper wherever a route needs timing.
- Invites: `invite.staff.*` (`created`, `sent`, `accepted`, `refused`, `view`, `signed_up`, `signup_refused`), `invite.family.*` (`viewed`, `sent`, `accepted`, `refused`, `linked_existing`, `signed_up`, `signup_refused`), `invite.coach.*` (`sent`, `refused`), `family.linked` (a parent linked to kids), and `family.member.added` and `family.member.removed` (from Settings).
- Personal data stays out. An email appears only as `email_ref`, a 12-character hash, so two logs about one address still match. Invite codes never appear, since they're credentials; invites are referred to by their `invite` id or `invite_ref`, a hash.

## Browser

The browser can't write to Vercel's logs. Two things send reports to `POST /api/client-log` (`app/routes/api.client-log.ts`), which logs them on the server:

- Error boundaries (`app/components/RouteErrorPanel.tsx`) report the error with `where` set to the route that caught it, as `client.error` at error level. A 404 is not reported.
- `useNavigationTiming` (`app/hooks/useNavigationTiming.ts`, called from `root.tsx`) reports navigations, form submissions and background refreshes that take over a second, as `client.slow` with `kind` and `to` (the path only).

Both carry `source: browser`, plus `path`, `online`, `standalone` (installed app or browser tab) and `visible`, which show whether a problem happens after a wake or in the installed app.

Reports are limited to 4 KB, and each value is clipped, so the endpoint can't be used to flood the logs.
