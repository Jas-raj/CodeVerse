
import "../styles/skeleton.css";


/* ======================================================
   1. BASE SKELETON COMPONENT
   ====================================================== */

export default function Skeleton({
    width = "100%",
    height = "16px",
    radius = "8px",
    className = "",
    style = {},
}) {

    return (
        <div
            aria-hidden="true"
            className={`gs-skeleton ${className}`}
            style={{
                width,
                height,
                borderRadius: radius,
                ...style,
            }}
        />
    );

}


/* ======================================================
   2. TEXT SKELETON
   ====================================================== */

export function TextSkeleton({
    lines = 3,
}) {

    return (
        <div className="gs-skeleton-text">

            {Array.from({ length: lines }, (_, index) => (

                <Skeleton
                    key={index}
                    height="12px"
                    width={
                        index === lines - 1
                            ? "65%"
                            : "100%"
                    }
                />

            ))}

        </div>
    );

}


/* ======================================================
   3. AVATAR SKELETON
   ====================================================== */

export function AvatarSkeleton({
    size = 48,
}) {

    return (
        <Skeleton
            width={size}
            height={size}
            radius="50%"
            className="gs-skeleton-avatar"
        />
    );

}


/* ======================================================
   4. BUTTON SKELETON
   ====================================================== */

export function ButtonSkeleton({
    width = 120,
}) {

    return (
        <Skeleton
            width={width}
            height={42}
            radius="10px"
        />
    );

}


/* ======================================================
   5. STATISTICS CARD SKELETON
   ====================================================== */

export function StatCardSkeleton() {

    return (
        <div className="gs-skeleton-stat-card">

            <div className="gs-skeleton-stat-header">

                <Skeleton
                    width={46}
                    height={46}
                    radius="12px"
                />

                <Skeleton
                    width={42}
                    height={16}
                />

            </div>

            <Skeleton
                width="70%"
                height={13}
            />

            <Skeleton
                width="45%"
                height={30}
            />

            <Skeleton
                width="85%"
                height={10}
            />

        </div>
    );

}


/* ======================================================
   6. STATISTICS GRID SKELETON
   ====================================================== */

export function StatsGridSkeleton({
    count = 4,
}) {

    return (
        <div
            className="gs-skeleton-stats-grid"
            style={{
                "--gs-skeleton-stat-columns":
                    Math.max(1, Math.min(count, 5)),
            }}
            aria-hidden="true"
        >

            {Array.from({ length: count }, (_, index) => (

                <StatCardSkeleton key={index} />

            ))}

        </div>
    );

}


/* ======================================================
   7. MANAGEMENT CARD SKELETON
   ====================================================== */

export function CardSkeleton({
    showImage = false,
}) {

    return (
        <div className="gs-skeleton-card">

            {showImage && (

                <Skeleton
                    height={180}
                    radius="12px"
                />

            )}

            <div className="gs-skeleton-card-header">

                <AvatarSkeleton size={48} />

                <div className="gs-skeleton-card-heading">

                    <Skeleton
                        width="75%"
                        height={17}
                    />

                    <Skeleton
                        width="50%"
                        height={12}
                    />

                </div>

            </div>

            <div className="gs-skeleton-card-content">

                <Skeleton
                    width="90%"
                    height={13}
                />

                <Skeleton
                    width="75%"
                    height={13}
                />

                <Skeleton
                    width="85%"
                    height={13}
                />

            </div>

            <div className="gs-skeleton-card-actions">

                <ButtonSkeleton width="100%" />

                <Skeleton
                    width={40}
                    height={40}
                    radius="10px"
                    className="gs-skeleton-fixed"
                />

                <Skeleton
                    width={40}
                    height={40}
                    radius="10px"
                    className="gs-skeleton-fixed"
                />

            </div>

        </div>
    );

}


/* ======================================================
   8. CARD GRID SKELETON
   ====================================================== */

export function CardGridSkeleton({
    count = 6,
    showImage = false,
}) {

    return (
        <div
            className="gs-skeleton-card-grid"
            aria-hidden="true"
        >

            {Array.from({ length: count }, (_, index) => (

                <CardSkeleton
                    key={index}
                    showImage={showImage}
                />

            ))}

        </div>
    );

}


/* ======================================================
   9. TABLE SKELETON
   ====================================================== */

export function TableSkeleton({
    rows = 6,
    columns = 7,
    showAvatar = true,
}) {

    return (
        <div
            className="gs-skeleton-table-wrapper"
            aria-hidden="true"
        >

            <table
                className="gs-skeleton-table"
                style={{
                    minWidth: Math.max(
                        480,
                        columns * 105
                    ),
                }}
            >

                <thead>

                    <tr>

                        {Array.from(
                            { length: columns },
                            (_, index) => (

                                <th key={index}>

                                    <Skeleton
                                        width="75%"
                                        height={12}
                                    />

                                </th>

                            )
                        )}

                    </tr>

                </thead>

                <tbody>

                    {Array.from(
                        { length: rows },
                        (_, rowIndex) => (

                            <tr key={rowIndex}>

                                {Array.from(
                                    { length: columns },
                                    (_, columnIndex) => (

                                        <td key={columnIndex}>

                                            {columnIndex === 0 &&
                                            showAvatar ? (

                                                <div className="gs-skeleton-table-profile">

                                                    <AvatarSkeleton
                                                        size={36}
                                                    />

                                                    <Skeleton
                                                        width="70%"
                                                        height={12}
                                                    />

                                                </div>

                                            ) : (

                                                <Skeleton
                                                    width={
                                                        columnIndex % 2 === 0
                                                            ? "80%"
                                                            : "65%"
                                                    }
                                                    height={12}
                                                />

                                            )}

                                        </td>

                                    )
                                )}

                            </tr>

                        )
                    )}

                </tbody>

            </table>

        </div>
    );

}


