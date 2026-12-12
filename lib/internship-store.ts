import type { SupabaseClient } from "@supabase/supabase-js";
import type { RobinVerifyStatus } from "./robin-client";

export interface UniversityProfile {
  userId: string;
  email: string;
  universityName: string;
  robinApiKey: string;
  robinCompanyName?: string | null;
}

export interface InternshipSubmission {
  id: string;
  studentId: string;
  studentName: string;
  degreeProgram: string;
  companyName: string;
  internshipRole: string;
  durationMonths: number;
  letterId: string;
  pdfHash?: string;
  verificationStatus: RobinVerifyStatus | "error";
  verificationMessage: string;
  robinVerifiedCompany?: string;
  robinIssuedAt?: string;
  robinCompanyVerified?: boolean;
  cardanoTxHash?: string;
  submittedAt: string;
  lastCheckedAt: string;
}

interface SubmissionRow {
  id: string;
  user_id: string;
  student_id: string;
  student_name: string;
  degree_program: string;
  company_name: string;
  internship_role: string;
  duration_months: number;
  letter_id: string;
  pdf_hash: string | null;
  verification_status: string;
  verification_message: string;
  robin_verified_company: string | null;
  robin_issued_at: string | null;
  robin_company_verified: boolean | null;
  cardano_tx_hash: string | null;
  submitted_at: string;
  last_checked_at: string;
}

function mapRowToSubmission(row: SubmissionRow): InternshipSubmission {
  return {
    id: row.id,
    studentId: row.student_id,
    studentName: row.student_name,
    degreeProgram: row.degree_program,
    companyName: row.company_name,
    internshipRole: row.internship_role,
    durationMonths: row.duration_months,
    letterId: row.letter_id,
    pdfHash: row.pdf_hash ?? undefined,
    verificationStatus: row.verification_status as RobinVerifyStatus | "error",
    verificationMessage: row.verification_message,
    robinVerifiedCompany: row.robin_verified_company ?? undefined,
    robinIssuedAt: row.robin_issued_at ?? undefined,
    robinCompanyVerified: row.robin_company_verified ?? undefined,
    cardanoTxHash: row.cardano_tx_hash ?? undefined,
    submittedAt: row.submitted_at,
    lastCheckedAt: row.last_checked_at,
  };
}

export async function getUniversityProfile(
  supabase: SupabaseClient,
  userId: string,
  fallbackEmail: string
): Promise<UniversityProfile> {
  const { data } = await supabase
    .from("uim_universities")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();

  if (!data) {
    return {
      userId,
      email: fallbackEmail,
      universityName: "",
      robinApiKey: "",
      robinCompanyName: null,
    };
  }

  return {
    userId: data.user_id,
    email: data.email,
    universityName: data.university_name || "",
    robinApiKey: data.robin_api_key || "",
    robinCompanyName: data.robin_company_name || null,
  };
}

export async function upsertUniversityProfile(
  supabase: SupabaseClient,
  profile: UniversityProfile
): Promise<UniversityProfile> {
  const { data, error } = await supabase
    .from("uim_universities")
    .upsert(
      {
        user_id: profile.userId,
        email: profile.email,
        university_name: profile.universityName,
        robin_api_key: profile.robinApiKey,
        robin_company_name: profile.robinCompanyName ?? null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" }
    )
    .select()
    .single();

  if (error) {
    throw new Error(error.message);
  }

  return {
    userId: data.user_id,
    email: data.email,
    universityName: data.university_name,
    robinApiKey: data.robin_api_key,
    robinCompanyName: data.robin_company_name,
  };
}

export async function getAllSubmissions(
  supabase: SupabaseClient,
  userId: string
): Promise<InternshipSubmission[]> {
  const { data, error } = await supabase
    .from("uim_submissions")
    .select("*")
    .eq("user_id", userId)
    .order("submitted_at", { ascending: false });

  if (error) {
    throw new Error(error.message);
  }

  return (data as SubmissionRow[]).map(mapRowToSubmission);
}

export async function saveSubmission(
  supabase: SupabaseClient,
  userId: string,
  item: InternshipSubmission
): Promise<InternshipSubmission> {
  const { data, error } = await supabase
    .from("uim_submissions")
    .insert({
      id: item.id,
      user_id: userId,
      student_id: item.studentId,
      student_name: item.studentName,
      degree_program: item.degreeProgram,
      company_name: item.companyName,
      internship_role: item.internshipRole,
      duration_months: item.durationMonths,
      letter_id: item.letterId,
      pdf_hash: item.pdfHash ?? null,
      verification_status: item.verificationStatus,
      verification_message: item.verificationMessage,
      robin_verified_company: item.robinVerifiedCompany ?? null,
      robin_issued_at: item.robinIssuedAt ?? null,
      robin_company_verified: item.robinCompanyVerified ?? null,
      cardano_tx_hash: item.cardanoTxHash ?? null,
      submitted_at: item.submittedAt,
      last_checked_at: item.lastCheckedAt,
    })
    .select()
    .single();

  if (error) {
    throw new Error(error.message);
  }

  return mapRowToSubmission(data as SubmissionRow);
}

export async function updateSubmissionById(
  supabase: SupabaseClient,
  userId: string,
  id: string,
  patch: Partial<InternshipSubmission>
): Promise<InternshipSubmission | null> {
  const { data, error } = await supabase
    .from("uim_submissions")
    .update({
      verification_status: patch.verificationStatus,
      verification_message: patch.verificationMessage,
      robin_verified_company: patch.robinVerifiedCompany ?? null,
      robin_issued_at: patch.robinIssuedAt ?? null,
      robin_company_verified: patch.robinCompanyVerified ?? null,
      cardano_tx_hash: patch.cardanoTxHash ?? null,
      last_checked_at: patch.lastCheckedAt ?? new Date().toISOString(),
    })
    .eq("id", id)
    .eq("user_id", userId)
    .select()
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  return data ? mapRowToSubmission(data as SubmissionRow) : null;
}

export async function deleteSubmissionById(
  supabase: SupabaseClient,
  userId: string,
  id: string
): Promise<boolean> {
  const { error, count } = await supabase
    .from("uim_submissions")
    .delete({ count: "exact" })
    .eq("id", id)
    .eq("user_id", userId);

  if (error) {
    throw new Error(error.message);
  }

  return (count ?? 0) > 0;
}

export async function clearAllSubmissions(
  supabase: SupabaseClient,
  userId: string
): Promise<void> {
  const { error } = await supabase.from("uim_submissions").delete().eq("user_id", userId);

  if (error) {
    throw new Error(error.message);
  }
}