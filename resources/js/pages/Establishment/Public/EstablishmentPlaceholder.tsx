export default function EstablishmentPlaceholder({ type, className }: { type: 'hotel' | 'resort'; className: string }) {
    return (
        <svg aria-hidden="true" viewBox="0 0 320 180" className={className} style={{ backgroundColor: '#fff1df' }}>
            <circle cx="209" cy="68" r="33" fill="#ffc68a" />
            <path d="M0 115Q66 74 148 108T320 93V180H0Z" fill="#ffdfba" />
            <path d="M0 131Q114 148 200 117T320 119V180H0Z" fill="#fac495" />
            <g fill="#fff7eb" stroke="#9a4a21" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
                {type === 'hotel' ? (
                    <>
                        <path d="M102 132V80H218V132ZM128 132V50H192V132ZM123 50V43H197V50Z" />
                        <path d="M151 132V110H169V132M160 110V132M144 110L149 102H171L176 110Z" />
                        {[62, 77, 92].map((y) => (
                            <path key={y} d={`M142 ${y}v5m12-5v5m12-5v5m12-5v5`} />
                        ))}
                        <path d="M115 92v6m0 11v6m90-23v6m0 11v6M87 132H233" />
                    </>
                ) : (
                    <>
                        <path d="M103 127Q124 92 108 64M108 64Q90 42 75 67Q94 58 108 64Q82 64 86 87Q95 71 108 64Q127 68 135 82Q132 58 108 64Q127 50 144 57Q126 39 108 64Q112 40 95 36Q105 51 108 64Z" />
                        <path d="M141 126V92H214V126ZM130 92L178 58L226 92ZM167 126V103H188V126M90 126H233" />
                        <path fill="none" d="M113 137q12 6 24 0t24 0t24 0t24 0m-67 10h36" />
                    </>
                )}
            </g>
        </svg>
    );
}
