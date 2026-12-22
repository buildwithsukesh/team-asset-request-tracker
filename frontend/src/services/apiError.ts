import type { FormErrors } from "../types/record";

export class ApiError extends Error {
    readonly status: number;
    readonly fieldErrors: FormErrors;

    constructor(message: string, status: number, fieldErrors: FormErrors = {}) {
        super(message);
        this.name = "ApiError";
        this.status = status;
        this.fieldErrors = fieldErrors;
    }
}
