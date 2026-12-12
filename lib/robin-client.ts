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

function getRobinBaseUrl() {
  return (process.env.ROBIN_API_BASE_URL || "https://robin-weld-nine.vercel.app").replace(
    /\/+$/,
    ""
  );
}

function assertApiKey(apiKey: string) {
  const cleanKey = apiKey.trim();
  if (!cleanKey) {
    throw new Error("University Robin API Key is not configured.");
  }
  return cleanKey;
}

export async function fetchRobinCompanyInfo(apiKey: string): Promise<RobinMeResponse> {
  const baseUrl = getRobinBaseUrl();
  const cleanKey = assertApiKey(apiKey);

  const res = await fetch(`${baseUrl}/api/v1/me`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${cleanKey}`,
    },
    cache: "no-store",
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error?.message || data?.error || `Robin API error (${res.status})`);
  }

  return data as RobinMeResponse;
}

export async function verifyInternshipLetterWithRobin(
  apiKey: string,
  input: {
    letterId?: string;
    hash?: string;
  }
): Promise<RobinVerifyResponse> {
  const baseUrl = getRobinBaseUrl();
  const cleanKey = assertApiKey(apiKey);

  const res = await fetch(`${baseUrl}/api/v1/verify`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${cleanKey}`,
    },
    body: JSON.stringify(input),
    cache: "no-store",
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      data?.error?.message || data?.error || `Robin Verify API error (${res.status})`
    );
  }

  return data as RobinVerifyResponse;
}

export async function fetchRobinIssuedLetters(
  apiKey: string,
  limit = 10
): Promise<{
  data: RobinLetterItem[];
  total: number;
}> {
  const baseUrl = getRobinBaseUrl();
  const cleanKey = assertApiKey(apiKey);

  const res = await fetch(`${baseUrl}/api/v1/letters?limit=${limit}&page=1`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${cleanKey}`,
    },
    cache: "no-store",
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      data?.error?.message || data?.error || `Robin Letters API error (${res.status})`
    );
  }

  return {
    data: Array.isArray(data?.data) ? data.data : [],
    total: typeof data?.total === "number" ? data.total : 0,
  };
}