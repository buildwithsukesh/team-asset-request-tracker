import type { TrackerRecord } from "../types/record";

export function makeRecord(
    overrides: Partial<TrackerRecord> = {}
): TrackerRecord {
    return {
        id: 1,
        title: "Laptop request",
        description: "A laptop for the design team",
        owner: "Riley Chen",
        category: "hardware",
        status: "new",
        created_at: "2026-12-01T09:00:00.000Z",
        updated_at: "2026-12-01T09:00:00.000Z",
        ...overrides
    };
}
