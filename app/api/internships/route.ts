import { NextResponse } from "next/server";
import crypto from "crypto";
import {
  clearAllSubmissions,
  getAllSubmissions,
  saveSubmission,
  type InternshipSubmission,
} from "@/lib/internship-store";
import { verifyInternshipLetterWithRobin } from "@/lib/robin-client";

export async function GET() {
  const submissions = await getAllSubmissions();
  return NextResponse.json({ submissions });
}

export async function POST(req: Request) {
  try {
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

    const verifyResult = await verifyInternshipLetterWithRobin({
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

    await saveSubmission(submission);

    return NextResponse.json({ submission, verifyResult }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to verify internship letter";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE() {
  try {
    await clearAllSubmissions();
    return NextResponse.json({ cleared: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to clear submissions";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}