import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { Header } from "../components/Header";
import { useAnalysis } from "../hooks/useAnalysis";
import LoadingState from "../components/LoadingState";
import { config } from "../config/index.js";
import { authFetch } from "../utils/authFetch.js";
import ErrorState from "../components/ErrorState";
import ViolationsTable from "../features/analyzer/ViolationsTable";
import AxeOptionsPanel from "../features/analyzer/AxeOptionsPanel";
import ScanSessionPanel from "../features/analyzer/ScanSessionPanel";
import {
  buildAxeOptionsPayload,
  loadAxeOptionsState,
} from "../features/analyzer/axeOptions.js";
import { parseScanSessionInput } from "../features/analyzer/scanSession.js";
import ScoreBoard from "../features/analyzer/ScoreBoard";
import SitePreview from "../features/analyzer/SitePreview";
import {
  Search,
  Zap,
  TrendingUp,
  Eye,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  ArrowRight,
  Sparkles,
  Camera,
  BarChart3,
  Monitor,
  Smartphone,
  Clock,
  Download,
  Share2,
  ExternalLink,
  Info,
  RefreshCw,
} from "lucide-react";

export default function Analyzer() {
  const [url, setUrl] = useState("");
  const [selectedDevice, setSelectedDevice] = useState("desktop");
  const [shareCopied, setShareCopied] = useState(false);
  const [axeOptionsState, setAxeOptionsState] = useState(loadAxeOptionsState);
  const [sessionText, setSessionText] = useState("");
  const [scanSession, setScanSession] = useState(null);
  const [sessionError, setSessionError] = useState(null);

  const [screenshotUrl, setScreenshotUrl] = useState(null);
  const [screenshotLoading, setScreenshotLoading] = useState(false);
  const [screenshotError, setScreenshotError] = useState(null);

  useEffect(() => {
    document.title = "FastFix";
  }, []);
  const {
    loading,
    results,
    error,
    aiAnalysis,
    aiLoading,
    aiError,
    domScanError,
    websiteUrl,
    scanStats,
    runAnalysis,
    clearAnalysis,
  } = useAnalysis();

  useEffect(() => {
    if (!websiteUrl || !results) {
      Promise.resolve().then(() => {
        setScreenshotUrl(null);
        setScreenshotError(null);
      });
      return;
    }

    const fetchScreenshot = async () => {
      // Defer state updates to avoid synchronous setState during render/effect phase
      await Promise.resolve();
      setScreenshotLoading(true);
      setScreenshotError(null);
      try {
        const response = await authFetch(
          `${config.api.baseUrl}/api/screenshot/capture`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              url: websiteUrl,
              ...(scanSession ? { session: scanSession } : {}),
              options: {
                width: selectedDevice === "desktop" ? 1200 : 375,
                height: selectedDevice === "desktop" ? 800 : 667,
              },
            }),
          },
        );

        if (!response.ok) {
          throw new Error(`HTTP error! status: ${response.status}`);
        }

        const data = await response.json();
        if (data.success) {
          setScreenshotUrl(data.screenshot);
        } else {
          setScreenshotError(data.error || "Failed to capture screenshot");
        }
      } catch (err) {
        console.error("Error fetching screenshot:", err);
        setScreenshotError("Failed to capture screenshot");
      } finally {
        setScreenshotLoading(false);
      }
    };

    fetchScreenshot();
  }, [websiteUrl, selectedDevice, results, scanSession]);

  const analysisOptions = () => ({
    axeOptions: buildAxeOptionsPayload(axeOptionsState),
    session: scanSession,
  });

  const handleAnalyze = async () => {
    if (!url) return;
    const parsed = parseScanSessionInput(sessionText);
    if (parsed.error) {
      setSessionError(parsed.error);
      return;
    }
    setSessionError(null);
    setScanSession(parsed.session);
    await runAnalysis(url, {
      axeOptions: buildAxeOptionsPayload(axeOptionsState),
      session: parsed.session,
    });
  };

  const handleNewAnalysis = () => {
    clearAnalysis();
    setUrl("");
  };

  const handleShare = async () => {
    try {
      const shareUrl = `${window.location.origin}/analyzer`;
      await navigator.clipboard.writeText(shareUrl);
      setShareCopied(true);
      setTimeout(() => setShareCopied(false), 2000);
    } catch {
      // clipboard not available (e.g. non-HTTPS) — fall back silently
    }
  };

  // Transform results to match the display format
  const displayResults = results
    ? {
        url: websiteUrl || url,
        scores: {
          performance: results.performance?.score || 0,
          accessibility: results.accessibility?.score || 0,
          bestPractices: results.bestPractices?.score || 0,
          seo: results.seo?.score || 0,
        },
        aiInsights: aiAnalysis,
        issues: {
          performance: results.performance?.issues?.length || 0,
          accessibility: results.accessibility?.issues?.length || 0,
          seo: results.seo?.issues?.length || 0,
          bestPractices: results.bestPractices?.issues?.length || 0,
        },
      }
    : null;

  // Call 1 — empty result: all scores zero or null means the scan ran but returned
  // no usable data (e.g. page blocked crawler, required auth, or timed out).
  const isEmptyResult =
    !!displayResults &&
    Object.values(displayResults.scores).every((s) => s == null || s === 0);

  const formatMs = (ms) => {
    if (ms == null) return "N/A";
    if (ms < 1000) return `${Math.round(ms)}ms`;
    return `${(ms / 1000).toFixed(1)}s`;
  };

  const getMetricStatus = (score) => {
    if (score == null) return "average";
    if (score >= 90) return "good";
    if (score >= 50) return "average";
    return "poor";
  };

  // Mirror of backend extractWCAGLevel from transformers.js
  const getWCAGLevelFromTags = (tags) => {
    if (!tags?.length) return "Unknown";
    if (
      tags.some(
        (t) =>
          t.includes("wcag2aaa") ||
          t.includes("wcag21aaa") ||
          t.includes("wcag22aaa"),
      )
    )
      return "AAA";
    if (
      tags.some(
        (t) =>
          t.includes("wcag2aa") ||
          t.includes("wcag21aa") ||
          t.includes("wcag22aa"),
      )
    )
      return "AA";
    if (tags.some((t) => t === "wcag2a" || t === "wcag21a" || t === "wcag22a"))
      return "A";
    if (tags.some((t) => t === "section508" || t === "EN-301-549")) return "AA";
    return "Unknown";
  };

  const countPassesByLevel = (passes, level) => {
    if (!passes?.length) return 0;
    return passes.filter((p) => getWCAGLevelFromTags(p.tags) === level).length;
  };

  // Show loading state
  if (loading) {
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <main className="container mx-auto px-4 py-8">
          <LoadingState scanStats={scanStats} isAnalyzing={true} />
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <Header />

      <main className="container mx-auto px-4 py-8">
        {/* Call 1 — error state: fetch failed, timeout, or backend error */}
        {error && (
          <div className="max-w-3xl mx-auto mb-6">
            <ErrorState
              message={error}
              onRetry={
                websiteUrl
                  ? () => runAnalysis(websiteUrl, analysisOptions())
                  : undefined
              }
            />
          </div>
        )}

        {!displayResults ? (
          /* ── Home / URL input ── */
          <div className="mx-auto max-w-3xl">
            <div className="mb-8 text-center">
              <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10">
                <Zap className="h-9 w-9 text-primary" />
              </div>
              <h1 className="mb-3 text-4xl font-bold text-balance">
                AI-Powered Website Analysis
              </h1>
              <p className="text-lg text-muted-foreground text-balance">
                Get instant insights on accessibility, performance, SEO, and
                best practices with automated fix suggestions
              </p>
            </div>

            <div className="border-2 rounded-xl bg-card p-6 shadow-sm">
              <div className="flex gap-3">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
                  <input
                    type="url"
                    placeholder="Enter website URL (e.g., https://example.com)"
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && handleAnalyze()}
                    className="h-12 w-full pl-10 text-base bg-background border border-input rounded-lg focus:outline-none focus:ring-2 focus:ring-ring"
                  />
                </div>
                <button
                  onClick={handleAnalyze}
                  disabled={loading || !url}
                  className="h-12 px-8 bg-primary hover:bg-primary/90 text-primary-foreground rounded-lg font-medium disabled:opacity-50 flex items-center gap-2"
                >
                  {loading ? "Analyzing..." : "Analyze"}
                  <ArrowRight className="h-5 w-5" />
                </button>
              </div>
              <button
                onClick={() => setUrl("demo")}
                className="mt-3 text-sm text-primary hover:underline"
              >
                Try with sample data
              </button>
              <AxeOptionsPanel
                value={axeOptionsState}
                onChange={setAxeOptionsState}
              />
              <ScanSessionPanel
                value={sessionText}
                onChange={(next) => {
                  setSessionText(next);
                  setSessionError(null);
                }}
                error={sessionError}
              />
            </div>

            <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {[
                {
                  icon: TrendingUp,
                  label: "Performance",
                  color: "text-primary",
                },
                { icon: Eye, label: "Accessibility", color: "text-accent" },
                {
                  icon: CheckCircle2,
                  label: "Best Practices",
                  color: "text-success",
                },
                { icon: BarChart3, label: "SEO", color: "text-warning" },
              ].map((item) => (
                <div
                  key={item.label}
                  className="text-center bg-card rounded-xl p-6 border"
                >
                  <item.icon className={`mx-auto mb-3 h-8 w-8 ${item.color}`} />
                  <h3 className="font-semibold text-foreground">
                    {item.label}
                  </h3>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Automated analysis
                  </p>
                </div>
              ))}
            </div>
          </div>
        ) : isEmptyResult ? (
          /* ── Call 1 — empty result: named empty state ── */
          <div className="max-w-3xl mx-auto">
            <div className="bg-card border-2 rounded-xl p-10 text-center space-y-4">
              <div className="flex justify-center">
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-warning/10">
                  <AlertTriangle className="h-9 w-9 text-warning" />
                </div>
              </div>
              <div>
                <h2 className="text-2xl font-bold mb-2">
                  Scan returned no usable data
                </h2>
                <p className="text-muted-foreground max-w-md mx-auto">
                  The scan completed but all scores came back as zero. This
                  usually means the page blocked the crawler, requires a login,
                  or failed to load before the timeout.
                </p>
              </div>
              <div className="flex justify-center gap-3 pt-2">
                <button
                  onClick={() => runAnalysis(websiteUrl, analysisOptions())}
                  className="px-6 py-2.5 bg-primary text-primary-foreground rounded-lg font-medium hover:bg-primary/90 flex items-center gap-2"
                >
                  <RefreshCw className="h-4 w-4" />
                  Try again
                </button>
                <button
                  onClick={handleNewAnalysis}
                  className="px-6 py-2.5 border rounded-lg font-medium hover:bg-accent"
                >
                  New analysis
                </button>
              </div>
            </div>
          </div>
        ) : (
          /* ── Results view ── */
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-3 mb-2">
                  <h2 className="text-3xl font-bold text-foreground">
                    Analysis Results
                  </h2>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-mono border rounded-lg">
                    <Clock className="h-4 w-4" />
                    {scanStats?.pagesScanned || 1} page
                    {scanStats?.pagesScanned > 1 ? "s" : ""}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-base text-muted-foreground">
                  <span className="truncate max-w-md">
                    {displayResults.url}
                  </span>
                  <ExternalLink className="h-4 w-4" />
                </div>
              </div>
              <div className="flex gap-3">
                <button
                  onClick={handleShare}
                  title="Copies a link to this report in your browser"
                  className="px-5 py-2.5 text-base font-medium border rounded-lg hover:bg-accent flex items-center gap-2"
                >
                  <Share2 className="h-5 w-5" />
                  {shareCopied ? "Link copied" : "Share"}
                </button>
                <button className="px-5 py-2.5 text-base font-medium border rounded-lg hover:bg-accent flex items-center gap-2">
                  <Download className="h-5 w-5" />
                  Export
                </button>
                <button
                  onClick={handleNewAnalysis}
                  className="px-5 py-2.5 text-base font-medium border rounded-lg hover:bg-accent"
                >
                  New Analysis
                </button>
                <Link
                  to="/ai-fix"
                  className="px-6 py-2.5 text-base font-semibold bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 flex items-center gap-2"
                >
                  View Fixes
                  <ArrowRight className="h-5 w-5" />
                </Link>
              </div>
            </div>

            <ScoreBoard data={displayResults} />

            {/* Main Content Grid - 2/3 for data, 1/3 for visuals */}
            <div className="grid gap-6 lg:grid-cols-3">
              {/* Left Column - Main Data */}
              <div className="space-y-6 lg:col-span-2">
                {/* Call 2 — AI Insights: show insights, loading spinner, or error */}
                {displayResults.aiInsights && (
                  <div className="border-2 border-accent/20 bg-accent/5 rounded-xl p-6">
                    <div className="flex items-center gap-3 mb-4">
                      <Sparkles className="h-6 w-6 text-accent" />
                      <h3 className="text-2xl font-bold">AI Insights</h3>
                    </div>
                    <p className="text-base leading-relaxed text-foreground">
                      {displayResults.aiInsights}
                    </p>
                  </div>
                )}

                {aiLoading && !displayResults.aiInsights && (
                  <div className="border-2 border-accent/20 bg-accent/5 rounded-xl p-6">
                    <div className="flex items-center gap-3">
                      <div className="animate-spin rounded-full h-5 w-5 border-2 border-accent border-t-transparent" />
                      <p className="text-sm text-muted-foreground">
                        Generating AI insights...
                      </p>
                    </div>
                  </div>
                )}

                {/* Call 2 + 3 — AI error: shown when AI analysis or fix generation failed */}
                {!aiLoading && !displayResults.aiInsights && aiError && (
                  <div className="border-2 border-accent/20 bg-accent/5 rounded-xl p-6">
                    <div className="flex items-center gap-3 mb-3">
                      <Sparkles className="h-6 w-6 text-accent" />
                      <h3 className="text-2xl font-bold">AI Insights</h3>
                    </div>
                    <ErrorState message={aiError} />
                  </div>
                )}

                {/* Issue Distribution & Performance Metrics */}
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="bg-card rounded-xl border p-6">
                    <h3 className="text-2xl font-bold mb-3">
                      Issue Distribution
                    </h3>
                    <p className="text-base text-muted-foreground mb-6">
                      {Object.values(displayResults.issues).reduce(
                        (a, b) => a + b,
                        0,
                      )}{" "}
                      total issues detected
                    </p>
                    <div className="space-y-4">
                      {Object.entries(displayResults.issues).map(
                        ([key, value]) => {
                          const total = Object.values(
                            displayResults.issues,
                          ).reduce((a, b) => a + b, 0);
                          const percentage =
                            total > 0 ? Math.round((value / total) * 100) : 0;
                          return (
                            <div key={key} className="space-y-2">
                              <div className="flex items-center justify-between text-sm">
                                <span className="font-medium capitalize">
                                  {key.replace(/([A-Z])/g, " $1").trim()}
                                </span>
                                <div className="flex items-center gap-2">
                                  <span className="text-muted-foreground">
                                    {percentage}%
                                  </span>
                                  <span
                                    className={`px-2 py-0.5 text-xs rounded ${value > 20 ? "bg-destructive/10 text-destructive" : value > 10 ? "bg-secondary" : "border"}`}
                                  >
                                    {value}
                                  </span>
                                </div>
                              </div>
                              <div className="w-full bg-muted rounded-full h-2">
                                <div
                                  className="bg-primary h-2 rounded-full"
                                  style={{ width: `${percentage}%` }}
                                />
                              </div>
                            </div>
                          );
                        },
                      )}
                    </div>
                  </div>

                  <div className="bg-card rounded-xl border p-6">
                    <h3 className="text-2xl font-bold mb-3">
                      Performance Metrics
                    </h3>
                    <p className="text-base text-muted-foreground mb-6">
                      Key timing measurements
                    </p>
                    <div className="space-y-4">
                      {!results?.performance?.metrics
                        ? Array.from({ length: 4 }).map((_, i) => (
                            <div
                              key={i}
                              className="flex items-center justify-between"
                            >
                              <div className="flex items-center gap-2">
                                <div className="h-4 w-4 rounded-full bg-muted animate-pulse" />
                                <div className="h-3 w-36 rounded bg-muted animate-pulse" />
                              </div>
                              <div className="h-3 w-12 rounded bg-muted animate-pulse" />
                            </div>
                          ))
                        : [
                            {
                              label: "First Contentful Paint",
                              value: formatMs(
                                results.performance.metrics.fcp?.value,
                              ),
                              status: getMetricStatus(
                                results.performance.metrics.fcp?.score,
                              ),
                            },
                            {
                              label: "Speed Index",
                              value: formatMs(
                                results.performance.metrics.si?.value,
                              ),
                              status: getMetricStatus(
                                results.performance.metrics.si?.score,
                              ),
                            },
                            {
                              label: "Time to Interactive",
                              value: formatMs(
                                results.performance.metrics.tti?.value,
                              ),
                              status: getMetricStatus(
                                results.performance.metrics.tti?.score,
                              ),
                            },
                            {
                              label: "Total Blocking Time",
                              value: formatMs(
                                results.performance.metrics.tbt?.value,
                              ),
                              status: getMetricStatus(
                                results.performance.metrics.tbt?.score,
                              ),
                            },
                          ].map((metric) => (
                            <div
                              key={metric.label}
                              className="flex items-center justify-between"
                            >
                              <div className="flex items-center gap-2">
                                {metric.status === "good" ? (
                                  <CheckCircle2 className="h-4 w-4 text-success" />
                                ) : (
                                  <AlertTriangle className="h-4 w-4 text-warning" />
                                )}
                                <span className="text-sm">{metric.label}</span>
                              </div>
                              <span className="font-mono text-sm font-semibold">
                                {metric.value}
                              </span>
                            </div>
                          ))}
                    </div>
                  </div>
                </div>

                {/* Accessibility Analysis */}
                <div className="bg-card rounded-xl border p-6">
                  <div className="flex items-center justify-between mb-6">
                    <div>
                      <h3 className="text-2xl font-bold mb-2">
                        Accessibility Analysis
                      </h3>
                      <p className="text-base text-muted-foreground">
                        Comprehensive testing against Web Content Accessibility
                        Guidelines
                      </p>
                    </div>
                    <div className="flex items-center gap-6 text-base">
                      <div className="flex items-center gap-2">
                        <XCircle className="h-5 w-5 text-destructive" />
                        <span className="font-bold text-lg">
                          {displayResults.issues.accessibility}
                        </span>
                        <span className="text-muted-foreground font-medium">
                          Violations
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <CheckCircle2 className="h-5 w-5 text-success" />
                        <span className="font-bold text-lg">
                          {results?.accessibility?.audits?.passed ?? 0}
                        </span>
                        <span className="text-muted-foreground font-medium">
                          Passed
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* WCAG Compliance Levels */}
                  <div className="mb-6">
                    <h4 className="text-lg font-bold mb-4">
                      WCAG Compliance Levels
                    </h4>
                    <div className="grid gap-3 sm:grid-cols-3">
                      {!results?.accessibility?.wcagCompliance
                        ? Array.from({ length: 3 }).map((_, i) => (
                            <div
                              key={i}
                              className="rounded-lg border bg-card p-4 space-y-3"
                            >
                              <div className="flex items-center gap-2 mb-3">
                                <div className="h-8 w-8 rounded-full bg-muted animate-pulse" />
                                <div className="space-y-1">
                                  <div className="h-3 w-16 rounded bg-muted animate-pulse" />
                                  <div className="h-2 w-24 rounded bg-muted animate-pulse" />
                                </div>
                              </div>
                              <div className="space-y-2">
                                <div className="flex items-center justify-between">
                                  <div className="h-2 w-20 rounded bg-muted animate-pulse" />
                                  <div className="h-2 w-6 rounded bg-muted animate-pulse" />
                                </div>
                                <div className="flex items-center justify-between">
                                  <div className="h-2 w-20 rounded bg-muted animate-pulse" />
                                  <div className="h-2 w-6 rounded bg-muted animate-pulse" />
                                </div>
                                <div className="h-1.5 w-full rounded-full bg-muted animate-pulse" />
                              </div>
                            </div>
                          ))
                        : [
                            {
                              level: "A",
                              label: "Level A",
                              description: "Basic accessibility",
                            },
                            {
                              level: "AA",
                              label: "Level AA",
                              description: "Enhanced accessibility",
                            },
                            {
                              level: "AAA",
                              label: "Level AAA",
                              description: "Advanced accessibility",
                            },
                          ].map((item) => {
                            const violations =
                              results.accessibility.wcagCompliance[item.level]
                                ?.violations ?? 0;
                            const passed = countPassesByLevel(
                              results.accessibility.passes,
                              item.level,
                            );
                            const total = passed + violations;
                            const hasViolations = violations > 0;
                            return (
                              <div
                                key={item.level}
                                className="rounded-lg border bg-card p-4"
                              >
                                <div className="flex items-center justify-between mb-3">
                                  <div className="flex items-center gap-2">
                                    <div
                                      className={`flex h-8 w-8 items-center justify-center rounded-full font-bold text-sm ${
                                        hasViolations
                                          ? "bg-destructive/10 text-destructive"
                                          : "bg-success/10 text-success"
                                      }`}
                                    >
                                      {item.level}
                                    </div>
                                    <div>
                                      <div className="font-semibold text-sm">
                                        {item.label}
                                      </div>
                                      <div className="text-xs text-muted-foreground">
                                        {item.description}
                                      </div>
                                    </div>
                                  </div>
                                </div>
                                <div className="space-y-2">
                                  <div className="flex items-center justify-between text-xs">
                                    <span className="text-muted-foreground">
                                      Passed checks
                                    </span>
                                    <span className="font-semibold text-success">
                                      {passed}
                                    </span>
                                  </div>
                                  <div className="flex items-center justify-between text-xs">
                                    <span className="text-muted-foreground">
                                      Failed checks
                                    </span>
                                    <span className="font-semibold text-destructive">
                                      {violations}
                                    </span>
                                  </div>
                                  <div className="w-full bg-muted rounded-full h-1.5">
                                    <div
                                      className="bg-primary h-1.5 rounded-full"
                                      style={{
                                        width: `${total > 0 ? (passed / total) * 100 : 0}%`,
                                      }}
                                    />
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                    </div>
                    <div className="mt-3 flex items-start gap-2 rounded-lg bg-muted/50 p-3 text-xs text-muted-foreground">
                      <Info className="h-4 w-4 shrink-0 mt-0.5" />
                      <p>
                        <span className="font-semibold">WCAG Levels:</span>{" "}
                        Level A (minimum), Level AA (recommended for most
                        websites), Level AAA (highest standard for critical
                        applications)
                      </p>
                    </div>
                  </div>

                  {results.axeOptions && (
                    <div className="mb-6 rounded-lg border bg-card p-4 text-sm">
                      <h4 className="font-semibold mb-2">Custom axe rules</h4>
                      <p className="text-muted-foreground">
                        This scan used a custom axe configuration
                        {results.axeOptions.tags?.length
                          ? ` (tags: ${results.axeOptions.tags.join(", ")})`
                          : ""}
                        {results.axeOptions.disableRules?.length
                          ? `; disabled ${results.axeOptions.disableRules.join(", ")}`
                          : ""}
                        {results.axeOptions.customRules?.length
                          ? `; ${results.axeOptions.customRules.length} custom check(s)`
                          : ""}
                        .
                      </p>
                    </div>
                  )}

                  {results.session?.configured && (
                    <div className="mb-6 rounded-lg border bg-card p-4 text-sm">
                      <h4 className="font-semibold mb-2">Authenticated scan</h4>
                      <p className="text-muted-foreground">
                        This run used a pasted session (
                        {results.session.cookieCount || 0} cookies). Cookie
                        values are not stored.
                      </p>
                    </div>
                  )}

                  {results.accessibility?.standards && (
                    <div className="mb-6">
                      <h4 className="text-lg font-bold mb-3">
                        Standards evidence
                      </h4>
                      <p className="text-sm text-muted-foreground mb-4">
                        Automated mapping only. This is not a VPAT or a legal
                        conformance claim.
                      </p>
                      <div className="grid gap-3 sm:grid-cols-3">
                        {[
                          {
                            key: "wcag22",
                            label: "WCAG 2.2 AA",
                          },
                          {
                            key: "section508",
                            label: "Section 508",
                          },
                          {
                            key: "en301549",
                            label: "EN 301 549",
                          },
                        ].map((item) => {
                          const block =
                            results.accessibility.standards[item.key];
                          const failed = block?.failedCriteria?.length || 0;
                          return (
                            <div
                              key={item.key}
                              className="rounded-lg border bg-card p-4"
                            >
                              <div className="font-semibold text-sm mb-1">
                                {item.label}
                              </div>
                              <div className="text-xs text-muted-foreground mb-2">
                                {block?.target}
                              </div>
                              <div className="text-sm font-semibold">
                                {failed} failed SC
                              </div>
                            </div>
                          );
                        })}
                      </div>
                      {results.accessibility.coverageLimitations?.length >
                        0 && (
                        <div className="mt-3 rounded-lg bg-muted/50 p-3 text-xs text-muted-foreground space-y-1">
                          {results.accessibility.coverageLimitations.map(
                            (line) => (
                              <p key={line}>{line}</p>
                            ),
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Violations List */}
                  <div className="mt-6">
                    {(results.accessibility?.issues?.length > 0 ||
                      results.accessibility?.violations?.length > 0) && (
                      <ViolationsTable
                        violations={
                          results.accessibility.issues?.length
                            ? results.accessibility.issues
                            : results.accessibility.violations
                        }
                      />
                    )}
                  </div>

                  {/* Call 4 — DOM scan error: non-blocking notice below violations */}
                  {domScanError && (
                    <div className="mt-4">
                      <ErrorState
                        message={`Element-level scan unavailable: ${domScanError}`}
                      />
                    </div>
                  )}
                </div>

                {/* Coming Soon Features */}
                <div className="border-dashed border-2 rounded-xl bg-card p-6">
                  <div className="flex items-center gap-3 mb-4">
                    <Sparkles className="h-6 w-6 text-accent" />
                    <h3 className="text-2xl font-bold">Coming Soon</h3>
                  </div>
                  <p className="text-base text-muted-foreground mb-6">
                    Future capabilities to help you diagnose, optimize, and fix
                    your website
                  </p>
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {[
                      {
                        title: "Assistive technology lab",
                        description:
                          "Pair this report with NVDA, JAWS, and VoiceOver — automation cannot replace that",
                        icon: Eye,
                      },
                      {
                        title: "Performance Optimization",
                        description:
                          "Image optimization, code splitting, and lazy loading suggestions",
                        icon: TrendingUp,
                      },
                      {
                        title: "SEO Recommendations",
                        description:
                          "Advanced meta tag analysis and structured data validation",
                        icon: BarChart3,
                      },
                    ].map((feature) => (
                      <div
                        key={feature.title}
                        className="flex gap-4 items-start"
                      >
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-muted">
                          <feature.icon className="h-6 w-6 text-muted-foreground" />
                        </div>
                        <div>
                          <h3 className="text-lg font-bold mb-2">
                            {feature.title}
                          </h3>
                          <p className="text-base text-muted-foreground">
                            {feature.description}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Right Column - Visual Check Sidebar */}
              <div className="space-y-6">
                <div className="bg-card rounded-xl border p-6 lg:sticky lg:top-24">
                  <div className="flex items-center justify-between mb-6">
                    <div>
                      <div className="flex items-center gap-2">
                        <Camera className="h-5 w-5 text-primary" />
                        <h3 className="text-xl font-bold">Visual Check</h3>
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => setSelectedDevice("desktop")}
                        className={`h-8 w-8 flex items-center justify-center rounded-lg ${
                          selectedDevice === "desktop"
                            ? "bg-primary text-primary-foreground"
                            : "hover:bg-muted"
                        }`}
                      >
                        <Monitor className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => setSelectedDevice("mobile")}
                        className={`h-8 w-8 flex items-center justify-center rounded-lg ${
                          selectedDevice === "mobile"
                            ? "bg-primary text-primary-foreground"
                            : "hover:bg-muted"
                        }`}
                      >
                        <Smartphone className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  <div className="space-y-6">
                    {/* Main Screenshot */}
                    <SitePreview
                      screenshot={screenshotUrl}
                      loading={screenshotLoading}
                      error={screenshotError}
                      device={selectedDevice}
                    />

                    {/* Core Web Vitals */}
                    <div>
                      <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">
                        Core Web Vitals
                      </h4>
                      <div className="space-y-3">
                        {!results?.performance?.metrics
                          ? Array.from({ length: 3 }).map((_, i) => (
                              <div
                                key={i}
                                className="flex items-center justify-between rounded-lg border bg-muted/30 p-3"
                              >
                                <div className="flex flex-col gap-1">
                                  <div className="h-2 w-28 rounded bg-muted animate-pulse" />
                                  <div className="h-4 w-14 rounded bg-muted animate-pulse" />
                                </div>
                                <div className="h-6 w-10 rounded bg-muted animate-pulse" />
                              </div>
                            ))
                          : [
                              {
                                label: "LCP",
                                value: formatMs(
                                  results.performance.metrics.lcp?.value,
                                ),
                                status:
                                  getMetricStatus(
                                    results.performance.metrics.lcp?.score,
                                  ) === "good"
                                    ? "good"
                                    : "poor",
                                description: "Largest Contentful Paint",
                              },
                              {
                                label: "TBT",
                                value: formatMs(
                                  results.performance.metrics.tbt?.value,
                                ),
                                status:
                                  getMetricStatus(
                                    results.performance.metrics.tbt?.score,
                                  ) === "good"
                                    ? "good"
                                    : "poor",
                                description: "Total Blocking Time",
                              },
                              {
                                label: "CLS",
                                value:
                                  results.performance.metrics.cls?.value != null
                                    ? results.performance.metrics.cls.value.toFixed(
                                        3,
                                      )
                                    : "—",
                                status:
                                  getMetricStatus(
                                    results.performance.metrics.cls?.score,
                                  ) === "good"
                                    ? "good"
                                    : "poor",
                                description: "Cumulative Layout Shift",
                              },
                            ].map((metric) => (
                              <div
                                key={metric.label}
                                className="flex items-center justify-between rounded-lg border bg-muted/30 p-3"
                              >
                                <div className="flex flex-col">
                                  <span className="text-xs font-medium text-muted-foreground">
                                    {metric.description}
                                  </span>
                                  <span className="font-bold text-foreground">
                                    {metric.value}
                                  </span>
                                </div>
                                <span
                                  className={`px-2 py-1 text-xs font-semibold rounded ${metric.status === "good" ? "bg-success/10 text-success" : "bg-destructive/10 text-destructive"}`}
                                >
                                  {metric.label}
                                </span>
                              </div>
                            ))}
                      </div>
                    </div>

                    {/* Loading Timeline */}
                    <div>
                      <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">
                        Loading Timeline
                      </h4>
                      <div className="grid grid-cols-5 gap-1">
                        {!results?.performance?.metrics
                          ? Array.from({ length: 5 }).map((_, i) => (
                              <div key={i} className="space-y-1">
                                <div className="aspect-square rounded border bg-muted animate-pulse" />
                                <div className="h-2 w-full rounded bg-muted animate-pulse" />
                              </div>
                            ))
                          : [
                              { time: "0s", label: "Start" },
                              {
                                time: formatMs(
                                  results.performance.metrics.fcp?.value,
                                ),
                                label: "FCP",
                              },
                              {
                                time: formatMs(
                                  results.performance.metrics.lcp?.value,
                                ),
                                label: "LCP",
                              },
                              {
                                time: formatMs(
                                  results.performance.metrics.tti?.value,
                                ),
                                label: "TTI",
                              },
                              {
                                time: formatMs(
                                  results.performance.metrics.si?.value,
                                ),
                                label: "SI",
                              },
                            ].map((frame, i) => (
                              <div key={i} className="space-y-1">
                                <div className="aspect-square rounded border bg-muted overflow-hidden">
                                  <div className="w-full h-full flex items-center justify-center text-[10px] text-muted-foreground">
                                    {i + 1}
                                  </div>
                                </div>
                                <div className="text-[10px] text-center text-muted-foreground">
                                  {frame.time}
                                </div>
                              </div>
                            ))}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
