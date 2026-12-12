
import { useEffect, useState } from "react";


/* ======================================================
   GRANDSTAY INITIAL LOADING HOOK
   ====================================================== */

export default function useInitialLoading(
    loading,
    hasError = false
) {

    const [hasSettled, setHasSettled] =
        useState(false);


    useEffect(() => {

        if (!loading || hasError) {

            setHasSettled(true);

        }

    }, [loading, hasError]);


    const isInitialLoading =

        Boolean(loading) &&
        !hasSettled &&
        !hasError;


    const isRefreshing =

        Boolean(loading) &&
        hasSettled &&
        !hasError;


    return {

        isInitialLoading,

        isRefreshing,

        hasSettled,

    };

}
