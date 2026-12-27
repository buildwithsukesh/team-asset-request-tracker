
import type {
    TrackerRecord,
    Status
} from "../types/record";

import {
    getAllowedTransitions
} from "../utils/workflow";

interface RecordDetailProps {
    record: TrackerRecord;
    onBack: () => void;
    onEdit: () => void;
    onMove: (status: Status) => void;
    isUpdating: boolean;
    workflowError: string;
    role: "requester" | "reviewer" | "admin";
}

const statusLabels: Record<Status, string> = {
    new: "New",
    in_review: "In review",
    approved: "Approved",
    fulfilled: "Fulfilled",
    rejected: "Rejected"
};

function RecordDetail({
    record,
    onBack,
    onEdit,
    onMove,
    isUpdating,
    workflowError,
    role
}: RecordDetailProps) {

    const allowedTransitions = getAllowedTransitions(record.status).filter(status => {
        if (role === "admin") {
            return true;
        }
        if (role === "requester") {
            return record.status === "new" && status === "in_review";
        }
        return record.status === "in_review" &&
            (status === "approved" || status === "rejected");
    });

    return (
        <section className="record-detail">
            <h1>{record.title}</h1>

            <p>ID: {record.id}</p>
            <p>Description: {record.description}</p>
            <p>Owner: {record.owner}</p>
            <p>Category: {record.category}</p>
            <p>Status: {statusLabels[record.status]}</p>
            <p>Created: {record.created_at}</p>
            <p>Updated: {record.updated_at}</p>

            {isUpdating && (
                <p role="status">Updating status...</p>
            )}

            {workflowError && (
                <p role="alert">{workflowError}</p>
            )}

            {allowedTransitions.length > 0 && (
                <div>
                    <h2>Workflow actions</h2>

                    {allowedTransitions.map(status => (
                        <button
                            key={status}
                            type="button"
                            disabled={isUpdating}
                            onClick={() => onMove(status)}
                        >
                            Move to {statusLabels[status]}
                        </button>
                    ))}
                </div>
            )}

            {role !== "reviewer" && (
                <button type="button" onClick={onEdit} disabled={isUpdating}>
                    Edit record
                </button>
            )}

            <button type="button" onClick={onBack} disabled={isUpdating}>
                Back to records
            </button>
        </section>
    );
}

export default RecordDetail;
