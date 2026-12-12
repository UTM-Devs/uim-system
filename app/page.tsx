"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import type { User } from "@supabase/supabase-js";
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Award,
  Building2,
  CheckCircle2,
  ChevronRight,
  Code2,
  ExternalLink,
  FileCheck2,
  FileText,
  GraduationCap,
  KeyRound,
  LayoutDashboard,
  LogOut,
  RefreshCw,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  XCircle,
} from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

type VerifyStatus = "valid" | "revoked" | "tampered" | "not_found" | "error";

interface UniversityProfileDto {
  userId: string;
  email: string;
  universityName: string;
  hasApiKey: boolean;
  maskedApiKey: string;
  robinCompanyName?: string | null;
}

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
  needsApiKey?: boolean;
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

async function extractLetterUuidFromPdf(file: File): Promise<string | null> {
  const uuidRegex = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i;

  const nameMatch = file.name.match(uuidRegex);
  if (nameMatch) return nameMatch[0].toLowerCase();

  try {
    const buffer = await file.arrayBuffer();
    const text = new TextDecoder("latin1").decode(buffer);
    const bodyMatch = text.match(uuidRegex);
    if (bodyMatch) return bodyMatch[0].toLowerCase();
  } catch {
    // Ignore decode errors
  }

  return null;
}

const SPRING_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];
const ROBIN_APP_URL = "https://robin-weld-nine.vercel.app";

