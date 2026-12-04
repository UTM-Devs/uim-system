import { NextResponse } from "next/server";
import { deleteSubmissionById } from "@/lib/internship-store";

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const removed = await deleteSubmissionById(id);

    if (!removed) {
      return NextResponse.json({ error: "Submission not found." }, { status: 404 });
    }

    return NextResponse.json({ deleted: true, id });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to remove submission";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}