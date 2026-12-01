export const plotCaptureAccuracyGoal = 5;
const refinementTimeMs = 8_000;

export function readPlotLocation(
    geolocation: Geolocation,
    signal: AbortSignal,
    callbacks: {
        onImprove: (accuracy: number) => void;
        onFix: (coords: GeolocationCoordinates) => void;
        onError: (permissionDenied: boolean) => void;
    },
) {
    if (signal.aborted) return;

    let best: GeolocationCoordinates | undefined;
    let watchId: number | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;
    const stop = () => {
        if (stopped) return;
        stopped = true;
        clearTimeout(timer);
        if (watchId !== undefined) geolocation.clearWatch(watchId);
        signal.removeEventListener('abort', stop);
    };
    const finish = () => {
        if (stopped || !best) return;
        stop();
        callbacks.onFix(best);
    };

    signal.addEventListener('abort', stop, { once: true });
    watchId = geolocation.watchPosition(
        ({ coords }) => {
            if (stopped || (best && coords.accuracy >= best.accuracy)) return;
            best = coords;
            if (coords.accuracy <= plotCaptureAccuracyGoal) {
                finish();
                return;
            }

            // Allow a coarse first fix to improve without making the user wait indefinitely.
            timer ??= setTimeout(finish, refinementTimeMs);
            callbacks.onImprove(coords.accuracy);
        },
        ({ code }) => {
            if (stopped || (best && code !== 1)) return;
            stop();
            callbacks.onError(code === 1);
        },
        { enableHighAccuracy: true, maximumAge: 0, timeout: 15_000 },
    );
    if (stopped) geolocation.clearWatch(watchId);
}
