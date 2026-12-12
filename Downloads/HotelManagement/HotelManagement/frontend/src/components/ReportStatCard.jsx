
import { motion, useReducedMotion } from "motion/react";
import { TrendingUp, TrendingDown } from "lucide-react";

import "../styles/reports.css";

export default function ReportStatCard({
    title,
    value,
    icon: Icon,
    color = "gold",
    description,
    change = null,
    delay = 0,
}) {
    const reduceMotion = useReducedMotion();

    const hasChange =
        change !== null &&
        change !== undefined &&
        Number.isFinite(Number(change));

    const positive = Number(change) >= 0;

    return (
        <motion.article
            className="gs-report-stat-card"
            initial={
                reduceMotion
                    ? false
                    : { opacity: 0, y: 12 }
            }
            animate={{ opacity: 1, y: 0 }}
            transition={{
                duration: reduceMotion ? 0 : 0.3,
                delay: reduceMotion ? 0 : delay,
            }}
        >
            <div className="gs-report-stat-top">
                <div className="gs-report-stat-content">
                    <span className="gs-report-stat-label">
                        {title}
                    </span>

                    <h2>{value ?? "—"}</h2>
                </div>

                {Icon && (
                    <div
                        className={
                            `gs-report-stat-icon ${color}`
                        }
                    >
                        <Icon size={23} />
                    </div>
                )}
            </div>

            {(description || hasChange) && (
                <div className="gs-report-stat-footer">
                    {hasChange && (
                        <span
                            className={
                                `gs-report-change ${
                                    positive
                                        ? "positive"
                                        : "negative"
                                }`
                            }
                        >
                            {positive ? (
                                <TrendingUp size={15} />
                            ) : (
                                <TrendingDown size={15} />
                            )}

                            {positive ? "+" : ""}
                            {Number(change).toFixed(1)}%
                        </span>
                    )}

                    {description && (
                        <span>{description}</span>
                    )}
                </div>
            )}
        </motion.article>
    );
}
