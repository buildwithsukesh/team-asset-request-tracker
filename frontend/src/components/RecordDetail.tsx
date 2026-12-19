import type { TrackerRecord } from "../types/record";

interface RecordDetailProps {
    record: TrackerRecord;
    onBack: () => void;
}

function RecordDetail({
    record,
    onBack
}: RecordDetailProps) {

    return (
        <section>
            <h1>{record.title}</h1>

            <p>ID: {record.id}</p>
            <p>Description: {record.description}</p>
            <p>Owner: {record.owner}</p>
            <p>Category: {record.category}</p>
            <p>Status: {record.status}</p>
            <p>Created: {record.created_at}</p>
            <p>Updated: {record.updated_at}</p>

            <button type="button" onClick={onBack}>
                Back to records
            </button>
        </section>
    );
}

export default RecordDetail;