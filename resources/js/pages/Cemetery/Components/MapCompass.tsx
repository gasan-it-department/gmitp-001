export default function MapCompass({ compactOnMobile = false }: { compactOnMobile?: boolean }) {
    return (
        <div
            role="img"
            aria-label="Map orientation: north up, east right, south down, west left"
            className="pointer-events-none absolute top-3 right-3 z-10 rounded-md border border-slate-200 bg-white p-1 text-slate-900 shadow-sm"
        >
            {compactOnMobile && (
                <svg aria-hidden="true" viewBox="0 0 32 32" className="size-8 md:hidden">
                    <text x="16" y="10" textAnchor="middle" fill="currentColor" className="text-[10px] font-semibold">
                        N
                    </text>
                    <path d="M16 13 24 29 16 25 8 29Z" fill="currentColor" />
                </svg>
            )}
            <svg aria-hidden="true" viewBox="0 0 64 64" className={compactOnMobile ? 'hidden size-16 md:block' : 'size-16'}>
                <path d="M32 14 36 28 50 32 36 36 32 50 28 36 14 32 28 28Z" fill="#94a3b8" />
                <path d="M32 14 36 28 32 32 28 28Z" fill="currentColor" />
                <g fill="currentColor" textAnchor="middle" className="text-[11px] font-semibold">
                    <text x="32" y="11">
                        N
                    </text>
                    <text x="57" y="36">
                        E
                    </text>
                    <text x="32" y="61">
                        S
                    </text>
                    <text x="7" y="36">
                        W
                    </text>
                </g>
            </svg>
        </div>
    );
}
