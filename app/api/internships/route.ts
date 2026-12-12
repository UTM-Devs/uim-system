import { NextResponse } from "next/server";
import crypto from "crypto";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  clearAllSubmissions,
  getAllSubmissions,
  getUniversityProfile,
  saveSubmission,
  type InternshipSubmission,
} from "@/lib/internship-store";
import { verifyInternshipLetterWithRobin } from "@/lib/robin-client";

export async function GET() {
  try {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const submissions = await getAllSubmissions(supabase, user.id);
    return NextResponse.json({ submissions });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load submissions";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const profile = await getUniversityProfile(supabase, user.id, user.email || "");
    if (!profile.robinApiKey) {
      return NextResponse.json(
        { error: "Please configure your University Robin API Key first." },
        { status: 400 }
      );
    }

    const body = await req.json().catch(() => ({}));

    const studentId = String(body.studentId || "").trim();
    const studentName = String(body.studentName || "").trim();
    const degreeProgram = String(body.degreeProgram || "BICT (Hons)").trim();
    const companyName = String(body.companyName || "").trim();
    const internshipRole = String(body.internshipRole || "").trim();
    const durationMonths = Number(body.durationMonths) || 6;
    const letterId = String(body.letterId || "").trim();
    const pdfHash = body.pdfHash ? String(body.pdfHash).trim().toLowerCase() : undefined;

    if (!studentId || !studentName || !companyName || !internshipRole || (!letterId && !pdfHash)) {
      return NextResponse.json(
        { error: "All student details and either a Robin Letter ID or PDF file are required." },
        { status: 400 }
      );
    }

    const verifyResult = await verifyInternshipLetterWithRobin(profile.robinApiKey, {
      letterId: letterId || undefined,
      hash: pdfHash || undefined,
    });

    const now = new Date().toISOString();
    const submission: InternshipSubmission = {
      id: crypto.randomUUID(),
      studentId,
      studentName,
      degreeProgram,
      companyName,
      internshipRole,
      durationMonths,
      letterId,
      pdfHash,
      verificationStatus: verifyResult.status,
      verificationMessage: verifyResult.message,
      robinVerifiedCompany: verifyResult.letter?.companyName,
      robinIssuedAt: verifyResult.letter?.issuedAt,
      robinCompanyVerified: verifyResult.letter?.companyVerified,
      cardanoTxHash: verifyResult.txHash,
      submittedAt: now,
      lastCheckedAt: now,
    };

    const saved = await saveSubmission(supabase, user.id, submission);

    return NextResponse.json({ submission: saved, verifyResult }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to verify internship letter";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE() {
  try {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await clearAllSubmissions(supabase, user.id);
    return NextResponse.json({ cleared: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to clear submissions";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}