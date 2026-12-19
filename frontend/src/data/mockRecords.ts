import type { TrackerRecord } from "../types/record";

export const mockRecords: TrackerRecord[] = [
    {
        id: "record-001",
        title: "Laptop for design work",
        description: "A laptop for creating team product mockups.",
        owner: "Maya Chen",
        category: "hardware",
        status: "approved",
        created_at: "2026-12-01T09:00:00Z",
        updated_at: "2026-12-02T11:30:00Z",
    },
    {
        id: "record-002",
        title: "Project planning software",
        description: "A license for planning the upcoming launch.",
        owner: "Omar Patel",
        category: "software",
        status: "new",
        created_at: "2026-12-05T13:15:00Z",
        updated_at: "2026-12-05T13:15:00Z",
    },
    {
        id: "record-003",
        title: "Office access card",
        description: "Building access for the new team member.",
        owner: "Lena Brooks",
        category: "access",
        status: "fulfilled",
        created_at: "2026-11-18T08:45:00Z",
        updated_at: "2026-11-22T16:20:00Z",
    },
    {
        id: "record-004",
        title: "Ergonomic desk accessory",
        description: "A wrist rest for the shared workstation.",
        owner: "Noah Kim",
        category: "other",
        status: "in_review",
        created_at: "2026-12-10T10:10:00Z",
        updated_at: "2026-12-11T14:00:00Z",
    },
];
