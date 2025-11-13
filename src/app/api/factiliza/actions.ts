'use server';
import 'dotenv/config'

// This is a server-side only file.
// It is safe to use environment variables here.

// This file is deprecated and its function has been moved to src/app/(app)/clients/actions.ts
// It will be removed in a future step.
export async function queryRucDni(docNumber: string) {
    return { error: 'This function is deprecated.', data: null };
}
