import { useState } from "react";
import { CheckCircle, Copy } from "@phosphor-icons/react";
import { buttonClass } from "~/components/ui";
import { formatCents, plainAmount } from "~/utils/money";
import { accountLabel, venmoPayLink, type PayAccount } from "~/utils/payment-accounts";

// How a family pays what they owe: a button for each Venmo account (it opens
// Venmo with the amount and note filled in), and for each Zelle account what
// to send from their bank's app. Zelle has no link to open, so the account,
// the amount and the memo are there to copy. The note is how the coach's
// forwarded emails match the payment to the family, so it's asked for every time.
export function PayOptions({ accounts, cents, note, fallback }: { accounts: PayAccount[]; cents: number; note: string; fallback: string }) {
  if (accounts.length === 0) return <p className="mt-3 text-sm text-muted">{fallback}</p>;
  const venmo = accounts.filter((a) => a.provider === "venmo");
  const zelle = accounts.filter((a) => a.provider === "zelle");
  return (
    <div className="mt-4 space-y-4">
      {venmo.length > 0 && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            {venmo.map((a) => (
              <a key={a.id} href={venmoPayLink(a.handle, cents, note)} className={buttonClass({ size: "lg", className: "w-full sm:w-auto" })}>
                Pay {formatCents(cents)} on Venmo{venmo.length > 1 ? ` to @${a.handle}` : ""}
              </a>
            ))}
          </div>
          <p className="text-sm text-muted">
            Or send it yourself to{" "}
            {venmo.map((a, i) => (
              <span key={a.id}>
                {i > 0 && (i === venmo.length - 1 ? " or " : ", ")}
                <CopyText text={accountLabel(a)} />
              </span>
            ))}{" "}
            with the note <CopyText text={note} />, so the coach knows it's from you.
          </p>
        </div>
      )}
      {zelle.map((a, i) => (
        <div key={a.id} className={venmo.length || i > 0 ? "border-t border-line pt-4" : ""}>
          <p className="font-semibold">{venmo.length || i > 0 ? "Or pay with Zelle" : "Pay with Zelle"}</p>
          <p className="mt-1 text-sm text-muted">
            In your bank's app, send <CopyText text={plainAmount(cents)} label={formatCents(cents)} /> with Zelle to <CopyText text={a.handle} />
            {a.name ? ` (${a.name})` : ""}. Put <CopyText text={note} /> in the memo, so the coach knows it's from you.
          </p>
        </div>
      ))}
    </div>
  );
}

export function CopyText({ text, label }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        navigator.clipboard?.writeText(text).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        });
      }}
      className="inline-flex items-center gap-1 rounded-md bg-surface-2 px-1.5 py-0.5 font-mono text-[13px] font-semibold text-ink ring-1 ring-line hover:bg-primary-soft"
      title="Copy"
    >
      {label ?? text}
      {copied ? <CheckCircle size={14} weight="fill" className="text-success" /> : <Copy size={14} />}
    </button>
  );
}
