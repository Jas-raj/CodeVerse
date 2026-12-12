
import {
    ResponsiveContainer,
    AreaChart,
    Area,
    BarChart,
    Bar,
    LineChart,
    Line,
    PieChart,
    Pie,
    Cell,
    CartesianGrid,
    XAxis,
    YAxis,
    Tooltip,
    Legend,
} from "recharts";

import { ChartNoAxesCombined } from "lucide-react";
import { useId } from "react";

import "../styles/reports.css";

const COLORS = [
    "#c9a66b",
    "#2563eb",
    "#16a34a",
    "#ef4444",
    "#8b5cf6",
    "#64748b",
];

export function formatCurrency(value) {
    if (value === null || value === undefined) {
        return "—";
    }

    const number = Number(value);

    if (!Number.isFinite(number)) {
        return "—";
    }

    return new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        maximumFractionDigits: 2,
    }).format(number);
}

export function formatCompactNumber(value) {
    const number = Number(value);

    if (!Number.isFinite(number)) return "—";

    return new Intl.NumberFormat("en-IN", {
        notation: "compact",
        maximumFractionDigits: 1,
    }).format(number);
}

function ChartTooltip({
    active,
    payload,
    label,
    formatter,
}) {
    if (!active || !payload?.length) {
        return null;
    }

    return (
        <div className="gs-report-tooltip">
            {label !== undefined && (
                <strong>{label}</strong>
            )}

            {payload.map((item, index) => (
                <div
                    className="gs-report-tooltip-row"
                    key={`${item.dataKey}-${index}`}
                >
                    <span>
                        <i
                            style={{
                                background:
                                    item.color ||
                                    item.payload?.fill ||
                                    COLORS[index % COLORS.length],
                            }}
                        />

                        {item.name}
                    </span>

                    <strong>
                        {formatter
                            ? formatter(item.value)
                            : item.value}
                    </strong>
                </div>
            ))}
        </div>
    );
}

