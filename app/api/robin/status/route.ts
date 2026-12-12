import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getUniversityProfile } from "@/lib/internship-store";
import { fetchRobinCompanyInfo, fetchRobinIssuedLetters } from "@/lib/robin-client";

export async function GET() {
  try {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ connected: false, unauthorized: true }, { status: 401 });
    }

    const profile = await getUniversityProfile(supabase, user.id, user.email || "");
    if (!profile.robinApiKey) {
      return NextResponse.json({
        connected: false,
        needsApiKey: true,
        error: "No Robin API Key configured for this university account.",
      });
    }

    const [me, letters] = await Promise.all([
      fetchRobinCompanyInfo(profile.robinApiKey),
      fetchRobinIssuedLetters(profile.robinApiKey, 10),
    ]);

    return NextResponse.json({
      connected: true,
      needsApiKey: false,
      company: me.company,
      key: me.key,
      rateLimit: me.rateLimit,
      recentLetters: letters.data,
      totalLetters: letters.total,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to connect to Robin API";
    return NextResponse.json({ connected: false, error: message }, { status: 502 });
  }
}