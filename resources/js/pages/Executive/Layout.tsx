import AppLayout from '@/layouts/App/AppLayout';
import { Head } from '@inertiajs/react';
import type { ReactNode } from 'react';

export default function ExecutiveLayout({ title, actions, children }: { title: string; actions: ReactNode; children: ReactNode }) {
    return (
        <AppLayout>
            <Head title={'Executive Dashboard | ' + title} />
            <main className="@container/report min-w-0 flex-1 bg-[#f6f8f7] px-4 py-6 text-sm text-[#233e36] sm:px-6 lg:p-8">
                <div className="mx-auto max-w-7xl space-y-5 [overflow-wrap:anywhere]">
                    <header className="flex flex-wrap items-center justify-between gap-4">
                        <div>
                            <p className="mb-1 text-xs font-medium text-[#537166]">Executive Dashboard</p>
                            <h1 className="text-2xl font-semibold">{title}</h1>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 [&>*]:shadow-none">{actions}</div>
                    </header>
                    {children}
                </div>
            </main>
        </AppLayout>
    );
}
