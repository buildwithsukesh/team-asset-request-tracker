import type { TrackerRecord } from "../types/record";

interface RecordTableProps {
    records: TrackerRecord[];
    onSelect: (record: TrackerRecord) => void;
}

function RecordTable({
    records,
    onSelect
}: RecordTableProps) {

    return (
        <div
            className="table-scroll"
            role="region"
            aria-label="Records table"
            tabIndex={0}
        >
            <table>
                <thead>
                    <tr>
                        <th scope="col">Title</th>
                        <th scope="col">Owner</th>
                        <th scope="col">Category</th>
                        <th scope="col">Status</th>
                        <th scope="col">Updated</th>
                    </tr>
                </thead>

                <tbody>
                    {records.map(record => (
                        <tr key={record.id}>
                            <td>
                                <button
                                    type="button"
                                    onClick={() => onSelect(record)}
                                >
                                    {record.title}
                                </button>
                            </td>
                            <td>{record.owner}</td>
                            <td>{record.category}</td>
                            <td>{record.status}</td>
                            <td>{record.updated_at}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

export default RecordTable;
