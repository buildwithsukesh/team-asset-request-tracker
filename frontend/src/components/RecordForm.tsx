interface RecordFormProps {
    onCancel: () => void;
}

function RecordForm({ onCancel }: RecordFormProps) {

    return (
        <section>
            <h1>New record</h1>

            <form>
                <div>
                    <label htmlFor="title">Title</label>

                    <input
                        id="title"
                        name="title"
                        type="text"
                    />
                </div>

                <div>
                    <label htmlFor="description">
                        Description
                    </label>

                    <textarea
                        id="description"
                        name="description"
                    />
                </div>

                <div>
                    <label htmlFor="owner">Owner</label>

                    <input
                        id="owner"
                        name="owner"
                        type="text"
                    />
                </div>

                <div>
                    <label htmlFor="category">
                        Category
                    </label>

                    <select
                        id="category"
                        name="category"
                        defaultValue=""
                    >
                        <option value="">
                            Choose category
                        </option>

                        <option value="hardware">
                            hardware
                        </option>

                        <option value="software">
                            software
                        </option>

                        <option value="access">
                            access
                        </option>

                        <option value="other">
                            other
                        </option>
                    </select>
                </div>

                <button type="button" disabled>
                    Create record
                </button>

                <button
                    type="button"
                    onClick={onCancel}
                >
                    Cancel
                </button>
            </form>
        </section>
    );
}

export default RecordForm;