/**
 * What this file does: Wraps common route-handler concerns like JSON parsing, error translation, and success responses.
 * What calls it: Every REST route under `src/app/api`.
 * What it calls: `AppError` and `NextResponse`.
 * Junior pitfall: Letting each route hand-roll its own error formatting until clients need to special-case every endpoint.
 */

import { NextResponse } from "next/server";

import { AppError } from "@/lib/errors/app-error";

export async function parseJson<T>(request: Request): Promise<T> {
  return (await request.json()) as T;
}

export function jsonOk<T>(data: T, init?: ResponseInit) {
  return NextResponse.json(data, init);
}

export function jsonCreated<T>(data: T) {
  return NextResponse.json(data, { status: 201 });
}

export function handleRouteError(error: unknown) {
  if (error instanceof AppError) {
    return NextResponse.json(
      {
        error: {
          code: error.code,
          message: error.message,
          details: error.details,
        },
      },
      { status: error.statusCode },
    );
  }

  console.error(error);
  return NextResponse.json(
    {
      error: {
        code: "INTERNAL_SERVER_ERROR",
        message: "An unexpected error occurred.",
      },
    },
    { status: 500 },
  );
}
