import { NextResponse } from "next/server";
import { getAllSubmissions, updateSubmissionById } from "@/lib/internship-store";
import { verifyInternshipLetterWithRobin } from "@/lib/robin-client";

export async function POST(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const list = await getAllSubmissions();
    const target = list.find((item) => item.id === id);

    if (!target) {
      return NextResponse.json({ error: "Submission not found." }, { status: 404 });
    }

    const verifyResult = await verifyInternshipLetterWithRobin({
      letterId: target.letterId || undefined,
      hash: target.pdfHash || undefined,
    });

    const updated = await updateSubmissionById(id, {
      verificationStatus: verifyResult.status,
      verificationMessage: verifyResult.message,
      robinVerifiedCompany: verifyResult.letter?.companyName,
      robinIssuedAt: verifyResult.letter?.issuedAt,
      robinCompanyVerified: verifyResult.letter?.companyVerified,
      cardanoTxHash: verifyResult.txHash,
      lastCheckedAt: new Date().toISOString(),
    });

    return NextResponse.json({ submission: updated, verifyResult });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Re-verification failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}