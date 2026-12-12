
import {
    GitCompareArrows,
    ArrowRight,
    FileJson,
} from "lucide-react";

import "../styles/audit.css";

function formatFieldName(field) {
    return String(field)
        .replace(/_/g, " ")
        .replace(/\b\w/g, (character) =>
            character.toUpperCase()
        );
}

function formatValue(value) {
    if (value === undefined) {
        return "Not recorded";
    }

    if (value === null) {
        return "Null";
    }

    if (value === "") {
        return "(Empty)";
    }

    if (typeof value === "boolean") {
        return value ? "True" : "False";
    }

    if (typeof value === "object") {
        return JSON.stringify(value, null, 2);
    }

    return String(value);
}

function normalizeObject(value) {
    if (
        value &&
        typeof value === "object" &&
        !Array.isArray(value)
    ) {
        return value;
    }

    return {};
}

function canonicalize(value) {
    if (Array.isArray(value)) {
        return value.map(canonicalize);
    }

    if (
        value &&
        typeof value === "object"
    ) {
        return Object.fromEntries(
            Object.keys(value)
                .sort()
                .map((key) => [
                    key,
                    canonicalize(value[key]),
                ])
        );
    }

    return value;
}

function valuesEqual(first, second) {
    return (
        JSON.stringify(canonicalize(first)) ===
        JSON.stringify(canonicalize(second))
    );
}

function getChangedFields(
    previous,
    updated,
    changedFields
) {
    if (Array.isArray(changedFields)) {
        const fields = changedFields
            .map((item) =>
                typeof item === "string"
                    ? item
                    : item?.field
            )
            .filter(
                (field) =>
                    typeof field === "string"
            );

        if (fields.length) {
            return [...new Set(fields)];
        }
    }

    const fields = [
        ...new Set([
            ...Object.keys(previous),
            ...Object.keys(updated),
        ]),
    ];

    return fields.filter(
        (field) =>
            !valuesEqual(
                previous[field],
                updated[field]
            )
    );
}

export default function AuditChangeViewer({
    oldValues,
    newValues,
    changedFields,
}) {
    const previous =
        normalizeObject(oldValues);

    const updated =
        normalizeObject(newValues);

    const fields = getChangedFields(
        previous,
        updated,
        changedFields
    );

    const hasSnapshots =
        Object.keys(previous).length > 0 ||
        Object.keys(updated).length > 0;

    return (
        <section className="gs-audit-change-viewer">

            <div className="gs-audit-change-header">
                <div>
                    <GitCompareArrows size={20} />

                    <h3>Change History</h3>
                </div>

                <span>
                    {fields.length} modified{" "}
                    {fields.length === 1
                        ? "field"
                        : "fields"}
                </span>
            </div>

            {fields.length === 0 ? (
                <div className="gs-audit-empty">
                    <FileJson size={30} />

                    <p>
                        No field-level changes
                        were recorded.
                    </p>
                </div>
            ) : (
                <div className="gs-audit-change-list">

                    {fields.map((field) => (
                        <article
                            key={field}
                            className="gs-audit-change-item"
                        >
                            <h4>
                                {formatFieldName(field)}
                            </h4>

                            <div className="gs-audit-change-comparison">

                                <div className="gs-audit-old-value">
                                    <span>Previous Value</span>

                                    <pre>
                                        {formatValue(
                                            previous[field]
                                        )}
                                    </pre>
                                </div>

                                <ArrowRight
                                    size={20}
                                    className="gs-audit-change-arrow"
                                />

                                <div className="gs-audit-new-value">
                                    <span>Updated Value</span>

                                    <pre>
                                        {formatValue(
                                            updated[field]
                                        )}
                                    </pre>
                                </div>

                            </div>
                        </article>
                    ))}

                </div>
            )}

            {hasSnapshots && (
                <details className="gs-audit-raw-data">

                    <summary>
                        View recorded JSON snapshots
                    </summary>

                    <h4>Previous Snapshot</h4>

                    <pre>
                        {JSON.stringify(
                            previous,
                            null,
                            2
                        )}
                    </pre>

                    <h4>Updated Snapshot</h4>

                    <pre>
                        {JSON.stringify(
                            updated,
                            null,
                            2
                        )}
                    </pre>

                </details>
            )}
        </section>
    );
}
