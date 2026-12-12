import fs from "fs/promises";
import path from "path";
import type { RobinVerifyStatus } from "./robin-client";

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

const DATA_DIR =
  process.env.VERCEL || process.env.NETLIFY
    ? path.join("/tmp", "uim-data")
    : path.join(process.cwd(), "data");
const DATA_FILE = path.join(DATA_DIR, "submissions.json");

async function ensureDataFile() {
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    await fs.access(DATA_FILE);
  } catch {
    await fs.writeFile(DATA_FILE, "[]", "utf-8");
  }
}

export async function getAllSubmissions(): Promise<InternshipSubmission[]> {
  await ensureDataFile();
  const raw = await fs.readFile(DATA_FILE, "utf-8");
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as InternshipSubmission[]) : [];
  } catch {
    return [];
  }
}

export async function saveSubmission(item: InternshipSubmission): Promise<InternshipSubmission> {
  const list = await getAllSubmissions();
  const updated = [item, ...list.filter((existing) => existing.id !== item.id)];
  await fs.writeFile(DATA_FILE, JSON.stringify(updated, null, 2), "utf-8");
  return item;
}

export async function updateSubmissionById(
  id: string,
  patch: Partial<InternshipSubmission>
): Promise<InternshipSubmission | null> {
  const list = await getAllSubmissions();
  const idx = list.findIndex((item) => item.id === id);
  if (idx === -1) return null;

  const updatedItem = { ...list[idx], ...patch };
  list[idx] = updatedItem;
  await fs.writeFile(DATA_FILE, JSON.stringify(list, null, 2), "utf-8");
  return updatedItem;
}

export async function deleteSubmissionById(id: string): Promise<boolean> {
  const list = await getAllSubmissions();
  const filtered = list.filter((item) => item.id !== id);
  if (filtered.length === list.length) return false;

  await fs.writeFile(DATA_FILE, JSON.stringify(filtered, null, 2), "utf-8");
  return true;
}

export async function clearAllSubmissions(): Promise<void> {
  await ensureDataFile();
  await fs.writeFile(DATA_FILE, "[]", "utf-8");
}