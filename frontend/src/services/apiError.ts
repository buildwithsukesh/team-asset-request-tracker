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

export class InvalidResponseError extends Error {
    constructor(message = "The server returned an invalid response.") {
        super(message);
        this.name = "InvalidResponseError";
    }
}

export type LoadErrorKind =
    | "invalid-id"
    | "not-found"
    | "timeout"
    | "request";

export interface LoadError {
    kind: LoadErrorKind;
    message: string;
}
