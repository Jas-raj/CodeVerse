
import { motion, useReducedMotion } from "motion/react";

export default function StatCard({
  title,
  value,
  icon: Icon,
  color = "gold",
  description,
  delay = 0,
}) {
  const reduceMotion = useReducedMotion();

  return (
    <motion.article
      className={`gs-stat-card gs-stat-${color}`}
      initial={
        reduceMotion ? false : { opacity: 0, y: 15 }
      }
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: reduceMotion ? 0 : 0.35,
        delay: reduceMotion ? 0 : delay,
      }}
    >
      <div className="gs-stat-top">

        <div className="gs-stat-icon">
          {Icon && <Icon size={23} strokeWidth={1.8} />}
        </div>

        <span className="gs-stat-indicator" />

      </div>

      <div className="gs-stat-value">
        {value ?? "—"}
      </div>

      <h3 className="gs-stat-title">
        {title}
      </h3>

      {description && (
        <p className="gs-stat-description">
          {description}
        </p>
      )}

    </motion.article>
  );
}
