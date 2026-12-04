export type RobinVerifyStatus = "valid" | "revoked" | "tampered" | "not_found";

export interface RobinVerifyResponse {
  status: RobinVerifyStatus;
  message: string;
  letter?: {
    companyName: string;
    employeeName: string;
    position: string | null;
    issuedAt: string;
    companyVerified: boolean;
  };
  txHash?: string;
}

export interface RobinMeResponse {
  company: {
    id: string;
    name: string;
    status: string;
    verified: boolean;
  };
  key: {
    id: string;
    name: string;
    scopes: string[];
  };
  rateLimit: {
    perMinute: number;
  };
}

export interface RobinLetterItem {
  id: string;
  companyName?: string;
  employeeName?: string;
  position?: string | null;
  workStatus?: string | null;
  issuedAt?: string;
  txHash?: string;
  revokedAt?: string | null;
  verifyUrl?: string;
}

function getRobinConfig() {
  const baseUrl = (process.env.ROBIN_API_BASE_URL || "http://localhost:3000").replace(/\/+$/, "");
  const apiKey = (process.env.ROBIN_API_KEY || "").trim();

  if (!apiKey) {
    throw new Error(
      "ROBIN_API_KEY is missing in .env.local. Generate an API key from Robin (/dashboard/api) and add it to .env.local."
    );
  }

  return { baseUrl, apiKey };
}

export async function fetchRobinCompanyInfo(): Promise<RobinMeResponse> {
  const { baseUrl, apiKey } = getRobinConfig();

  const res = await fetch(`${baseUrl}/api/v1/me`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${apiKey}`,
    },
    cache: "no-store",
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error?.message || data?.error || `Robin API error (${res.status})`);
  }

  return data as RobinMeResponse;
}

export async function verifyInternshipLetterWithRobin(input: {
  letterId?: string;
  hash?: string;
}): Promise<RobinVerifyResponse> {
  const { baseUrl, apiKey } = getRobinConfig();

  const res = await fetch(`${baseUrl}/api/v1/verify`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(input),
    cache: "no-store",
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error?.message || data?.error || `Robin Verify API error (${res.status})`);
  }

  return data as RobinVerifyResponse;
}

export async function fetchRobinIssuedLetters(limit = 10): Promise<{
  data: RobinLetterItem[];
  total: number;
}> {
  const { baseUrl, apiKey } = getRobinConfig();

  const res = await fetch(`${baseUrl}/api/v1/letters?limit=${limit}&page=1`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${apiKey}`,
    },
    cache: "no-store",
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error?.message || data?.error || `Robin Letters API error (${res.status})`);
  }

  return {
    data: Array.isArray(data?.data) ? data.data : [],
    total: typeof data?.total === "number" ? data.total : 0,
  };
}