export default function UIMPortalPage() {
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);

  // Auth & University Onboarding States
  const [authLoading, setAuthLoading] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState("");

  const [profile, setProfile] = useState<UniversityProfileDto | null>(null);
  const [universityNameInput, setUniversityNameInput] = useState("");
  const [robinApiKeyInput, setRobinApiKeyInput] = useState("");
  const [savingApiKey, setSavingApiKey] = useState(false);
  const [apiSetupError, setApiSetupError] = useState("");
  const [apiSetupSuccess, setApiSetupSuccess] = useState("");
  const [showKeyEditor, setShowKeyEditor] = useState(false);

  // Portal Navigation Tabs
  const [activeTab, setActiveTab] = useState<"submit" | "dashboard" | "api-inspector">("submit");

  // Robin API Connection Status
  const [robinStatus, setRobinStatus] = useState<RobinStatusData | null>(null);
  const [checkingApi, setCheckingApi] = useState(false);

  // Submissions List
  const [submissions, setSubmissions] = useState<InternshipSubmission[]>([]);
  const [loadingSubmissions, setLoadingSubmissions] = useState(false);
  const [reverifyingId, setReverifyingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [clearingAll, setClearingAll] = useState(false);

  // Student Submission Form States
  const [studentId, setStudentId] = useState("");
  const [studentName, setStudentName] = useState("");
  const [degreeProgram, setDegreeProgram] = useState("BICT (Hons)");
  const [companyName, setCompanyName] = useState("");
  const [internshipRole, setInternshipRole] = useState("");
  const [durationMonths, setDurationMonths] = useState(6);
  const [letterId, setLetterId] = useState("");
  const [autoDetectedSource, setAutoDetectedSource] = useState<"uuid" | "hash" | null>(null);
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

  const hydrateUniversityWorkspace = useCallback(async () => {
    setCheckingApi(true);
    setLoadingSubmissions(true);
    try {
      const settingsRes = await fetch("/api/university/settings", { cache: "no-store" });
      if (!settingsRes.ok) {
        setProfile(null);
        return;
      }

      const settingsData = await settingsRes.json();
      const loadedProfile: UniversityProfileDto = settingsData.profile;
      setProfile(loadedProfile);
      if (loadedProfile.universityName) {
        setUniversityNameInput(loadedProfile.universityName);
      }

      if (!loadedProfile.hasApiKey) {
        setRobinStatus({
          connected: false,
          needsApiKey: true,
          error: "Please connect your University Robin API Key to begin.",
        });
        setSubmissions([]);
        return;
      }

      const [statusRes, subRes] = await Promise.all([
        fetch("/api/robin/status", { cache: "no-store" }),
        fetch("/api/internships", { cache: "no-store" }),
      ]);

      const statusData = await statusRes.json().catch(() => ({
        connected: false,
        error: "Invalid response from UIM API.",
      }));
      const subData = await subRes.json().catch(() => ({ submissions: [] }));

      setRobinStatus(statusData);
      setSubmissions(Array.isArray(subData.submissions) ? subData.submissions : []);
    } finally {
      setCheckingApi(false);
      setLoadingSubmissions(false);
    }
  }, []);

  useEffect(() => {
    let active = true;

    async function checkSession() {
      try {
        const {
          data: { user: currentUser },
        } = await supabase.auth.getUser();

        if (!active) return;
        setUser(currentUser);

        if (currentUser) {
          await hydrateUniversityWorkspace();
        }
      } finally {
        if (active) {
          setAuthLoading(false);
        }
      }
    }

    void checkSession();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      const nextUser = session?.user ?? null;
      setUser(nextUser);
      if (nextUser) {
        void hydrateUniversityWorkspace();
      } else {
        setProfile(null);
        setRobinStatus(null);
        setSubmissions([]);
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [supabase, hydrateUniversityWorkspace]);

  const handleGoogleLogin = async () => {
    setAuthError("");
    setSigningIn(true);
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/auth/callback`,
        },
      });
      if (error) {
        throw error;
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "Failed to start Google sign-in.");
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    setUser(null);
    setProfile(null);
    setRobinStatus(null);
    setSubmissions([]);
    setShowKeyEditor(false);
  };

  const handleSaveUniversityApiKey = async (e: React.FormEvent) => {
    e.preventDefault();
    setApiSetupError("");
    setApiSetupSuccess("");
    setSavingApiKey(true);

    try {
      const res = await fetch("/api/university/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          universityName: universityNameInput,
          robinApiKey: robinApiKeyInput,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Invalid Robin API Key.");
      }

      setProfile(data.profile);
      setRobinApiKeyInput("");
      setApiSetupSuccess(`Connected to Robin as ${data.company?.name || "Verified Organization"}.`);
      setShowKeyEditor(false);
      await hydrateUniversityWorkspace();
    } catch (err) {
      setApiSetupError(
        err instanceof Error ? err.message : "Failed to verify and save Robin API Key."
      );
    } finally {
      setSavingApiKey(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    setPdfFile(file);
    setAutoDetectedSource(null);

    if (file) {
      const [hash, extractedUuid] = await Promise.all([
        computeFileSha256(file),
        extractLetterUuidFromPdf(file),
      ]);
      setComputedHash(hash);

      if (extractedUuid) {
        setLetterId(extractedUuid);
        setAutoDetectedSource("uuid");
      } else {
        setAutoDetectedSource("hash");
      }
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
      setAutoDetectedSource(null);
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

  const handleDeleteSubmission = async (id: string) => {
    setDeletingId(id);
    try {
      const res = await fetch(`/api/internships/${id}`, { method: "DELETE" });
      if (res.ok) {
        setSubmissions((prev) => prev.filter((item) => item.id !== id));
      }
    } finally {
      setDeletingId(null);
    }
  };

  const handleClearAll = async () => {
    if (submissions.length === 0) return;
    setClearingAll(true);
    try {
      const res = await fetch("/api/internships", { method: "DELETE" });
      if (res.ok) {
        setSubmissions([]);
      }
    } finally {
      setClearingAll(false);
    }
  };

  const handleCopyAndUseLetter = (id: string, empName?: string, role?: string | null) => {
    navigator.clipboard?.writeText(id);
    setCopiedId(id);
    setLetterId(id);
    setAutoDetectedSource(null);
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
          <span className="vf-shine inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-700 border border-emerald-400/40">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
            Verified on Cardano
          </span>
        );
      case "revoked":
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-red-500/15 px-3 py-1 text-xs font-semibold text-red-700 border border-red-400/40">
            <XCircle className="h-3.5 w-3.5 text-red-600" />
            Revoked by Company
          </span>
        );
      case "tampered":
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 px-3 py-1 text-xs font-semibold text-amber-800 border border-amber-400/40">
            <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
            Tampered / Hash Mismatch
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-200/80 px-3 py-1 text-xs font-semibold text-slate-700 border border-slate-300">
            <ShieldAlert className="h-3.5 w-3.5 text-slate-500" />
            Not Found on Robin
          </span>
        );
    }
  };

  // =========================================================================
  // VIEW 1: INITIAL AUTH CHECK SPINNER
  // =========================================================================
  if (authLoading) {
    return (
      <div className="min-h-screen robin-hero-bg flex items-center justify-center text-white">
        <div className="flex items-center gap-3 rounded-2xl bg-white/10 backdrop-blur-md border border-white/15 px-6 py-4">
          <RefreshCw className="h-5 w-5 text-[#38bdf8] animate-spin" />
          <span className="text-sm font-semibold">Initializing UIM University Portal...</span>
        </div>
      </div>
    );
  }

  // =========================================================================
  // VIEW 2: UNIVERSITY GOOGLE SIGN-IN / REGISTRATION GATE
  // =========================================================================
  if (!user) {
    return (
      <div className="min-h-screen robin-hero-bg relative overflow-hidden flex items-center justify-center px-4 py-12 text-white">
        <div className="robin-grid-overlay absolute inset-0 pointer-events-none opacity-60" />

        <motion.div
          initial={{ opacity: 0, y: 24, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.65, ease: SPRING_EASE }}
          className="relative z-10 w-full max-w-lg rounded-3xl bg-white text-[#0b1b3a] shadow-2xl border border-sky-200/40 p-8 sm:p-10 space-y-7"
        >
          <div className="space-y-3 text-center">
            <div className="inline-flex items-center justify-center">
              <span className="glow-badge rounded-full bg-[#0b1b3a] px-3.5 py-1 text-xs font-semibold tracking-wide text-sky-300 flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-[#38bdf8]" />
                UIM PORTAL • ROBIN CREDENTIAL GATEWAY
              </span>
            </div>

            <div className="mx-auto h-14 w-14 rounded-2xl bg-gradient-to-br from-[#0f3d8a] to-[#0088eb] text-white flex items-center justify-center shadow-lg shadow-sky-900/20">
              <GraduationCap className="h-7 w-7" />
            </div>

            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0b1b3a]">
              University Internship Management Portal
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              Sign in with your University Google Account to register your institution, connect your Robin API Key, and verify student internship service letters on Cardano.
            </p>
          </div>

          {authError && (
            <div className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-700 flex items-center gap-2">
              <XCircle className="h-4 w-4 shrink-0 text-red-600" />
              <span>{authError}</span>
            </div>
          )}

          <div className="space-y-4">
            <motion.button
              whileHover={{ scale: 1.015 }}
              whileTap={{ scale: 0.985 }}
              type="button"
              disabled={signingIn}
              onClick={() => void handleGoogleLogin()}
              className="vf-shine w-full flex items-center justify-center gap-3 rounded-2xl bg-[#0b1b3a] hover:bg-[#0f3d8a] text-white px-6 py-3.5 text-sm font-semibold shadow-lg transition-colors disabled:opacity-60"
            >
              <svg className="h-5 w-5" viewBox="0 0 24 24">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                />
              </svg>
              <span>{signingIn ? "Redirecting to Google..." : "Continue with Google"}</span>
            </motion.button>

            <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-4 space-y-2 text-xs text-slate-600">
              <div className="font-semibold text-[#0b1b3a]">How University Onboarding Works:</div>
              <ol className="list-decimal list-inside space-y-1">
                <li>Sign in with your University Google account.</li>
                <li>
                  Register your University on{" "}
                  <a
                    href={ROBIN_APP_URL}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[#0088eb] font-semibold hover:underline inline-flex items-center gap-0.5"
                  >
                    Robin System <ExternalLink className="h-3 w-3" />
                  </a>{" "}
                  and generate an API Key.
                </li>
                <li>Paste your Robin API Key inside UIM to activate verification.</li>
              </ol>
            </div>
          </div>
        </motion.div>
      </div>
    );
  }

  const validCount = submissions.filter((s) => s.verificationStatus === "valid").length;
  const flaggedCount = submissions.filter((s) => s.verificationStatus !== "valid").length;
  const needsApiSetup = !profile?.hasApiKey || showKeyEditor;

  const tabs = [
    {
      id: "submit" as const,
      label: "Student Submission",
      icon: GraduationCap,
    },
    {
      id: "dashboard" as const,
      label: `Coordinator Registry (${submissions.length})`,
      icon: LayoutDashboard,
    },
    {
      id: "api-inspector" as const,
      label: "Robin API Inspector",
      icon: Code2,
    },
  ];

  return (
    <div className="min-h-screen bg-[#f4f7fc] text-[#0b1b3a]">
      {/* Sticky Robin Brand Header */}
      <header className="sticky top-0 z-40 robin-hero-bg overflow-hidden text-white border-b border-sky-400/20 shadow-lg shadow-slate-950/15 backdrop-blur-md">
        <div className="robin-grid-overlay absolute inset-0 pointer-events-none opacity-60" />

        <div className="relative max-w-6xl mx-auto px-4 sm:px-6 py-4 space-y-3.5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            {/* University Title & Glowing Robin Badge */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, ease: SPRING_EASE }}
              className="space-y-1"
            >
              <div className="inline-flex flex-wrap items-center gap-2">
                <span className="glow-badge rounded-full bg-[#0b1b3a]/90 px-3 py-0.5 text-[11px] font-semibold tracking-wide text-sky-300 flex items-center gap-1.5">
                  <Sparkles className="h-3 w-3 text-[#38bdf8]" />
                  {profile?.universityName
                    ? `${profile.universityName.toUpperCase()} • UIM PORTAL`
                    : "UIM PORTAL • ROBIN API v1"}
                </span>
                <span className="text-[11px] text-sky-200/80">{user.email}</span>
              </div>

              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
                University Internship Management Portal
              </h1>
            </motion.div>

            {/* Right Controls: Robin API Status + API Key Settings + Sign Out */}
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.5, delay: 0.08, ease: SPRING_EASE }}
              className="flex flex-wrap items-center gap-2.5"
            >
              <div className="flex items-center gap-3 rounded-2xl bg-white/10 backdrop-blur-md border border-white/15 px-3.5 py-2 shadow-md">
                <span
                  className={`h-2.5 w-2.5 rounded-full ${
                    checkingApi
                      ? "bg-amber-400 animate-pulse"
                      : robinStatus?.connected
                      ? "bg-emerald-400 vf-halo"
                      : "bg-amber-400"
                  }`}
                />
                <div>
                  <div className="text-xs font-semibold text-white">
                    {checkingApi
                      ? "Checking Robin API..."
                      : robinStatus?.connected
                      ? `Robin Connected: ${robinStatus.company?.name}`
                      : "Robin API Key Required"}
                  </div>
                  <div className="text-[11px] text-sky-200/80 flex items-center gap-1">
                    <KeyRound className="h-3 w-3 text-sky-300" />
                    {profile?.hasApiKey
                      ? `${profile.maskedApiKey}`
                      : "Not configured yet"}
                  </div>
                </div>

                {profile?.hasApiKey && (
                  <button
                    type="button"
                    onClick={() => void loadRobinStatus()}
                    title="Ping Robin API"
                    className="rounded-lg bg-white/10 hover:bg-white/20 p-1.5 text-sky-200 transition-colors"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${checkingApi ? "animate-spin" : ""}`} />
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  setApiSetupError("");
                  setApiSetupSuccess("");
                  setShowKeyEditor((prev) => !prev);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0088eb] hover:bg-[#0077d4] text-white px-3.5 py-2.5 text-xs font-semibold shadow-sm transition-colors"
              >
                <Settings className="h-3.5 w-3.5" />
                {profile?.hasApiKey ? "API Key" : "Connect Key"}
              </button>

              <button
                type="button"
                onClick={() => void handleSignOut()}
                title="Sign out"
                className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-red-500/80 border border-white/15 text-white px-3 py-2.5 text-xs font-semibold transition-colors"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Sign Out</span>
              </button>
            </motion.div>
          </div>

          {/* Animated Pill Navigation Bar (Shown once API Key is configured) */}
          {profile?.hasApiKey && !showKeyEditor && (
            <nav className="flex flex-wrap gap-2">
              {tabs.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`relative px-4 py-2 rounded-full text-xs sm:text-sm font-semibold transition-colors flex items-center gap-2 ${
                      isActive ? "text-[#0f3d8a]" : "text-sky-100/80 hover:text-white"
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="uim-active-pill"
                        transition={{ type: "spring", stiffness: 380, damping: 30 }}
                        className="absolute inset-0 rounded-full bg-white shadow-md"
                      />
                    )}
                    <span className="relative z-10 flex items-center gap-2">
                      <Icon className="h-4 w-4" />
                      {tab.label}
                    </span>
                  </button>
                );
              })}
            </nav>
          )}
        </div>
      </header>

      {/* Main Content Area */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
        {/* =================================================================== */}
        {/* UNIVERSITY ROBIN API KEY ONBOARDING / SETTINGS CARD                 */}
        {/* =================================================================== */}
        {needsApiSetup ? (
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: SPRING_EASE }}
            className="max-w-2xl mx-auto bg-white rounded-3xl border border-slate-200/90 shadow-sm p-6 sm:p-8 space-y-6"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#0088eb]">
                  <KeyRound className="h-3.5 w-3.5" />
                  University Robin Integration Setup
                </span>
                <h2 className="text-xl font-bold text-[#0b1b3a]">
                  Connect Your University to Robin System
                </h2>
                <p className="text-sm text-slate-500">
                  Register your university on Robin, generate an API Key from{" "}
                  <code className="bg-slate-100 px-1.5 py-0.5 rounded text-[#0f3d8a]">
                    /dashboard/api
                  </code>
                  , and paste it below to unlock internship verification.
                </p>
              </div>

              {profile?.hasApiKey && (
                <button
                  type="button"
                  onClick={() => setShowKeyEditor(false)}
                  className="text-xs font-semibold text-slate-500 hover:text-slate-800 px-3 py-1.5 rounded-full border"
                >
                  Cancel
                </button>
              )}
            </div>

            <div className="rounded-2xl bg-sky-50/80 border border-sky-200/80 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs text-[#0b1b3a] space-y-0.5">
                <div className="font-bold">Don&apos;t have a Robin API Key yet?</div>
                <div className="text-slate-600">
                  Register your university on Robin and generate a key with{" "}
                  <code>letters:read</code> scope.
                </div>
              </div>
              <a
                href={`${ROBIN_APP_URL}/dashboard/api`}
                target="_blank"
                rel="noreferrer"
                className="shrink-0 inline-flex items-center gap-1.5 rounded-full bg-[#0f3d8a] hover:bg-[#0088eb] text-white px-4 py-2 text-xs font-semibold transition-colors"
              >
                Open Robin Portal
                <ArrowUpRight className="h-3.5 w-3.5" />
              </a>
            </div>

            {apiSetupError && (
              <div className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700 flex items-center gap-2">
                <XCircle className="h-4 w-4 shrink-0 text-red-600" />
                <span>{apiSetupError}</span>
              </div>
            )}

            {apiSetupSuccess && (
              <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-700 flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                <span>{apiSetupSuccess}</span>
              </div>
            )}

            <form onSubmit={handleSaveUniversityApiKey} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                  University / Institution Name *
                </label>
                <input
                  type="text"
                  placeholder="e.g. Uva Wellassa University of Sri Lanka"
                  value={universityNameInput}
                  onChange={(e) => setUniversityNameInput(e.target.value)}
                  required
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0088eb] transition-all"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold uppercase tracking-wide text-[#0f3d8a]">
                  Robin API Key *
                </label>
                <input
                  type="password"
                  placeholder="rbn_live_..."
                  value={robinApiKeyInput}
                  onChange={(e) => setRobinApiKeyInput(e.target.value)}
                  required
                  className="w-full rounded-xl border border-sky-200 bg-sky-50/40 px-3.5 py-2.5 font-mono text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0088eb] transition-all"
                />
                {profile?.hasApiKey && (
                  <p className="text-xs text-slate-500">
                    Current saved key: <code>{profile.maskedApiKey}</code> ({profile.robinCompanyName})
                  </p>
                )}
              </div>

              <motion.button
                whileHover={{ scale: 1.015 }}
                whileTap={{ scale: 0.985 }}
                type="submit"
                disabled={savingApiKey}
                className="vf-shine w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#0f3d8a] to-[#0088eb] hover:from-[#0c3273] hover:to-[#0077d4] disabled:opacity-50 px-7 py-3 text-sm font-semibold text-white shadow-md transition-all"
              >
                <ShieldCheck className="h-4 w-4" />
                {savingApiKey ? "Validating Key with Robin..." : "Verify & Save API Key"}
              </motion.button>
            </form>
          </motion.div>
        ) : (
          <AnimatePresence mode="wait">
            {/* TAB 1: STUDENT INTERNSHIP SUBMISSION */}
            {activeTab === "submit" && (
              <motion.div
                key="tab-submit"
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.45, ease: SPRING_EASE }}
                className="grid grid-cols-1 lg:grid-cols-3 gap-6"
              >
                {/* Form Card with Scanning Beam Overlay while Verifying */}
                <div className="lg:col-span-2 relative overflow-hidden bg-white rounded-3xl border border-slate-200/90 shadow-sm p-6 sm:p-8 space-y-6">
                  {submitting && (
                    <div className="robin-grid-overlay absolute inset-0 z-20 bg-white/80 backdrop-blur-[2px] flex flex-col items-center justify-center">
                      <div className="vf-beam" />
                      <div className="relative z-10 rounded-2xl bg-[#0b1b3a] text-white px-6 py-4 shadow-xl border border-sky-400/30 flex items-center gap-3">
                        <RefreshCw className="h-5 w-5 text-[#38bdf8] animate-spin" />
                        <div>
                          <p className="text-sm font-semibold">
                            Verifying Credential on Robin &amp; Cardano...
                          </p>
                          <p className="text-xs text-sky-300">Querying POST /api/v1/verify</p>
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#0088eb]">
                        <FileCheck2 className="h-3.5 w-3.5" />
                        Step 1 • Credential Verification
                      </span>
                      <h2 className="text-xl font-bold text-[#0b1b3a] mt-1">
                        Submit Completed Internship Service Letter
                      </h2>
                      <p className="text-sm text-slate-500 mt-1">
                        Upload your Robin Service Letter PDF (auto-extracts ID &amp; SHA-256 hash) or enter the Letter UUID directly.
                      </p>
                    </div>
                  </div>

                  {formError && (
                    <motion.div
                      initial={{ opacity: 0, y: -8 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700 flex items-center gap-2.5"
                    >
                      <XCircle className="h-4 w-4 shrink-0 text-red-600" />
                      <span>{formError}</span>
                    </motion.div>
                  )}

                  <form onSubmit={handleSubmitInternship} className="space-y-5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                          Student Registration ID *
                        </label>
                        <input
                          type="text"
                          placeholder="e.g. UWU/ICT/22/045"
                          value={studentId}
                          onChange={(e) => setStudentId(e.target.value)}
                          required
                          className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0088eb] focus:border-transparent transition-all"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                          Student Full Name *
                        </label>
                        <input
                          type="text"
                          placeholder="e.g. Thaksala Madhuwantha"
                          value={studentName}
                          onChange={(e) => setStudentName(e.target.value)}
                          required
                          className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0088eb] focus:border-transparent transition-all"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                          Degree Program *
                        </label>
                        <input
                          type="text"
                          value={degreeProgram}
                          onChange={(e) => setDegreeProgram(e.target.value)}
                          required
                          className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0088eb] focus:border-transparent transition-all"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                          Duration (Months) *
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={24}
                          value={durationMonths}
                          onChange={(e) => setDurationMonths(Number(e.target.value))}
                          required
                          className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0088eb] focus:border-transparent transition-all"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                          Host Company Name *
                        </label>
                        <input
                          type="text"
                          placeholder="e.g. Areca Fountain (Pvt) Ltd"
                          value={companyName}
                          onChange={(e) => setCompanyName(e.target.value)}
                          required
                          className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0088eb] focus:border-transparent transition-all"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                          Internship Role / Designation *
                        </label>
                        <input
                          type="text"
                          placeholder="e.g. Software Engineering Intern"
                          value={internshipRole}
                          onChange={(e) => setInternshipRole(e.target.value)}
                          required
                          className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0088eb] focus:border-transparent transition-all"
                        />
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-100 space-y-4">
                      <div className="space-y-1.5">
                        <label className="text-xs font-semibold uppercase tracking-wide text-[#0f3d8a]">
                          1. Upload Service Letter PDF (Auto-Detects Letter ID &amp; SHA-256 Hash)
                        </label>
                        <label className="flex items-center justify-between gap-3 rounded-xl border border-dashed border-sky-300 hover:border-[#0088eb] bg-sky-50/40 hover:bg-sky-50/80 px-4 py-3 cursor-pointer transition-colors">
                          <div className="flex items-center gap-2.5 text-sm text-slate-700">
                            <Upload className="h-4 w-4 text-[#0088eb]" />
                            <span>
                              {pdfFile ? pdfFile.name : "Choose Robin Service Letter PDF..."}
                            </span>
                          </div>
                          <span className="text-xs font-semibold text-[#0088eb]">Browse</span>
                          <input
                            type="file"
                            accept=".pdf"
                            onChange={handleFileChange}
                            className="hidden"
                          />
                        </label>
                        {pdfFile && computedHash && (
                          <div className="rounded-xl bg-[#0b1b3a] text-sky-300 p-3 text-[11px] font-mono break-all space-y-1">
                            <div>SHA-256: {computedHash}</div>
                            {autoDetectedSource === "uuid" && (
                              <div className="text-emerald-400 font-sans font-semibold">
                                Letter UUID automatically extracted from PDF.
                              </div>
                            )}
                            {autoDetectedSource === "hash" && (
                              <div className="text-sky-200 font-sans">
                                PDF SHA-256 hash ready — Robin will verify directly by file hash.
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <label className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                            2. Robin Service Letter ID (UUID){" "}
                            {computedHash ? "(Optional when PDF uploaded)" : "*"}
                          </label>
                          {autoDetectedSource === "uuid" && (
                            <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                              Auto-Assigned from PDF
                            </span>
                          )}
                        </div>
                        <input
                          type="text"
                          placeholder={
                            computedHash
                              ? "Auto-verifying via PDF SHA-256 hash (or paste UUID)..."
                              : "e.g. 64f7653d-3054-458f-acd1-77cca399deee"
                          }
                          value={letterId}
                          onChange={(e) => {
                            setLetterId(e.target.value);
                            setAutoDetectedSource(null);
                          }}
                          className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 font-mono text-sm text-[#0b1b3a] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0088eb] transition-all"
                        />
                      </div>
                    </div>

                    <motion.button
                      whileHover={{ scale: 1.015 }}
                      whileTap={{ scale: 0.985 }}
                      type="submit"
                      disabled={submitting}
                      className="vf-shine w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#0f3d8a] to-[#0088eb] hover:from-[#0c3273] hover:to-[#0077d4] disabled:opacity-50 px-7 py-3 text-sm font-semibold text-white shadow-md shadow-sky-900/15 transition-all"
                    >
                      <ShieldCheck className="h-4 w-4" />
                      {submitting
                        ? "Verifying via Robin API..."
                        : "Verify with Robin & Submit"}
                      <ChevronRight className="h-4 w-4" />
                    </motion.button>
                  </form>
                </div>

                {/* Right Column: Robin Stamp Result & Quick-Fill Drawer */}
                <div className="space-y-5">
                  <AnimatePresence>
                    {latestResult && (
                      <motion.div
                        initial={{ opacity: 0, scale: 0.95, y: 12 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.95 }}
                        transition={{ duration: 0.45, ease: SPRING_EASE }}
                        className={`relative overflow-hidden rounded-3xl border p-5 shadow-sm space-y-3.5 ${
                          latestResult.verificationStatus === "valid"
                            ? "bg-emerald-50/90 border-emerald-300 vf-card-glow"
                            : "bg-red-50/90 border-red-300"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                            Robin API Verification
                          </span>
                          {renderStatusBadge(latestResult.verificationStatus)}
                        </div>

                        <div className="flex items-center justify-between gap-3 pt-1">
                          <p className="text-sm font-medium text-slate-800 leading-snug">
                            {latestResult.verificationMessage}
                          </p>
                          <div
                            className={`vf-stamp shrink-0 rounded-xl border-2 px-2.5 py-1 text-[10px] font-black uppercase tracking-widest ${
                              latestResult.verificationStatus === "valid"
                                ? "border-emerald-600 text-emerald-700 bg-white/80"
                                : "border-red-600 text-red-700 bg-white/80"
                            }`}
                          >
                            {latestResult.verificationStatus === "valid"
                              ? "AUTHENTIC"
                              : latestResult.verificationStatus.toUpperCase()}
                          </div>
                        </div>

                        {latestResult.robinVerifiedCompany && (
                          <div className="bg-white/90 rounded-2xl p-3.5 text-xs space-y-1.5 border border-slate-200/80">
                            <div className="flex items-center gap-1.5 text-slate-700">
                              <Building2 className="h-3.5 w-3.5 text-[#0088eb]" />
                              <span>Issued By:</span>
                              <strong className="text-[#0b1b3a]">
                                {latestResult.robinVerifiedCompany}
                              </strong>
                            </div>
                            {latestResult.cardanoTxHash && (
                              <div className="font-mono break-all text-[11px] text-[#0f3d8a] bg-sky-50 rounded-lg p-2">
                                Tx: {latestResult.cardanoTxHash}
                              </div>
                            )}
                          </div>
                        )}
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {/* Quick-Fill Card */}
                  <div className="bg-white rounded-3xl border border-slate-200/90 shadow-sm p-5 space-y-3.5">
                    <div className="flex items-center gap-2">
                      <div className="h-8 w-8 rounded-xl bg-sky-50 text-[#0088eb] flex items-center justify-center">
                        <FileText className="h-4 w-4" />
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-[#0b1b3a]">
                          Quick-Fill from Robin API
                        </h3>
                        <p className="text-[11px] text-slate-500">
                          Live feed from <code>GET /api/v1/letters</code>
                        </p>
                      </div>
                    </div>

                    {robinStatus?.recentLetters && robinStatus.recentLetters.length > 0 ? (
                      <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                        {robinStatus.recentLetters.map((item, idx) => (
                          <motion.div
                            key={item.id}
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: idx * 0.05, ease: SPRING_EASE }}
                            className="group rounded-2xl border border-slate-200/90 p-3.5 hover:border-[#0088eb] hover:bg-sky-50/30 transition-all space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-bold text-[#0b1b3a] truncate">
                                {item.employeeName || "Unnamed Recipient"}
                              </span>
                              <motion.button
                                whileHover={{ scale: 1.05 }}
                                whileTap={{ scale: 0.95 }}
                                type="button"
                                onClick={() =>
                                  handleCopyAndUseLetter(item.id, item.employeeName, item.position)
                                }
                                className="text-[11px] font-semibold bg-[#0f3d8a] text-white hover:bg-[#0088eb] px-3 py-1 rounded-full shrink-0 transition-colors"
                              >
                                {copiedId === item.id ? "Filled" : "Use ID"}
                              </motion.button>
                            </div>
                            {item.position && (
                              <div className="text-xs text-slate-600">{item.position}</div>
                            )}
                            <div className="font-mono text-[11px] text-slate-400 truncate">
                              {item.id}
                            </div>
                          </motion.div>
                        ))}
                      </div>
                    ) : (
                      <div className="rounded-2xl bg-slate-50 border border-dashed border-slate-300 p-4 text-xs text-slate-500">
                        No letters returned for this key yet. Upload any student&apos;s Robin PDF or paste a Letter UUID directly into the form.
                      </div>
                    )}
                  </div>
                </div>
              </motion.div>
            )}

            {/* TAB 2: COORDINATOR DASHBOARD */}
            {activeTab === "dashboard" && (
              <motion.div
                key="tab-dashboard"
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.45, ease: SPRING_EASE }}
                className="space-y-6"
              >
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-xs flex items-center justify-between">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Total Submissions
                      </p>
                      <p className="text-3xl font-bold text-[#0b1b3a] mt-1">
                        {submissions.length}
                      </p>
                    </div>
                    <div className="h-12 w-12 rounded-2xl bg-sky-50 text-[#0f3d8a] flex items-center justify-center">
                      <Award className="h-6 w-6" />
                    </div>
                  </div>

                  <div className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-xs flex items-center justify-between">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-emerald-600">
                        Cardano Verified
                      </p>
                      <p className="text-3xl font-bold text-emerald-700 mt-1">{validCount}</p>
                    </div>
                    <div className="h-12 w-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                      <CheckCircle2 className="h-6 w-6" />
                    </div>
                  </div>

                  <div className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-xs flex items-center justify-between">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-red-600">
                        Flagged / Revoked
                      </p>
                      <p className="text-3xl font-bold text-red-700 mt-1">{flaggedCount}</p>
                    </div>
                    <div className="h-12 w-12 rounded-2xl bg-red-50 text-red-600 flex items-center justify-center">
                      <ShieldAlert className="h-6 w-6" />
                    </div>
                  </div>
                </div>

                <div className="bg-white rounded-3xl border border-slate-200/90 shadow-sm overflow-hidden">
                  <div className="px-6 py-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h2 className="text-base font-bold text-[#0b1b3a]">
                        Student Internship Verification Registry
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Re-verify live Cardano state for revocations or remove entries from the registry.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {submissions.length > 0 && (
                        <motion.button
                          whileHover={{ scale: 1.03 }}
                          whileTap={{ scale: 0.97 }}
                          type="button"
                          disabled={clearingAll}
                          onClick={() => void handleClearAll()}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold border border-red-200 bg-red-50/70 text-red-700 hover:bg-red-600 hover:text-white rounded-full px-4 py-2 disabled:opacity-50 transition-colors"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          {clearingAll ? "Clearing..." : "Clear All"}
                        </motion.button>
                      )}
                      <motion.button
                        whileHover={{ scale: 1.03 }}
                        whileTap={{ scale: 0.97 }}
                        type="button"
                        onClick={() => void loadSubmissions()}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold border border-slate-200 rounded-full px-4 py-2 hover:bg-slate-50 transition-colors"
                      >
                        <RefreshCw className="h-3.5 w-3.5 text-[#0088eb]" />
                        Refresh List
                      </motion.button>
                    </div>
                  </div>

                  {loadingSubmissions ? (
                    <div className="p-10 text-center text-sm text-slate-500">
                      Loading internship records...
                    </div>
                  ) : submissions.length === 0 ? (
                    <div className="p-12 text-center text-sm text-slate-500">
                      No student submissions yet. Switch to Student Submission to verify an internship letter.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-sm border-collapse">
                        <thead>
                          <tr className="bg-slate-50/90 border-b border-slate-200/80 text-[11px] uppercase tracking-wider text-slate-500">
                            <th className="py-3.5 px-5 font-semibold">Student</th>
                            <th className="py-3.5 px-5 font-semibold">Company &amp; Role</th>
                            <th className="py-3.5 px-5 font-semibold">Robin Letter ID</th>
                            <th className="py-3.5 px-5 font-semibold">Verification Status</th>
                            <th className="py-3.5 px-5 font-semibold text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {submissions.map((sub, i) => (
                            <tr
                              key={sub.id}
                              style={{ "--i": i } as React.CSSProperties}
                              className="vf-row hover:bg-sky-50/30 transition-colors"
                            >
                              <td className="py-4 px-5">
                                <div className="font-semibold text-[#0b1b3a]">
                                  {sub.studentName}
                                </div>
                                <div className="text-xs text-slate-500">
                                  {sub.studentId} • {sub.degreeProgram}
                                </div>
                              </td>
                              <td className="py-4 px-5">
                                <div className="font-medium text-[#0b1b3a]">
                                  {sub.robinVerifiedCompany || sub.companyName}
                                </div>
                                <div className="text-xs text-slate-500">
                                  {sub.internshipRole} ({sub.durationMonths} mos)
                                </div>
                              </td>
                              <td className="py-4 px-5 font-mono text-xs text-slate-600">
                                <div>{sub.letterId || "Verified via PDF SHA-256"}</div>
                                {sub.cardanoTxHash && (
                                  <div className="text-[11px] text-[#0088eb] truncate max-w-[180px] mt-0.5">
                                    Tx: {sub.cardanoTxHash}
                                  </div>
                                )}
                              </td>
                              <td className="py-4 px-5 space-y-1.5">
                                {renderStatusBadge(sub.verificationStatus)}
                                <p className="text-[11px] text-slate-500 max-w-xs leading-relaxed">
                                  {sub.verificationMessage}
                                </p>
                              </td>
                              <td className="py-4 px-5 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-2">
                                  <motion.button
                                    whileHover={{ scale: 1.04 }}
                                    whileTap={{ scale: 0.96 }}
                                    type="button"
                                    disabled={reverifyingId === sub.id}
                                    onClick={() => void handleReverify(sub.id)}
                                    className="inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50 hover:bg-[#0088eb] text-[#0f3d8a] hover:text-white px-3.5 py-1.5 text-xs font-semibold disabled:opacity-50 transition-colors"
                                  >
                                    <RefreshCw
                                      className={`h-3 w-3 ${
                                        reverifyingId === sub.id ? "animate-spin" : ""
                                      }`}
                                    />
                                    {reverifyingId === sub.id ? "Checking..." : "Re-Verify"}
                                  </motion.button>

                                  <motion.button
                                    whileHover={{ scale: 1.04 }}
                                    whileTap={{ scale: 0.96 }}
                                    type="button"
                                    disabled={deletingId === sub.id}
                                    onClick={() => void handleDeleteSubmission(sub.id)}
                                    title="Remove submission"
                                    className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-50/80 hover:bg-red-600 text-red-700 hover:text-white px-3 py-1.5 text-xs font-semibold disabled:opacity-50 transition-colors"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                    {deletingId === sub.id ? "..." : "Remove"}
                                  </motion.button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </motion.div>
            )}

            {/* TAB 3: ROBIN API LIVE INSPECTOR */}
            {activeTab === "api-inspector" && (
              <motion.div
                key="tab-inspector"
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.45, ease: SPRING_EASE }}
                className="bg-white rounded-3xl border border-slate-200/90 shadow-sm p-6 sm:p-8 space-y-5"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="h-11 w-11 rounded-2xl bg-[#0f3d8a] text-white flex items-center justify-center">
                      <Activity className="h-5 w-5 text-sky-300" />
                    </div>
                    <div>
                      <h2 className="text-lg font-bold text-[#0b1b3a]">
                        Robin Public REST API Integration Inspector
                      </h2>
                      <p className="text-xs sm:text-sm text-slate-500">
                        Live JSON response authenticated with {profile?.universityName}&apos;s API Key
                      </p>
                    </div>
                  </div>

                  <motion.button
                    whileHover={{ scale: 1.03 }}
                    whileTap={{ scale: 0.97 }}
                    type="button"
                    onClick={() => void loadRobinStatus()}
                    className="inline-flex items-center gap-2 rounded-full bg-[#0f3d8a] hover:bg-[#0088eb] text-white px-5 py-2.5 text-xs font-semibold shadow-sm transition-colors"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${checkingApi ? "animate-spin" : ""}`} />
                    Re-Test Connection
                  </motion.button>
                </div>

                <div className="rounded-2xl bg-[#07132b] border border-sky-900/60 p-5 overflow-x-auto">
                  <pre className="text-sky-300 text-xs font-mono leading-relaxed">
                    {JSON.stringify(robinStatus, null, 2)}
                  </pre>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        )}
      </main>
    </div>
  );
}