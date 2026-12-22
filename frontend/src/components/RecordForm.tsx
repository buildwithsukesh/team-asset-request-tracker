
import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";

import type {
    TrackerRecord,
    RecordInput,
    RecordFormData,
    FormErrors
} from "../types/record";

import { validateRecordForm } from "../utils/validation";
import { ApiError } from "../services/apiError";

interface RecordFormProps {
    record?: TrackerRecord;
    onSubmit: (data: RecordInput) => Promise<void>;
    onCancel: () => void;
}

function RecordForm({
    record,
    onSubmit,
    onCancel
}: RecordFormProps) {

    // 1. Form data state

    const [formData, setFormData] =
        useState<RecordFormData>({
            title: record?.title ?? "",
            description: record?.description ?? "",
            owner: record?.owner ?? "",
            category: record?.category ?? ""
        });

    // 2. Field validation errors

    const [errors, setErrors] =
        useState<FormErrors>({});

    // 3. Asynchronous submission state

    const [saving, setSaving] = useState(false);

    const [submitError, setSubmitError] =
        useState("");

    const submitting = useRef(false);
    const formRef = useRef<HTMLFormElement>(null);

    useEffect(() => {
        if (saving) {
            return;
        }

        const firstInvalidField =
            (["title", "description", "owner", "category"] as const)
                .find(field => Boolean(errors[field]));

        if (!firstInvalidField) {
            return;
        }

        const element =
            formRef.current?.elements.namedItem(firstInvalidField);

        if (element instanceof HTMLElement) {
            element.focus();
        }
    }, [errors, saving]);

    // 4. Form submission handler

    async function handleSubmit(
        event: FormEvent<HTMLFormElement>
    ) {

        event.preventDefault();

        if (submitting.current) {
            return;
        }

        setSubmitError("");

        const validationErrors =
            validateRecordForm(formData);

        setErrors(validationErrors);

        if (Object.keys(validationErrors).length > 0) {
            return;
        }

        if (formData.category === "") {
            return;
        }

        submitting.current = true;

        setSaving(true);

        try {

            await onSubmit({
                title: formData.title.trim(),
                description: formData.description.trim(),
                owner: formData.owner.trim(),
                category: formData.category
            });

        } catch (error: unknown) {
            if (
                error instanceof ApiError &&
                error.status === 422 &&
                Object.keys(error.fieldErrors).length > 0
            ) {
                setErrors(error.fieldErrors);
                setSubmitError("");
            } else {
                setSubmitError("Could not save the record. Please try again.");
            }

        } finally {

            submitting.current = false;

            setSaving(false);
        }
    }

    // 5. User interface

    return (
        <section className="record-form">
            <h1>
                {record ? "Edit record" : "New record"}
            </h1>

            <form ref={formRef} onSubmit={handleSubmit} noValidate>

                {saving && (
                    <p role="status">Saving record...</p>
                )}

                <div className="form-field">
                    <label htmlFor="title">Title</label>

                    <input
                        id="title"
                        name="title"
                        value={formData.title}
                        disabled={saving}
                        aria-invalid={!!errors.title}
                        aria-describedby={
                            errors.title
                                ? "title-error"
                                : undefined
                        }
                        onChange={event => {
                            setFormData(previous => ({
                                ...previous,
                                title: event.target.value
                            }));
                            setErrors(previous => ({ ...previous, title: undefined }));
                        }}
                    />

                    {errors.title && (
                        <p
                            id="title-error"
                            className="field-error"
                            role="alert"
                        >
                            {errors.title}
                        </p>
                    )}
                </div>

                <div className="form-field">
                    <label htmlFor="description">
                        Description
                    </label>

                    <textarea
                        id="description"
                        name="description"
                        value={formData.description}
                        disabled={saving}
                        aria-invalid={!!errors.description}
                        aria-describedby={
                            errors.description
                                ? "description-error"
                                : undefined
                        }
                        onChange={event => {
                            setFormData(previous => ({
                                ...previous,
                                description: event.target.value
                            }));
                            setErrors(previous => ({ ...previous, description: undefined }));
                        }}
                    />

                    {errors.description && (
                        <p
                            id="description-error"
                            className="field-error"
                            role="alert"
                        >
                            {errors.description}
                        </p>
                    )}
                </div>

                <div className="form-field">
                    <label htmlFor="owner">Owner</label>

                    <input
                        id="owner"
                        name="owner"
                        value={formData.owner}
                        disabled={saving}
                        aria-invalid={!!errors.owner}
                        aria-describedby={
                            errors.owner
                                ? "owner-error"
                                : undefined
                        }
                        onChange={event => {
                            setFormData(previous => ({
                                ...previous,
                                owner: event.target.value
                            }));
                            setErrors(previous => ({ ...previous, owner: undefined }));
                        }}
                    />

                    {errors.owner && (
                        <p
                            id="owner-error"
                            className="field-error"
                            role="alert"
                        >
                            {errors.owner}
                        </p>
                    )}
                </div>

                <div className="form-field">
                    <label htmlFor="category">
                        Category
                    </label>

                    <select
                        id="category"
                        name="category"
                        value={formData.category}
                        disabled={saving}
                        aria-invalid={!!errors.category}
                        aria-describedby={
                            errors.category
                                ? "category-error"
                                : undefined
                        }
                        onChange={event => {

                            const value = event.target.value;

                            if (
                                value === "" ||
                                value === "hardware" ||
                                value === "software" ||
                                value === "access" ||
                                value === "other"
                            ) {
                                setFormData(previous => ({
                                    ...previous,
                                    category: value
                                }));
                                setErrors(previous => ({ ...previous, category: undefined }));
                            }
                        }}
                    >
                        <option value="">
                            Choose category
                        </option>
                        <option value="hardware">hardware</option>
                        <option value="software">software</option>
                        <option value="access">access</option>
                        <option value="other">other</option>
                    </select>

                    {errors.category && (
                        <p
                            id="category-error"
                            className="field-error"
                            role="alert"
                        >
                            {errors.category}
                        </p>
                    )}
                </div>

                {submitError && (
                    <p
                        role="alert"
                        className="field-error"
                    >
                        {submitError}
                    </p>
                )}

                <button
                    type="submit"
                    disabled={saving}
                >
                    {saving
                        ? "Saving..."
                        : record
                            ? "Save changes"
                            : "Create record"}
                </button>

                <button
                    type="button"
                    onClick={onCancel}
                    disabled={saving}
                >
                    Cancel
                </button>

            </form>
        </section>
    );
}

export default RecordForm;
