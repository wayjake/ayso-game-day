import { useRef, useState } from "react";
import { useRevalidator } from "react-router";
import { Paperclip } from "@phosphor-icons/react";
import { useUploadThing } from "~/utils/uploadthing";
import { FileRow, type ExpenseFile } from "~/components/ExpenseFiles";
import { Alert, buttonClass } from "~/components/ui";

// Files attached to a tournament (rules, schedule, maps). Staff only for now.
// Files go straight to UploadThing (route tournamentFile), which saves the row;
// deleting goes through the tournament page's action (`deleteFile`).

export function TournamentFiles({ teamId, tournamentId, files }: { teamId: string; tournamentId: string; files: ExpenseFile[] }) {
  const input = useRef<HTMLInputElement>(null);
  const revalidator = useRevalidator();
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const { startUpload } = useUploadThing("tournamentFile", {
    onClientUploadComplete: () => {
      setProgress(null);
      revalidator.revalidate();
    },
    onUploadError: (e) => {
      setProgress(null);
      setError(e.message || "That didn't upload. Try again.");
    },
    onUploadProgress: (p) => setProgress(p),
  });

  return (
    <div className="space-y-3">
      {error && <Alert>{error}</Alert>}
      {files.length > 0 && (
        <ul className="divide-y divide-line rounded-xl ring-1 ring-line">
          {files.map((f) => (
            <FileRow key={f.id} file={f} formKey={`tournament:${tournamentId}`} />
          ))}
        </ul>
      )}
      <input
        ref={input}
        type="file"
        accept="image/*,application/pdf"
        multiple
        className="hidden"
        onChange={(e) => {
          const picked = Array.from(e.target.files ?? []);
          e.target.value = "";
          if (picked.length === 0) return;
          setError(null);
          setProgress(0);
          startUpload(picked, { teamId, tournamentId });
        }}
      />
      <button type="button" disabled={progress !== null} onClick={() => input.current?.click()} className={buttonClass({ variant: "secondary" })}>
        <Paperclip size={18} />
        {progress !== null ? `Uploading… ${Math.round(progress)}%` : "Add a file"}
      </button>
      <p className="text-sm text-muted">Rules, schedules, maps: photos or PDFs. Only staff can see them.</p>
    </div>
  );
}
