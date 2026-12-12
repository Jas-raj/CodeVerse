
import {
    RefreshCw,
    CheckCircle2,
    AlertTriangle,
} from "lucide-react";

import "../styles/refresh.css";


export default function RefreshIndicator({
    refreshing = false,
    lastUpdated = null,
    error = null,
    onRefresh,
    disabled = false,
}) {

    const date = lastUpdated
        ? new Date(lastUpdated)
        : null;


    const formattedTime =

        date && !Number.isNaN(date.getTime())

            ? date.toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
                second: "2-digit",
            })

            : null;


    return (

        <div className="gs-refresh-container">

            <div
                className={
                    `gs-refresh-status ${
                        error
                            ? "gs-refresh-error"
                            : ""
                    }`
                }
                role="status"
            >

                {refreshing ? (

                    <>

                        <RefreshCw
                            size={15}
                            className="gs-refresh-spinning"
                            aria-hidden="true"
                        />

                        <span>
                            Refreshing records...
                        </span>

                    </>

                ) : error ? (

                    <>

                        <AlertTriangle
                            size={15}
                            aria-hidden="true"
                        />

                        <span>
                            Refresh failed. Showing previous data.
                        </span>

                    </>

                ) : formattedTime ? (

                    <>

                        <CheckCircle2
                            size={15}
                            aria-hidden="true"
                        />

                        <span>
                            Last updated: {formattedTime}
                        </span>

                    </>

                ) : (

                    <span>
                        Not yet updated
                    </span>

                )}

            </div>


            {onRefresh && (

                <button

                    type="button"

                    className="gs-refresh-button"

                    disabled={
                        refreshing || disabled
                    }

                    onClick={() => onRefresh()}

                    aria-label="Refresh records"

                >

                    <RefreshCw

                        size={16}

                        aria-hidden="true"

                        className={
                            refreshing
                                ? "gs-refresh-spinning"
                                : ""
                        }

                    />

                    <span>

                        {refreshing
                            ? "Refreshing..."
                            : "Refresh"}

                    </span>

                </button>

            )}

        </div>

    );

}
