"use client";

import React, { useCallback, useEffect, useState } from "react";

type VerifyStatus = "valid" | "revoked" | "tampered" | "not_found" | "error";

interface InternshipSubmission {
  id: string;
  studentId: string;
  studentName: string;
  degreeProgram: string;
  companyName: string;
  internshipRole: string;
  durationMonths: number;
  letterId: string;
  pdfHash?: string;
  verificationStatus: VerifyStatus;
  verificationMessage: string;
  robinVerifiedCompany?: string;
  robinIssuedAt?: string;
  robinCompanyVerified?: boolean;
  cardanoTxHash?: string;
  submittedAt: string;
  lastCheckedAt: string;
}

interface RobinStatusData {
  connected: boolean;
  error?: string;
  company?: {
    id: string;
    name: string;
    status: string;
    verified: boolean;
  };
  key?: {
    id: string;
    name: string;
    scopes: string[];
  };
  rateLimit?: {
    perMinute: number;
  };
  recentLetters?: {
    id: string;
    employeeName?: string;
    position?: string | null;
    issuedAt?: string;
    txHash?: string;
    revokedAt?: string | null;
  }[];
  totalLetters?: number;
}

async function computeFileSha256(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const hashBuffer = await crypto.subtle.digest("SHA-256", buffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
}

export default function UIMPortalPage() {
  const [activeTab, setActiveTab] = useState<"submit" | "dashboard" | "api-inspector">("submit");

  // Robin API Connection Status
  const [robinStatus, setRobinStatus] = useState<RobinStatusData | null>(null);
  const [checkingApi, setCheckingApi] = useState(true);

  // Submissions List
  const [submissions, setSubmissions] = useState<InternshipSubmission[]>([]);
  const [loadingSubmissions, setLoadingSubmissions] = useState(true);
  const [reverifyingId, setReverifyingId] = useState<string | null>(null);

  // Student Submission Form States
  const [studentId, setStudentId] = useState("");
  const [studentName, setStudentName] = useState("");
  const [degreeProgram, setDegreeProgram] = useState("BICT (Hons)");
  const [companyName, setCompanyName] = useState("");
  const [internshipRole, setInternshipRole] = useState("");
  const [durationMonths, setDurationMonths] = useState(6);
  const [letterId, setLetterId] = useState("");
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [computedHash, setComputedHash] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Latest Verification Result Banner
  const [latestResult, setLatestResult] = useState<InternshipSubmission | null>(null);
  const [formError, setFormError] = useState("");
  const [copiedId, setCopiedId] = useState("");

  const loadRobinStatus = useCallback(async () => {
    setCheckingApi(true);
    try {
      const res = await fetch("/api/robin/status", { cache: "no-store" });
      const data = await res.json();
      setRobinStatus(data);
    } catch {
      setRobinStatus({ connected: false, error: "Network error reaching UIM API." });
    } finally {
      setCheckingApi(false);
    }
  }, []);

  const loadSubmissions = useCallback(async () => {
    setLoadingSubmissions(true);
    try {
      const res = await fetch("/api/internships", { cache: "no-store" });
      const data = await res.json();
      setSubmissions(Array.isArray(data.submissions) ? data.submissions : []);
    } catch {
      setSubmissions([]);
    } finally {
      setLoadingSubmissions(false);
    }
  }, []);

  useEffect(() => {
    let active = true;

    async function initData() {
      try {
        const [statusRes, subRes] = await Promise.all([
          fetch("/api/robin/status", { cache: "no-store" }),
          fetch("/api/internships", { cache: "no-store" }),
        ]);

        const statusData = await statusRes.json().catch(() => ({
          connected: false,
          error: "Invalid response from UIM API.",
        }));
        const subData = await subRes.json().catch(() => ({ submissions: [] }));

        if (!active) return;
        setRobinStatus(statusData);
        setSubmissions(Array.isArray(subData.submissions) ? subData.submissions : []);
      } catch {
        if (!active) return;
        setRobinStatus({ connected: false, error: "Network error reaching UIM API." });
        setSubmissions([]);
      } finally {
        if (active) {
          setCheckingApi(false);
          setLoadingSubmissions(false);
        }
      }
    }

    void initData();

    return () => {
      active = false;
    };
  }, []);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    setPdfFile(file);
    if (file) {
      const hash = await computeFileSha256(file);
      setComputedHash(hash);
    } else {
      setComputedHash("");
    }
  };

  const handleSubmitInternship = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");
    setLatestResult(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/internships", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId,
          studentName,
          degreeProgram,
          companyName,
          internshipRole,
          durationMonths,
          letterId,
          pdfHash: computedHash || undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Verification request failed.");
      }

      setLatestResult(data.submission);
      setStudentId("");
      setStudentName("");
      setCompanyName("");
      setInternshipRole("");
      setLetterId("");
      setPdfFile(null);
      setComputedHash("");
      await loadSubmissions();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to verify internship letter.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleReverify = async (id: string) => {
    setReverifyingId(id);
    try {
      const res = await fetch(`/api/internships/${id}/reverify`, { method: "POST" });
      const data = await res.json();
      if (res.ok && data.submission) {
        setSubmissions((prev) =>
          prev.map((item) => (item.id === id ? data.submission : item))
        );
      }
    } finally {
      setReverifyingId(null);
    }
  };

  const handleCopyAndUseLetter = (id: string, empName?: string, role?: string | null) => {
    navigator.clipboard?.writeText(id);
    setCopiedId(id);
    setLetterId(id);
    if (empName && !studentName) setStudentName(empName);
    if (role && !internshipRole) setInternshipRole(role);
    if (robinStatus?.company?.name && !companyName) {
      setCompanyName(robinStatus.company.name);
    }
    setTimeout(() => setCopiedId(""), 2000);
  };

  const renderStatusBadge = (status: VerifyStatus) => {
    switch (status) {
      case "valid":
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800 border border-emerald-300">
            <span className="h-2 w-2 rounded-full bg-emerald-600" />
            Verified on Cardano
          </span>
        );
      case "revoked":
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-red-100 px-3 py-1 text-xs font-semibold text-red-800 border border-red-300">
            <span className="h-2 w-2 rounded-full bg-red-600" />
            Revoked by Company
          </span>
        );
      case "tampered":
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-orange-100 px-3 py-1 text-xs font-semibold text-orange-800 border border-orange-300">
            <span className="h-2 w-2 rounded-full bg-orange-600" />
            Tampered / Hash Mismatch
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-200 px-3 py-1 text-xs font-semibold text-slate-700 border border-slate-300">
            <span className="h-2 w-2 rounded-full bg-slate-500" />
            Not Found on Robin
          </span>
        );
    }
  };

  const validCount = submissions.filter((s) => s.verificationStatus === "valid").length;
  const flaggedCount = submissions.filter((s) => s.verificationStatus !== "valid").length;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Header */}
      <header className="bg-slate-900 text-white border-b border-slate-800">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-bold tracking-wider uppercase">
                UIM System
              </span>
              <span className="text-xs text-slate-400">
                Powered by Robin Verifiable Credentials API v1
              </span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight mt-1.5">
              University Internship Management Portal
            </h1>
            <p className="text-xs sm:text-sm text-slate-400">
              Automated internship completion &amp; blockchain service letter verification
            </p>
          </div>

          {/* Live Robin API Connection Pill */}
          <div className="flex items-center gap-3 bg-slate-800/90 border border-slate-700 rounded-xl px-4 py-2.5">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold">
                <span
                  className={`h-2.5 w-2.5 rounded-full ${
                    checkingApi
                      ? "bg-amber-400 animate-pulse"
                      : robinStatus?.connected
                      ? "bg-emerald-400"
                      : "bg-red-500"
                  }`}
                />
                <span>
                  {checkingApi
                    ? "Connecting to Robin API..."
                    : robinStatus?.connected
                    ? `Robin API Connected (${robinStatus.company?.name})`
                    : "Robin API Disconnected"}
                </span>
              </div>
              <p className="text-[11px] text-slate-400 mt-0.5">
                {robinStatus?.connected
                  ? `Key: ${robinStatus.key?.name} • Scopes: ${robinStatus.key?.scopes.join(", ")}`
                  : robinStatus?.error || "Check ROBIN_API_KEY in .env.local"}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void loadRobinStatus()}
              className="text-xs bg-slate-700 hover:bg-slate-600 px-2.5 py-1.5 rounded-lg font-medium"
            >
              Ping
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex gap-2 overflow-x-auto pb-0">
          {[
            { id: "submit", label: "1. Student Internship Submission" },
            {
              id: "dashboard",
              label: `2. Coordinator Verification Dashboard (${submissions.length})`,
            },
            { id: "api-inspector", label: "3. Robin API Live Inspector" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as typeof activeTab)}
              className={`px-4 py-3 text-sm font-medium border-b-2 whitespace-nowrap transition-colors ${
                activeTab === tab.id
                  ? "border-indigo-400 text-white bg-slate-800/50 rounded-t-lg"
                  : "border-transparent text-slate-400 hover:text-slate-200"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        {/* TAB 1: STUDENT INTERNSHIP SUBMISSION */}
        {activeTab === "submit" && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-5">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Submit Completed Internship Service Letter
                </h2>
                <p className="text-sm text-slate-500 mt-1">
                  Enter your internship details and the Robin Service Letter ID (or upload the issued PDF). UIM automatically verifies authenticity against Robin&apos;s Cardano registry.
                </p>
              </div>

              {formError && (
                <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
                  {formError}
                </div>
              )}

              <form onSubmit={handleSubmitInternship} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold uppercase text-slate-600">
                      Student Registration ID *
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. UWU/ICT/22/045"
                      value={studentId}
                      onChange={(e) => setStudentId(e.target.value)}
                      required
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold uppercase text-slate-600">
                      Student Full Name *
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Thaksala Madhuwantha"
                      value={studentName}
                      onChange={(e) => setStudentName(e.target.value)}
                      required
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold uppercase text-slate-600">
                      Degree Program *
                    </label>
                    <input
                      type="text"
                      value={degreeProgram}
                      onChange={(e) => setDegreeProgram(e.target.value)}
                      required
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold uppercase text-slate-600">
                      Duration (Months) *
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={24}
                      value={durationMonths}
                      onChange={(e) => setDurationMonths(Number(e.target.value))}
                      required
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold uppercase text-slate-600">
                      Host Company Name *
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Areca Fountain (Pvt) Ltd"
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      required
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold uppercase text-slate-600">
                      Internship Role / Designation *
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Software Engineering Intern"
                      value={internshipRole}
                      onChange={(e) => setInternshipRole(e.target.value)}
                      required
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-100 space-y-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold uppercase text-indigo-700">
                      Robin Service Letter ID (UUID) *
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. 550e8400-e29b-41d4-a716-446655440000"
                      value={letterId}
                      onChange={(e) => setLetterId(e.target.value)}
                      className="w-full rounded-xl border border-indigo-200 bg-indigo-50/30 px-3.5 py-2.5 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                    <p className="text-xs text-slate-500">
                      Sent to <code className="bg-slate-100 px-1 rounded">POST /api/v1/verify</code> on the Robin platform.
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold uppercase text-slate-600">
                      Upload Service Letter PDF (Optional — Enables SHA-256 Tamper Check)
                    </label>
                    <input
                      type="file"
                      accept=".pdf"
                      onChange={handleFileChange}
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm bg-white"
                    />
                    {pdfFile && computedHash && (
                      <div className="rounded-lg bg-slate-100 p-2.5 text-xs font-mono break-all text-slate-700">
                        SHA-256: {computedHash}
                      </div>
                    )}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full sm:w-auto rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 px-6 py-3 text-sm font-semibold text-white shadow-xs transition-colors"
                >
                  {submitting
                    ? "Verifying via Robin API..."
                    : "Verify with Robin & Submit Internship"}
                </button>
              </form>
            </div>

            {/* Right Column: Live Verification Result & Quick Pick Letters */}
            <div className="space-y-5">
              {latestResult && (
                <div
                  className={`rounded-2xl border p-5 shadow-xs space-y-3 ${
                    latestResult.verificationStatus === "valid"
                      ? "bg-emerald-50 border-emerald-300"
                      : "bg-red-50 border-red-300"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
                      Robin API Response
                    </span>
                    {renderStatusBadge(latestResult.verificationStatus)}
                  </div>
                  <p className="text-sm font-medium text-slate-900">
                    {latestResult.verificationMessage}
                  </p>
                  {latestResult.robinVerifiedCompany && (
                    <div className="bg-white/80 rounded-xl p-3 text-xs space-y-1 border">
                      <div>
                        <span className="text-slate-500">Issued By:</span>{" "}
                        <strong>{latestResult.robinVerifiedCompany}</strong>
                      </div>
                      {latestResult.cardanoTxHash && (
                        <div className="font-mono break-all text-[11px] text-slate-600">
                          Tx: {latestResult.cardanoTxHash}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-3">
                <h3 className="text-sm font-bold text-slate-900">
                  Quick-Fill from Robin API
                </h3>
                <p className="text-xs text-slate-500">
                  Letters fetched live via <code className="bg-slate-100 px-1 rounded">GET /api/v1/letters</code>. Click one to auto-fill the form for testing:
                </p>

                {robinStatus?.recentLetters && robinStatus.recentLetters.length > 0 ? (
                  <div className="space-y-2 max-h-80 overflow-y-auto">
                    {robinStatus.recentLetters.map((item) => (
                      <div
                        key={item.id}
                        className="rounded-xl border border-slate-200 p-3 hover:border-indigo-300 transition-colors space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-900 truncate">
                            {item.employeeName || "Unnamed Recipient"}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              handleCopyAndUseLetter(item.id, item.employeeName, item.position)
                            }
                            className="text-[11px] font-semibold bg-indigo-50 text-indigo-700 hover:bg-indigo-100 px-2.5 py-1 rounded-lg shrink-0"
                          >
                            {copiedId === item.id ? "Filled ✓" : "Use ID"}
                          </button>
                        </div>
                        {item.position && (
                          <div className="text-xs text-slate-600">{item.position}</div>
                        )}
                        <div className="font-mono text-[11px] text-slate-400 truncate">
                          {item.id}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-xl bg-slate-50 border border-dashed border-slate-300 p-4 text-xs text-slate-500">
                    No letters returned yet. Issue a letter in Robin or paste any Robin Letter UUID directly into the form.
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: COORDINATOR DASHBOARD */}
        {activeTab === "dashboard" && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-white rounded-2xl border p-5 shadow-2xs">
                <p className="text-xs font-semibold uppercase text-slate-500">
                  Total Submissions
                </p>
                <p className="text-3xl font-bold text-slate-900 mt-1">{submissions.length}</p>
              </div>
              <div className="bg-white rounded-2xl border p-5 shadow-2xs">
                <p className="text-xs font-semibold uppercase text-emerald-600">
                  Blockchain Verified
                </p>
                <p className="text-3xl font-bold text-emerald-700 mt-1">{validCount}</p>
              </div>
              <div className="bg-white rounded-2xl border p-5 shadow-2xs">
                <p className="text-xs font-semibold uppercase text-red-600">
                  Flagged / Revoked / Invalid
                </p>
                <p className="text-3xl font-bold text-red-700 mt-1">{flaggedCount}</p>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="px-6 py-4 border-b flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Student Internship Verification Registry
                  </h2>
                  <p className="text-xs text-slate-500">
                    Click &ldquo;Re-Verify&rdquo; on any row to query Robin&apos;s live Cardano state for revocations.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void loadSubmissions()}
                  className="text-xs font-semibold border rounded-lg px-3 py-1.5 hover:bg-slate-50"
                >
                  Refresh List
                </button>
              </div>

              {loadingSubmissions ? (
                <div className="p-8 text-center text-sm text-slate-500">
                  Loading internship records...
                </div>
              ) : submissions.length === 0 ? (
                <div className="p-10 text-center text-sm text-slate-500">
                  No student submissions yet. Go to Tab 1 to submit and verify an internship letter.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm border-collapse">
                    <thead>
                      <tr className="bg-slate-100/80 border-b text-xs uppercase text-slate-600">
                        <th className="py-3 px-4 font-semibold">Student</th>
                        <th className="py-3 px-4 font-semibold">Company &amp; Role</th>
                        <th className="py-3 px-4 font-semibold">Robin Letter ID</th>
                        <th className="py-3 px-4 font-semibold">Verification Status</th>
                        <th className="py-3 px-4 font-semibold text-right">Live Check</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {submissions.map((sub) => (
                        <tr key={sub.id} className="hover:bg-slate-50">
                          <td className="py-3.5 px-4">
                            <div className="font-semibold text-slate-900">{sub.studentName}</div>
                            <div className="text-xs text-slate-500">
                              {sub.studentId} • {sub.degreeProgram}
                            </div>
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="font-medium text-slate-900">
                              {sub.robinVerifiedCompany || sub.companyName}
                            </div>
                            <div className="text-xs text-slate-500">
                              {sub.internshipRole} ({sub.durationMonths} mos)
                            </div>
                          </td>
                          <td className="py-3.5 px-4 font-mono text-xs text-slate-600">
                            <div>{sub.letterId || "Hash-only check"}</div>
                            {sub.cardanoTxHash && (
                              <div className="text-[11px] text-indigo-600 truncate max-w-[180px]">
                                Tx: {sub.cardanoTxHash}
                              </div>
                            )}
                          </td>
                          <td className="py-3.5 px-4 space-y-1">
                            {renderStatusBadge(sub.verificationStatus)}
                            <p className="text-[11px] text-slate-500 max-w-xs">
                              {sub.verificationMessage}
                            </p>
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            <button
                              type="button"
                              disabled={reverifyingId === sub.id}
                              onClick={() => void handleReverify(sub.id)}
                              className="rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 px-3 py-1.5 text-xs font-semibold disabled:opacity-50"
                            >
                              {reverifyingId === sub.id ? "Checking..." : "Re-Verify"}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 3: ROBIN API LIVE INSPECTOR */}
        {activeTab === "api-inspector" && (
          <div className="space-y-6">
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    Robin Public REST API Integration Details
                  </h2>
                  <p className="text-sm text-slate-500">
                    Live response payload from <code className="bg-slate-100 px-1.5 py-0.5 rounded">GET /api/v1/me</code> and <code className="bg-slate-100 px-1.5 py-0.5 rounded">GET /api/v1/letters</code>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void loadRobinStatus()}
                  className="rounded-xl bg-slate-900 text-white px-4 py-2 text-xs font-semibold hover:bg-slate-800"
                >
                  Re-Test Connection
                </button>
              </div>

              <pre className="bg-slate-950 text-emerald-400 rounded-xl p-4 text-xs overflow-x-auto leading-relaxed">
                {JSON.stringify(robinStatus, null, 2)}
              </pre>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}