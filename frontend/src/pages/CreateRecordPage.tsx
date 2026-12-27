
import { useEffect, useRef } from "react";
import { useNavigate, useLocation } from "react-router";

import RecordForm from "../components/RecordForm";
import { useAuth } from "../auth/useAuth";

import { createRecord } from "../services/recordsApi";

import type { RecordInput } from "../types/record";



function CreateRecordPage() {
    const { user } = useAuth();

    const location = useLocation();

    const navigate = useNavigate();

    const active = useRef(false);

    useEffect(() => {

        active.current = true;

        return () => {
            active.current = false;
        };

    }, []);

    async function handleCreate(
        data: RecordInput
    ): Promise<void> {

        const newRecord = await createRecord(data);

        if (!active.current) {
            return;
        }

        const nextParams =
            new URLSearchParams(location.search);

        nextParams.delete("page");

        navigate(
            {
                pathname: `/records/${newRecord.id}`,
                search: nextParams.toString()
            },
            {
                state: {
                    message: "Record created"
                },
                replace: true
            }
        );
    }

    function handleCancel() {

        navigate({
            pathname: "/records",
            search: location.search
        });
    }

    if (user?.role !== "requester") {
        return <section><h1>New record</h1><p role="alert">You are not allowed to create records.</p></section>;
    }

    return (
        <RecordForm
            onSubmit={handleCreate}
            onCancel={handleCancel}
        />
    );
}

export default CreateRecordPage;
