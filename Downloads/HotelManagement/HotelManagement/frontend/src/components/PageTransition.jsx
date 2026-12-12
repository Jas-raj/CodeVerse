
import "../styles/transitions.css";

export default function PageTransition({ children }) {
    return (
        <div className="gs-page-transition">
            {children}
        </div>
    );
}
