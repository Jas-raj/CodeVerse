
import {
    useState,
    useEffect,
    useRef,
    useCallback,
} from "react";


export default function useBackgroundRefresh({
    fetcher,
    initialData = null,
    interval = 60000,
    enabled = true,
    paused = false,
}) {

    const [data, setData] = useState(initialData);

    const [loading, setLoading] = useState(enabled);

    const [hasLoaded, setHasLoaded] = useState(false);

    const [error, setError] = useState(null);

    const [refreshError, setRefreshError] = useState(null);

    const [lastUpdated, setLastUpdated] = useState(null);


    const fetcherRef = useRef(fetcher);

    const controllerRef = useRef(null);

    const requestIdRef = useRef(0);

    const hasLoadedRef = useRef(false);

    const mountedRef = useRef(false);

    const enabledRef = useRef(enabled);

    const pausedRef = useRef(paused);


    /* Update current configuration */

    useEffect(() => {

        fetcherRef.current = fetcher;

        enabledRef.current = enabled;

        pausedRef.current = paused;

    }, [fetcher, enabled, paused]);


    /* Cancel the current request */

    const cancel = useCallback(() => {

        requestIdRef.current += 1;

        controllerRef.current?.abort();

        controllerRef.current = null;

        if (mountedRef.current) {

            setLoading(false);

        }

    }, []);


    /* Execute an API request */

    const refresh = useCallback(async ({
        background = false,
    } = {}) => {

        if (
            !mountedRef.current ||
            !enabledRef.current
        ) {

            return;

        }


        if (
            background &&
            (
                pausedRef.current ||
                document.hidden ||
                controllerRef.current
            )
        ) {

            return;

        }


        /* Cancel any previous request */

        controllerRef.current?.abort();


        const controller = new AbortController();

        controllerRef.current = controller;


        const requestId = ++requestIdRef.current;


        setLoading(true);

        setError(null);

        setRefreshError(null);


        try {

            const result = await fetcherRef.current({
                signal: controller.signal,
            });


            /* Ignore outdated responses */

            if (
                !mountedRef.current ||
                controller.signal.aborted ||
                requestId !== requestIdRef.current
            ) {

                return;

            }


            setData(result);

            hasLoadedRef.current = true;

            setHasLoaded(true);

            setLastUpdated(new Date());

            setError(null);

            setRefreshError(null);


            return result;

        } catch (requestError) {

            if (
                !mountedRef.current ||
                controller.signal.aborted ||
                requestId !== requestIdRef.current
            ) {

                return;

            }


            const message =

                requestError?.response?.data?.detail ||

                requestError?.message ||

                "Unable to load records.";


            if (hasLoadedRef.current) {

                setRefreshError(message);

            } else {

                setError(message);

            }

        } finally {

            if (
                mountedRef.current &&
                requestId === requestIdRef.current
            ) {

                controllerRef.current = null;

                setLoading(false);

            }

        }

    }, []);


    /* Initial request and cleanup */

    useEffect(() => {

        mountedRef.current = true;


        if (enabled) {

            refresh();

        } else {

            setLoading(false);

        }


        return () => {

            mountedRef.current = false;

            requestIdRef.current += 1;

            controllerRef.current?.abort();

            controllerRef.current = null;

        };

    }, [enabled, refresh]);


    /* Automatic background refresh */

    useEffect(() => {

        if (
            !enabled ||
            paused ||
            interval <= 0
        ) {

            return;

        }


        const timer = window.setInterval(() => {

            refresh({
                background: true,
            });

        }, interval);


        return () => {

            window.clearInterval(timer);

        };

    }, [
        enabled,
        paused,
        interval,
        refresh,
    ]);


    /* Derived loading states */

    const isInitialLoading =

        enabled &&
        loading &&
        !hasLoaded &&
        !error;


    const isRefreshing =

        loading &&
        hasLoaded;


    return {

        data,

        setData,

        loading,

        hasLoaded,

        isInitialLoading,

        isRefreshing,

        error,

        refreshError,

        lastUpdated,

        refresh,

        cancel,

    };

}
