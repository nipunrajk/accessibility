export default function ScanSessionPanel({ value, onChange, error }) {
  return (
    <div className="mt-4 border-t pt-4">
      <label className="block text-sm font-medium" htmlFor="scan-session">
        Authenticated scan (optional)
      </label>
      <p className="mt-1 text-xs text-muted-foreground">
        Paste cookies or a Playwright storageState export. Passwords are not
        stored. This stays in memory for this scan only and is not saved on
        schedules.
      </p>
      <textarea
        id="scan-session"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        spellCheck={false}
        rows={5}
        placeholder='{"cookies":[{"name":"session","value":"…","domain":"example.com","path":"/"}]}'
        className="mt-2 w-full rounded-lg border border-input bg-background px-3 py-2 font-mono text-xs"
      />
      {error ? <p className="mt-1 text-xs text-destructive">{error}</p> : null}
    </div>
  );
}
