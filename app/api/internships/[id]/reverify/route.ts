import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  getAllSubmissions,
  getUniversityProfile,
  updateSubmissionById,
} from "@/lib/internship-store";
import { verifyInternshipLetterWithRobin } from "@/lib/robin-client";

export async function POST(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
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
        { error: "Robin API Key not configured for this university." },
        { status: 400 }
      );
    }

    const { id } = await context.params;
    const list = await getAllSubmissions(supabase, user.id);
    const target = list.find((item) => item.id === id);

    if (!target) {
      return NextResponse.json({ error: "Submission not found." }, { status: 404 });
    }

    const verifyResult = await verifyInternshipLetterWithRobin(profile.robinApiKey, {
      letterId: target.letterId || undefined,
      hash: target.pdfHash || undefined,
    });

    const updated = await updateSubmissionById(supabase, user.id, id, {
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