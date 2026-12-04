import { NextResponse } from "next/server";
import { fetchRobinCompanyInfo, fetchRobinIssuedLetters } from "@/lib/robin-client";

export async function GET() {
  try {
    const [me, letters] = await Promise.all([
      fetchRobinCompanyInfo(),
      fetchRobinIssuedLetters(10),
    ]);

    return NextResponse.json({
      connected: true,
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