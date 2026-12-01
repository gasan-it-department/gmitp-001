import type { ReactNode } from 'react';
import './cemetery-workspace.css';

export function CemeteryWorkspaceHeading({
    area,
    title,
    description,
    children,
}: {
    area: string;
    title: string;
    description: string;
    children?: ReactNode;
}) {
    return (
        <header className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 wrap-anywhere">
                <p className="text-[11px] font-bold tracking-[0.12em] text-[#1c5b50] uppercase">Cemetery operations / {area}</p>
                <h1 className="cemetery-workspace-title">{title}</h1>
                <p className="text-sm text-[#52665c]">{description}</p>
            </div>
            {children}
        </header>
    );
}
