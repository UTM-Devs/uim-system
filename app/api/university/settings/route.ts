import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  getUniversityProfile,
  upsertUniversityProfile,
} from "@/lib/internship-store";
import { fetchRobinCompanyInfo } from "@/lib/robin-client";

export async function GET() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const profile = await getUniversityProfile(supabase, user.id, user.email || "");
  return NextResponse.json({
    profile: {
      userId: profile.userId,
      email: profile.email,
      universityName: profile.universityName,
      hasApiKey: Boolean(profile.robinApiKey),
      maskedApiKey: profile.robinApiKey
        ? `${profile.robinApiKey.slice(0, 10)}••••••••${profile.robinApiKey.slice(-4)}`
        : "",
      robinCompanyName: profile.robinCompanyName,
    },
  });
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

    const body = await req.json().catch(() => ({}));
    const universityName = String(body.universityName || "").trim();
    const robinApiKey = String(body.robinApiKey || "").trim();

    if (!universityName || !robinApiKey) {
      return NextResponse.json(
        { error: "University name and Robin API Key are required." },
        { status: 400 }
      );
    }

    // Validate the API key against Robin before saving
    const me = await fetchRobinCompanyInfo(robinApiKey);

    const saved = await upsertUniversityProfile(supabase, {
      userId: user.id,
      email: user.email || "",
      universityName,
      robinApiKey,
      robinCompanyName: me.company.name,
    });

    return NextResponse.json({
      profile: {
        userId: saved.userId,
        email: saved.email,
        universityName: saved.universityName,
        hasApiKey: true,
        maskedApiKey: `${saved.robinApiKey.slice(0, 10)}••••••••${saved.robinApiKey.slice(-4)}`,
        robinCompanyName: saved.robinCompanyName,
      },
      company: me.company,
      key: me.key,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to validate and save Robin API Key.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}