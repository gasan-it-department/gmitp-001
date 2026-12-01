import type { ReactNode } from 'react';
import { CemeteryWorkspaceHeading } from '../../Components/CemeteryWorkspaceHeading';
import './decedent-workspace.css';

export function DecedentWorkspaceHeading({ title, description, children }: { title: string; description: string; children?: ReactNode }) {
    return (
        <CemeteryWorkspaceHeading area="Decedent records" title={title} description={description}>
            {children}
        </CemeteryWorkspaceHeading>
    );
}
