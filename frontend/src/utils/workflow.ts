import type { Status } from "../types/record";

const transitions: Record<Status, Status[]> = {
    new: ["in_review"],
    in_review: ["approved", "rejected"],
    approved: ["fulfilled"],
    fulfilled: [],
    rejected: []
};

export function getAllowedTransitions(
    status: Status
): Status[] {
    return [...transitions[status]];
}

export function canTransition(
    current: Status,
    next: Status
): boolean {
    return transitions[current].includes(next);
}