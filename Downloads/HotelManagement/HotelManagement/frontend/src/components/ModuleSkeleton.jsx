
import {
    DashboardSkeleton,
    ManagementSkeleton,
} from "./Skeleton";


/* ======================================================
   GRANDSTAY MODULE SKELETON CONFIGURATION
   ====================================================== */

const MODULE_CONFIG = {

    rooms: {
        mode: "cards",
        stats: 4,
        cards: 6,
        rows: 6,
        columns: 7,
        showImage: true,
        label: "Loading rooms.",
    },

    bookings: {
        mode: "table",
        stats: 5,
        rows: 8,
        columns: 9,
        label: "Loading reservations.",
    },

    customers: {
        mode: "cards",
        stats: 4,
        cards: 6,
        rows: 6,
        columns: 8,
        label: "Loading customers.",
    },

    payments: {
        mode: "table",
        stats: 4,
        rows: 8,
        columns: 9,
        showCharts: true,
        label: "Loading payment transactions.",
    },

    housekeeping: {
        mode: "table",
        stats: 4,
        cards: 6,
        rows: 6,
        columns: 9,
        label: "Loading housekeeping tasks.",
    },

    reports: {
        mode: "table",
        stats: 4,
        rows: 5,
        columns: 6,
        showCharts: true,
        label: "Loading hotel reports.",
    },

    audit: {
        mode: "table",
        stats: 4,
        rows: 8,
        columns: 8,
        label: "Loading audit logs.",
    },

    employees: {
        mode: "cards",
        stats: 4,
        cards: 6,
        rows: 6,
        columns: 8,
        label: "Loading employees.",
    },

    departments: {
        mode: "cards",
        stats: 4,
        cards: 6,
        rows: 6,
        columns: 6,
        label: "Loading departments.",
    },

    drivers: {
        mode: "cards",
        stats: 4,
        cards: 6,
        rows: 6,
        columns: 9,
        showCharts: true,
        label: "Loading drivers.",
    },

};


/* ======================================================
   DEFAULT CONFIGURATION
   ====================================================== */

const DEFAULT_CONFIG = {
    mode: "table",
    stats: 4,
    rows: 6,
    columns: 7,
    label: "Loading records.",
};


/* ======================================================
   REUSABLE MODULE SKELETON
   ====================================================== */

export default function ModuleSkeleton({
    module,
    mode,
    ...overrides
}) {

    const moduleName = String(
        module || ""
    ).trim().toLowerCase();


    if (moduleName === "dashboard") {

        return <DashboardSkeleton />;

    }


    const config =
        MODULE_CONFIG[moduleName] ||
        DEFAULT_CONFIG;


    const selectedMode =
        mode === "cards" || mode === "table"
            ? mode
            : config.mode;


    return (

        <ManagementSkeleton

            {...config}

            {...overrides}

            mode={selectedMode}

        />

    );

}
