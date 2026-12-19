interface PaginationProps {
    page: number;
    pageSize: number;
    total: number;
    onPrevious: () => void;
    onNext: () => void;
}

function Pagination({
    page,
    pageSize,
    total,
    onPrevious,
    onNext
}: PaginationProps) {

    const start =
        total === 0 ? 0 : (page - 1) * pageSize + 1;

    const end = Math.min(page * pageSize, total);

    return (
        <section aria-label="Pagination">

            <p>
                Showing {start}-{end} of {total}
            </p>

            <button
                type="button"
                disabled={page === 1}
                onClick={onPrevious}
            >
                Previous page
            </button>

            <button
                type="button"
                disabled={page * pageSize >= total}
                onClick={onNext}
            >
                Next page
            </button>

        </section>
    );
}

export default Pagination;