export default function ReportChart({
    title,
    description,
    type = "area",
    data = [],
    series = [],
    xKey = "date",
    nameKey = "name",
    valueKey = "value",
    height = 300,
    formatter,
    axisFormatter = formatCompactNumber,
    loading = false,
    showLegend = true,
    children,
}) {
    const chartId = useId().replace(/:/g, "");

    const chartData = Array.isArray(data)
        ? data
        : [];

    const pieData = chartData.filter(
        (item) =>
            Number.isFinite(Number(item[valueKey])) &&
            Number(item[valueKey]) > 0
    );

    const isEmpty =
        chartData.length === 0 ||
        (type === "pie" && pieData.length === 0);

    const tooltip = (
        <Tooltip
            content={
                <ChartTooltip formatter={formatter} />
            }
        />
    );

    const axes = (
        <>
            <CartesianGrid
                strokeDasharray="4 4"
                vertical={false}
                stroke="var(--border, #e2e8f0)"
            />

            <XAxis
                dataKey={xKey}
                tick={{
                    fontSize: 11,
                    fill: "var(--text-secondary)",
                }}
                tickLine={false}
                axisLine={false}
                minTickGap={15}
            />

            <YAxis
                tickFormatter={axisFormatter}
                tick={{
                    fontSize: 11,
                    fill: "var(--text-secondary)",
                }}
                tickLine={false}
                axisLine={false}
                width={65}
            />
        </>
    );

    function renderChart() {
        switch (type) {
            case "pie":
                return (
                    <PieChart>
                        <Pie
                            data={pieData}
                            dataKey={valueKey}
                            nameKey={nameKey}
                            innerRadius="55%"
                            outerRadius="78%"
                            paddingAngle={3}
                            stroke="none"
                            isAnimationActive={false}
                        >
                            {pieData.map((item, index) => (
                                <Cell
                                    key={index}
                                    fill={
                                        item.color ||
                                        COLORS[
                                            index % COLORS.length
                                        ]
                                    }
                                />
                            ))}
                        </Pie>

                        {tooltip}

                        {showLegend && <Legend />}
                    </PieChart>
                );

            case "bar":
                return (
                    <BarChart data={chartData}>
                        {axes}
                        {tooltip}

                        {showLegend && <Legend />}

                        {series.map((item, index) => (
                            <Bar
                                key={item.key}
                                dataKey={item.key}
                                name={item.label}
                                fill={
                                    item.color ||
                                    COLORS[
                                        index % COLORS.length
                                    ]
                                }
                                radius={[5, 5, 0, 0]}
                                maxBarSize={45}
                                isAnimationActive={false}
                            />
                        ))}
                    </BarChart>
                );

            case "horizontal-bar":
                return (
                    <BarChart
                        data={chartData}
                        layout="vertical"
                    >
                        <CartesianGrid
                            strokeDasharray="4 4"
                            horizontal={false}
                            stroke="var(--border)"
                        />

                        <XAxis
                            type="number"
                            tickFormatter={axisFormatter}
                            tick={{
                                fontSize: 11,
                                fill: "var(--text-secondary)",
                            }}
                        />

                        <YAxis
                            type="category"
                            dataKey={xKey}
                            width={90}
                            tick={{
                                fontSize: 11,
                                fill: "var(--text-secondary)",
                            }}
                            tickLine={false}
                            axisLine={false}
                        />

                        {tooltip}

                        {showLegend && <Legend />}

                        {series.map((item, index) => (
                            <Bar
                                key={item.key}
                                dataKey={item.key}
                                name={item.label}
                                fill={
                                    item.color ||
                                    COLORS[
                                        index % COLORS.length
                                    ]
                                }
                                radius={[0, 5, 5, 0]}
                                maxBarSize={28}
                                isAnimationActive={false}
                            />
                        ))}
                    </BarChart>
                );

            case "line":
                return (
                    <LineChart data={chartData}>
                        {axes}
                        {tooltip}

                        {showLegend && <Legend />}

                        {series.map((item, index) => (
                            <Line
                                key={item.key}
                                type="monotone"
                                dataKey={item.key}
                                name={item.label}
                                stroke={
                                    item.color ||
                                    COLORS[
                                        index % COLORS.length
                                    ]
                                }
                                strokeWidth={2.5}
                                dot={false}
                                activeDot={{ r: 5 }}
                                isAnimationActive={false}
                            />
                        ))}
                    </LineChart>
                );

            default:
                return (
                    <AreaChart data={chartData}>
                        <defs>
                            {series.map((item, index) => {
                                const color =
                                    item.color ||
                                    COLORS[
                                        index % COLORS.length
                                    ];

                                return (
                                    <linearGradient
                                        key={item.key}
                                        id={`${chartId}-${index}`}
                                        x1="0"
                                        y1="0"
                                        x2="0"
                                        y2="1"
                                    >
                                        <stop
                                            offset="5%"
                                            stopColor={color}
                                            stopOpacity={0.3}
                                        />

                                        <stop
                                            offset="95%"
                                            stopColor={color}
                                            stopOpacity={0.02}
                                        />
                                    </linearGradient>
                                );
                            })}
                        </defs>

                        {axes}
                        {tooltip}

                        {showLegend && <Legend />}

                        {series.map((item, index) => (
                            <Area
                                key={item.key}
                                type="monotone"
                                dataKey={item.key}
                                name={item.label}
                                stroke={
                                    item.color ||
                                    COLORS[
                                        index % COLORS.length
                                    ]
                                }
                                strokeWidth={2.5}
                                fill={
                                    `url(#${chartId}-${index})`
                                }
                                isAnimationActive={false}
                            />
                        ))}
                    </AreaChart>
                );
        }
    }

    return (
        <section className="gs-report-chart">
            <div className="gs-report-chart-header">
                <div>
                    <h3>{title}</h3>

                    {description && (
                        <p>{description}</p>
                    )}
                </div>

                {children}
            </div>

            {loading ? (
                <div
                    className="gs-report-chart-empty"
                    style={{ minHeight: height }}
                >
                    Loading chart...
                </div>
            ) : isEmpty ? (
                <div
                    className="gs-report-chart-empty"
                    style={{ minHeight: height }}
                >
                    <ChartNoAxesCombined size={38} />

                    <strong>No data available</strong>

                    <span>
                        Try selecting another date range.
                    </span>
                </div>
            ) : (
                <div
                    className="gs-report-chart-body"
                    style={{
                        width: "100%",
                        minWidth: 0,
                        height,
                    }}
                >
                    <ResponsiveContainer
                        width="100%"
                        height="100%"
                    >
                        {renderChart()}
                    </ResponsiveContainer>
                </div>
            )}
        </section>
    );
}