/* ======================================================
   10. CHART SKELETON
   ====================================================== */

export function ChartSkeleton({
    type = "bar",
    height = 280,
}) {

    const barHeights = [
        35, 65, 48, 85, 60, 95, 72,
    ];


    return (
        <div className="gs-skeleton-chart-panel">

            <div className="gs-skeleton-chart-heading">

                <Skeleton
                    width="45%"
                    height={18}
                />

                <Skeleton
                    width="65%"
                    height={12}
                />

            </div>


            <div
                className="gs-skeleton-chart"
                style={{ height }}
            >

                {type === "pie" ? (

                    <div className="gs-skeleton-pie-wrapper">

                        <div className="gs-skeleton-pie">

                            <div className="gs-skeleton-pie-hole" />

                        </div>

                    </div>

                ) : (

                    <div className="gs-skeleton-bars">

                        {barHeights.map((barHeight, index) => (

                            <Skeleton
                                key={index}
                                width="100%"
                                height={`${barHeight}%`}
                                radius="6px 6px 0 0"
                            />

                        ))}

                    </div>

                )}

            </div>


            <div className="gs-skeleton-chart-legend">

                {Array.from({ length: 3 }, (_, index) => (

                    <div
                        key={index}
                        className="gs-skeleton-legend-item"
                    >

                        <Skeleton
                            width={12}
                            height={12}
                            radius="4px"
                        />

                        <Skeleton
                            width={55}
                            height={10}
                        />

                    </div>

                ))}

            </div>

        </div>
    );

}


/* ======================================================
   11. PAGE HEADER SKELETON
   ====================================================== */

export function PageHeaderSkeleton() {

    return (
        <div className="gs-skeleton-page-header">

            <div className="gs-skeleton-page-heading">

                <Skeleton
                    width="70%"
                    height={30}
                />

                <Skeleton
                    width="100%"
                    height={13}
                />

            </div>

            <ButtonSkeleton width={150} />

        </div>
    );

}


/* ======================================================
   12. FILTER TOOLBAR SKELETON
   ====================================================== */

export function ToolbarSkeleton() {

    return (
        <div className="gs-skeleton-toolbar">

            <Skeleton
                width="100%"
                height={42}
                className="gs-skeleton-search"
            />

            <ButtonSkeleton width={140} />

            <ButtonSkeleton width={120} />

            <ButtonSkeleton width={100} />

        </div>
    );

}


/* ======================================================
   13. FORM SKELETON
   ====================================================== */

export function FormSkeleton({
    fields = 6,
}) {

    return (
        <div className="gs-skeleton-form">

            {Array.from({ length: fields }, (_, index) => (

                <div
                    key={index}
                    className="gs-skeleton-form-field"
                >

                    <Skeleton
                        width="45%"
                        height={12}
                    />

                    <Skeleton
                        height={44}
                        radius="10px"
                    />

                </div>

            ))}

        </div>
    );

}


/* ======================================================
   14. DASHBOARD SKELETON
   ====================================================== */

export function DashboardSkeleton() {

    return (
        <div className="gs-skeleton-page">

            <div
                className="gs-skeleton-content"
                aria-hidden="true"
            >

                <Skeleton
                    height={180}
                    radius="20px"
                />

                <StatsGridSkeleton count={4} />

                <div className="gs-skeleton-chart-grid">

                    <ChartSkeleton type="pie" />

                    <ChartSkeleton type="bar" />

                </div>

                <TableSkeleton
                    rows={5}
                    columns={6}
                />

            </div>

            <span
                className="gs-skeleton-sr-only"
                role="status"
            >
                Loading dashboard.
            </span>

        </div>
    );

}


/* ======================================================
   15. MANAGEMENT PAGE SKELETON
   ====================================================== */

export function ManagementSkeleton({
    mode = "table",
    stats = 4,
    cards = 6,
    rows = 6,
    columns = 7,
    showImage = false,
    showCharts = false,
    label = "Loading records.",
}) {

    return (
        <div className="gs-skeleton-page">

            <div
                className="gs-skeleton-content"
                aria-hidden="true"
            >

                <PageHeaderSkeleton />

                {stats > 0 && (

                    <StatsGridSkeleton count={stats} />

                )}

                {showCharts && (

                    <div className="gs-skeleton-chart-grid">

                        <ChartSkeleton type="pie" />

                        <ChartSkeleton type="bar" />

                    </div>

                )}

                <ToolbarSkeleton />

                {mode === "cards" ? (

                    <CardGridSkeleton
                        count={cards}
                        showImage={showImage}
                    />

                ) : (

                    <TableSkeleton
                        rows={rows}
                        columns={columns}
                    />

                )}

            </div>

            <span
                className="gs-skeleton-sr-only"
                role="status"
            >
                {label}
            </span>

        </div>
    );

}
