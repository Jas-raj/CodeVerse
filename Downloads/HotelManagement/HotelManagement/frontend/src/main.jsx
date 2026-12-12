
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import "./index.css";
import "./styles/management.css";

import App from "./App.jsx";

// Fonts
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/700.css";

import "@fontsource/playfair-display/500.css";
import "@fontsource/playfair-display/600.css";

// Temporarily disable conflicting global styles
// import "./styles/responsive-index.css";
// import "./styles/interactions.css";

// Global chart correction
import "./styles/chart-fix.css";

createRoot(document.getElementById("root")).render(
    <StrictMode>
        <App />
    </StrictMode>
);
