import { ApiClientError, createApiClient } from "@ddr/api-client";
import { AdmissionEnquirySchema } from "@ddr/contracts";
import { NextResponse } from "next/server";

interface DevEnquiryRecord {
  referenceId: string;
  receivedAtIso: string;
  collegeSlug: string;
  fullName: string;
  phone: string;
  email: string | null;
  programInterest: string | null;
  message: string | null;
}

// Ephemeral in-memory buffer ONLY for local development verification.
// Never used in production (handler returns 503 when production env is active).
const devEnquiryBuffer: DevEnquiryRecord[] = [];
const MAX_DEV_BUFFER = 100;

export async function POST(request: Request) {
  const isProd =
    process.env.APP_ENV === "production" || process.env.NODE_ENV === "production";
  const apiBaseUrl =
    process.env.DDR_API_BASE_URL?.trim() || process.env.NEXT_PUBLIC_API_BASE_URL?.trim();

  if (isProd && !apiBaseUrl) {
    return NextResponse.json(
      {
        error:
          "Enquiry submission backend is not connected to production storage yet. Please check back later.",
      },
      { status: 503 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON request body." }, { status: 400 });
  }

  const parsed = AdmissionEnquirySchema.safeParse(body);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "form");
      if (!fieldErrors[key]) {
        fieldErrors[key] = issue.message;
      }
    }
    return NextResponse.json(
      { error: "Please fix the highlighted fields.", fieldErrors },
      { status: 422 },
    );
  }

  if (apiBaseUrl) {
    const client = createApiClient({ baseUrl: apiBaseUrl });
    try {
      const response = await client.submitPublicEnquiry({
        ...parsed.data,
        source: "web",
      });
      return NextResponse.json(
        {
          status: "persisted",
          persisted: response.data.persisted,
          referenceId: response.data.referenceCode,
          receivedAtIso: response.data.receivedAtIso,
          message: "Your admission enquiry has been received and recorded.",
        },
        { status: 201 },
      );
    } catch (err) {
      if (err instanceof ApiClientError) {
        return NextResponse.json(
          {
            error: err.message,
            code: err.code,
            fieldErrors: err.fieldErrors,
            requestId: err.requestId,
          },
          { status: err.status >= 400 && err.status < 600 ? err.status : 502 },
        );
      }
      return NextResponse.json(
        {
          error:
            "Unable to reach the admission enquiry backend right now. Please try again later.",
        },
        { status: 503 },
      );
    }
  }

  const referenceId = `DEV-ENQ-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  const receivedAtIso = new Date().toISOString();
  const record: DevEnquiryRecord = {
    referenceId,
    receivedAtIso,
    collegeSlug: parsed.data.collegeSlug,
    fullName: parsed.data.fullName,
    phone: parsed.data.phone,
    email: parsed.data.email || null,
    programInterest: parsed.data.programInterest || null,
    message: parsed.data.message || null,
  };

  if (devEnquiryBuffer.length >= MAX_DEV_BUFFER) {
    devEnquiryBuffer.shift();
  }
  devEnquiryBuffer.push(record);

  // Never log secrets; clear dev-only prefix.
  console.info(
    `[DEV_ENQUIRY_ONLY] ref=${referenceId} college=${record.collegeSlug} persisted=false`,
  );

  return NextResponse.json(
    {
      status: "received_dev_only",
      persisted: false,
      referenceId,
      receivedAtIso,
      message:
        "Development validation succeeded. No database record, email, or SMS was created in this local test mode.",
    },
    { status: 201 },
  );
}
