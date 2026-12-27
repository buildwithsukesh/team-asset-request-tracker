import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import RecordDetail from "./RecordDetail";
import { makeRecord } from "../test/fixtures";

describe("RecordDetail user content", () => {
    it("renders HTML-looking record text as text instead of markup", () => {
        const untrustedText = "<img src=x onerror=alert(1)>";

        render(
            <RecordDetail
                record={makeRecord({
                    title: untrustedText,
                    description: untrustedText
                })}
                onBack={vi.fn()}
                onEdit={vi.fn()}
                onMove={vi.fn()}
                isUpdating={false}
                workflowError=""
                role="requester"
            />
        );

        expect(screen.getByRole("heading", { name: untrustedText })).toBeInTheDocument();
        expect(screen.getByText(`Description: ${untrustedText}`)).toBeInTheDocument();
        expect(document.querySelector("img")).toBeNull();
    });

    it("shows only role-permitted workflow and edit controls", () => {
        const { rerender } = render(
            <RecordDetail
                record={makeRecord({ status: "in_review" })}
                onBack={vi.fn()}
                onEdit={vi.fn()}
                onMove={vi.fn()}
                isUpdating={false}
                workflowError=""
                role="reviewer"
            />
        );

        expect(screen.getByRole("button", { name: "Move to Approved" })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Move to Rejected" })).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Edit record" })).not.toBeInTheDocument();

        rerender(
            <RecordDetail
                record={makeRecord({ status: "in_review" })}
                onBack={vi.fn()}
                onEdit={vi.fn()}
                onMove={vi.fn()}
                isUpdating={false}
                workflowError=""
                role="requester"
            />
        );

        expect(screen.queryByRole("button", { name: "Move to Approved" })).not.toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Edit record" })).toBeInTheDocument();
    });
});
