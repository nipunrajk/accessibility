import { useEffect, useState } from "react";
import { Header } from "../components/Header";
import schedulesAPI from "../services/api/schedules.api.js";

const INTERVALS = [
  { value: 60, label: "Hourly" },
  { value: 180, label: "Every 3 hours" },
  { value: 360, label: "Every 6 hours" },
  { value: 720, label: "Every 12 hours" },
  { value: 1440, label: "Daily" },
  { value: 10080, label: "Weekly" },
];

function formatWhen(value) {
  if (!value) return "—";
  try {
    return new Date(value).toLocaleString();
  } catch {
    return value;
  }
}

export default function Schedules() {
  const [schedules, setSchedules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [form, setForm] = useState({
    url: "",
    name: "",
    intervalMinutes: 1440,
    webhookUrl: "",
  });

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await schedulesAPI.list();
      setSchedules(data.schedules || []);
    } catch (err) {
      setError(err.message || "Failed to load schedules");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    schedulesAPI
      .list()
      .then((data) => {
        if (!cancelled) setSchedules(data.schedules || []);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err.message || "Failed to load schedules");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleCreate = async (event) => {
    event.preventDefault();
    if (!form.url) return;
    setSaving(true);
    setError(null);
    try {
      await schedulesAPI.create({
        url: form.url,
        name: form.name,
        intervalMinutes: Number(form.intervalMinutes),
        webhookUrl: form.webhookUrl,
      });
      setForm({ url: "", name: "", intervalMinutes: 1440, webhookUrl: "" });
      await load();
    } catch (err) {
      setError(err.message || "Failed to create schedule");
    } finally {
      setSaving(false);
    }
  };

  const toggleEnabled = async (row) => {
    try {
      await schedulesAPI.update(row.id, { enabled: !row.enabled });
      await load();
    } catch (err) {
      setError(err.message || "Failed to update schedule");
    }
  };

  const remove = async (row) => {
    try {
      await schedulesAPI.remove(row.id);
      await load();
    } catch (err) {
      setError(err.message || "Failed to delete schedule");
    }
  };

  const runDue = async () => {
    try {
      await schedulesAPI.tick();
      await load();
    } catch (err) {
      setError(err.message || "Failed to run due scans");
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="container mx-auto max-w-3xl px-4 py-8">
        <h1 className="mb-2 text-3xl font-bold">Recurring scans</h1>
        <p className="mb-6 text-muted-foreground">
          Public pages only. Authenticated cookies are never stored on a
          schedule. Optional HTTPS webhooks fire on the first success, a 5-point
          accessibility drop, or an error.
        </p>

        {error ? (
          <div className="mb-4 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
            {error}
          </div>
        ) : null}

        <form
          onSubmit={handleCreate}
          className="mb-8 space-y-3 rounded-xl border bg-card p-6"
        >
          <label className="block text-sm">
            <span className="mb-1 block text-muted-foreground">URL</span>
            <input
              type="url"
              required
              value={form.url}
              onChange={(e) => setForm({ ...form, url: e.target.value })}
              placeholder="https://example.com"
              className="h-10 w-full rounded-lg border border-input bg-background px-3"
            />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block text-muted-foreground">Name</span>
            <input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Marketing homepage"
              className="h-10 w-full rounded-lg border border-input bg-background px-3"
            />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block text-muted-foreground">Interval</span>
            <select
              value={form.intervalMinutes}
              onChange={(e) =>
                setForm({ ...form, intervalMinutes: Number(e.target.value) })
              }
              className="h-10 w-full rounded-lg border border-input bg-background px-3"
            >
              {INTERVALS.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm">
            <span className="mb-1 block text-muted-foreground">
              Webhook URL (HTTPS, optional)
            </span>
            <input
              type="url"
              value={form.webhookUrl}
              onChange={(e) => setForm({ ...form, webhookUrl: e.target.value })}
              placeholder="https://hooks.example.com/fastfix"
              className="h-10 w-full rounded-lg border border-input bg-background px-3"
            />
          </label>
          <button
            type="submit"
            disabled={saving || !form.url}
            className="h-10 rounded-lg bg-primary px-4 font-medium text-primary-foreground disabled:opacity-50"
          >
            {saving ? "Saving..." : "Add schedule"}
          </button>
        </form>

        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold">Your schedules</h2>
          <button
            type="button"
            onClick={runDue}
            className="text-sm text-primary hover:underline"
          >
            Run due now
          </button>
        </div>

        {loading ? (
          <p className="text-sm text-muted-foreground">Loading schedules...</p>
        ) : schedules.length === 0 ? (
          <p className="text-sm text-muted-foreground">No schedules yet.</p>
        ) : (
          <div className="space-y-3">
            {schedules.map((row) => (
              <div key={row.id} className="rounded-xl border bg-card p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="font-semibold">{row.name || row.url}</div>
                    <div className="text-sm text-muted-foreground">
                      {row.url}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => toggleEnabled(row)}
                      className="text-sm text-primary hover:underline"
                    >
                      {row.enabled ? "Pause" : "Resume"}
                    </button>
                    <button
                      type="button"
                      onClick={() => remove(row)}
                      className="text-sm text-destructive hover:underline"
                    >
                      Delete
                    </button>
                  </div>
                </div>
                <dl className="mt-3 grid gap-1 text-xs text-muted-foreground sm:grid-cols-2">
                  <div>Every {row.intervalMinutes} min</div>
                  <div>Status: {row.lastStatus || "not run"}</div>
                  <div>Next: {formatWhen(row.nextRunAt)}</div>
                  <div>Last: {formatWhen(row.lastRunAt)}</div>
                  {row.lastScores ? (
                    <div>
                      A11y {row.lastScores.accessibility} / Perf{" "}
                      {row.lastScores.performance}
                    </div>
                  ) : null}
                  {row.lastError ? (
                    <div className="text-destructive">{row.lastError}</div>
                  ) : null}
                </dl>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
