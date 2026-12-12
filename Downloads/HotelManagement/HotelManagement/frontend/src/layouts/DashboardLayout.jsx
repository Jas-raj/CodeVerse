
import { useState, useEffect, useRef } from "react";

import { Outlet, useLocation } from "react-router-dom";

import Sidebar from "../components/Sidebar";
import Header from "../components/Header";
import PageTransition from "../components/PageTransition";

import "../styles/theme.css";
import "../styles/layout.css";


export default function DashboardLayout() {

    /* ==================================================
       1. ROUTER
       ================================================== */

    const location = useLocation();


    /* ==================================================
       2. DESKTOP SIDEBAR STATE
       ================================================== */

    const [collapsed, setCollapsed] = useState(() => {

        return (
            localStorage.getItem(
                "grandstay-sidebar-collapsed"
            ) === "true"
        );

    });


    /* ==================================================
       3. MOBILE SIDEBAR STATE
       ================================================== */

    const [mobileOpen, setMobileOpen] = useState(false);

    const mobileDialogRef = useRef(null);


    /* ==================================================
       4. SIDEBAR PREFERENCE PERSISTENCE
       ================================================== */

    useEffect(() => {

        localStorage.setItem(
            "grandstay-sidebar-collapsed",
            String(collapsed)
        );

    }, [collapsed]);


    /* ==================================================
       5. DESKTOP SIDEBAR TOGGLE
       ================================================== */

    const toggleSidebar = () => {

        setCollapsed((previous) => !previous);

    };


    /* ==================================================
       6. MOBILE NAVIGATION HANDLERS
       ================================================== */

    const openMobileMenu = () => {

        setMobileOpen(true);

    };


    const closeMobileMenu = () => {

        setMobileOpen(false);

    };


    /* ==================================================
       7. CLOSE MOBILE SIDEBAR ON NAVIGATION
       ================================================== */

    useEffect(() => {

        setMobileOpen(false);

    }, [location.pathname]);


    /* ==================================================
       8. NATIVE MOBILE DIALOG MANAGEMENT
       ================================================== */

    useEffect(() => {

        const dialog = mobileDialogRef.current;

        if (!dialog) {

            return;

        }

        if (mobileOpen && !dialog.open) {

            dialog.showModal();

        }

        if (!mobileOpen && dialog.open) {

            dialog.close();

        }

    }, [mobileOpen]);


    /* ==================================================
       9. CLOSE MOBILE SIDEBAR ON DESKTOP RESIZE
       ================================================== */

    useEffect(() => {

        const mediaQuery = window.matchMedia(
            "(min-width: 901px)"
        );

        const handleResize = (event) => {

            if (event.matches) {

                setMobileOpen(false);

            }

        };

        handleResize(mediaQuery);

        mediaQuery.addEventListener(
            "change",
            handleResize
        );

        return () => {

            mediaQuery.removeEventListener(
                "change",
                handleResize
            );

        };

    }, []);


    /* ==================================================
       10. APPLICATION LAYOUT
       ================================================== */

    return (

        <div
            className={
                `gs-app-layout ${
                    collapsed
                        ? "gs-layout-collapsed"
                        : ""
                }`
            }
        >

            {/* ==========================================
                DESKTOP SIDEBAR
                ========================================== */}

            <aside className="gs-app-sidebar">

                <Sidebar

                    collapsed={collapsed}

                    onToggle={toggleSidebar}

                />

            </aside>


            {/* ==========================================
                MAIN WORKSPACE
                ========================================== */}

            <div className="gs-app-workspace">


                {/* GLOBAL HEADER */}

                <Header

                    collapsed={collapsed}

                    onToggle={toggleSidebar}

                    onMobileMenu={openMobileMenu}

                />


                {/* ANIMATED PAGE CONTENT */}

                <div className="gs-app-content">

                    <PageTransition
                        key={location.pathname}
                    >

                        <Outlet />

                    </PageTransition>

                </div>

            </div>


            {/* ==========================================
                MOBILE SIDEBAR DRAWER
                ========================================== */}

            <dialog

                ref={mobileDialogRef}

                className="gs-mobile-sidebar-dialog"

                aria-label="Mobile navigation"

                onCancel={(event) => {

                    event.preventDefault();

                    closeMobileMenu();

                }}

                onClose={closeMobileMenu}

                onClick={(event) => {

                    if (
                        event.target ===
                        event.currentTarget
                    ) {

                        closeMobileMenu();

                    }

                }}

            >

                <div className="gs-mobile-sidebar-content">

                    <Sidebar

                        collapsed={false}

                        mobile={true}

                        onNavigate={closeMobileMenu}

                    />

                </div>

            </dialog>

        </div>

    );

}
