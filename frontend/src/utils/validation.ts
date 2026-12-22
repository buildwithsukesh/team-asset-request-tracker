import type {
    FormErrors,
    RecordFormData
} from "../types/record";

export function validateRecordForm(
    data: RecordFormData
): FormErrors {

    const errors: FormErrors = {};

    const title = data.title.trim();
    const description = data.description.trim();
    const owner = data.owner.trim();

    if (title.length === 0) {
        errors.title = "Title is required.";
    } else if (title.length < 3) {
        errors.title =
            "Title must be at least 3 characters.";
    } else if (title.length > 120) {
        errors.title =
            "Title must not exceed 120 characters.";
    }

    if (description.length > 2000) {
        errors.description =
            "Description must not exceed 2000 characters.";
    }

    if (owner.length === 0) {
        errors.owner = "Owner is required.";
    } else if (owner.length > 80) {
        errors.owner =
            "Owner must not exceed 80 characters.";
    }

    if (
        !["hardware", "software", "access", "other"]
            .includes(data.category)
    ) {
        errors.category = "Please select a category.";
    }

    return errors;
}