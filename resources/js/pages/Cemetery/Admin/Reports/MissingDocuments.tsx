import {
    DecedentDocumentTypeValue,
    DecedentIntermentStatusFilterValue,
    MissingDocumentsReportFilters,
    MissingDocumentsReportRow,
    RegistrationStatusValue,
    SelectOption,
    VitalRecordTypeValue,
} from '@/Core/Types/Cemetery/cemetery';
import { MunicipalityType } from '@/Core/Types/Municipality/MunicipalityTypes';
import { PaginatedResponse } from '@/Core/Types/Utility/pagination';
import AppLayout from '@/layouts/App/AppLayout';
import { Head } from '@inertiajs/react';
import { useState } from 'react';
import { exportUrl, FilterPanel, formatBlank, ReportHeader, ReportResults, ReportSelect, SummaryCards, visitReport } from './Components';

interface Props {
    municipality: MunicipalityType;
    rows: PaginatedResponse<MissingDocumentsReportRow>;
    summary: { total: number; interred: number; unassigned: number; authorized: number };
    filters: MissingDocumentsReportFilters;
    registration_status_options: SelectOption<RegistrationStatusValue>[];
    vital_record_type_options: SelectOption<VitalRecordTypeValue>[];
    document_type_options: (SelectOption<DecedentDocumentTypeValue> & { restricted: boolean })[];
    interment_status_options: SelectOption<DecedentIntermentStatusFilterValue>[];
}

export default function MissingDocuments({
    municipality,
    rows,
    summary,
    filters,
    registration_status_options,
    vital_record_type_options,
    document_type_options,
    interment_status_options,
}: Props) {
    const [form, setForm] = useState<MissingDocumentsReportFilters>(filters);
    const path = `/${municipality.slug}/cemetery/admin/reports/missing-documents`;
    const exportPath = `${path}/export`;

    return (
        <AppLayout>
            <Head title="Missing Documents Report" />
            <div className="cemetery-workspace space-y-4 sm:space-y-6">
                <ReportHeader
                    title="Missing Documents Report"
                    description="Follow up decedent records whose required cemetery documents are not yet attached."
                    backHref={`/${municipality.slug}/cemetery/admin/reports`}
                    exportHref={exportUrl(exportPath, filters)}
                />

                <SummaryCards
                    items={[
                        { label: 'Rows', value: summary.total },
                        { label: 'Interred', value: summary.interred, tone: 'emerald' },
                        { label: 'Unassigned', value: summary.unassigned, tone: 'amber' },
                        { label: 'Authorized Pending', value: summary.authorized, tone: 'sky' },
                    ]}
                />

                <FilterPanel
                    onApply={() => visitReport(path, form)}
                    onClear={() => visitReport(path, { registration_status: 'verified', per_page: form.per_page })}
                >
                    <ReportSelect
                        label="Registration Status"
                        value={form.registration_status}
                        options={registration_status_options}
                        onChange={(registration_status) =>
                            setForm({ ...form, registration_status: registration_status as RegistrationStatusValue | null })
                        }
                    />
                    <ReportSelect
                        label="Vital Record Type"
                        value={form.vital_record_type}
                        options={vital_record_type_options}
                        onChange={(vital_record_type) => setForm({ ...form, vital_record_type: vital_record_type as VitalRecordTypeValue | null })}
                    />
                    <ReportSelect
                        label="Missing Document"
                        value={form.missing_document_type}
                        options={document_type_options}
                        onChange={(missing_document_type) =>
                            setForm({ ...form, missing_document_type: missing_document_type as DecedentDocumentTypeValue | null })
                        }
                    />
                    <ReportSelect
                        label="Interment Status"
                        value={form.interment_status}
                        options={interment_status_options}
                        onChange={(interment_status) =>
                            setForm({ ...form, interment_status: interment_status as DecedentIntermentStatusFilterValue | null })
                        }
                    />
                </FilterPanel>

                <ReportResults
                    rows={rows}
                    rowKey={(row) => row.decedent_id}
                    emptyMessage="No missing-document records match the current filters."
                    columns={[
                        { label: 'Decedent', render: (row) => row.decedent_name },
                        { label: 'Registry No.', render: (row) => formatBlank(row.registry_number) },
                        { label: 'Vital Type', render: (row) => formatBlank(row.vital_record_type_label) },
                        { label: 'Interment', render: (row) => row.interment_status_label },
                        { label: 'Location', render: (row) => formatBlank(row.location_label) },
                        { label: 'Missing Documents', render: (row) => row.missing_documents_label },
                        {
                            label: 'Pending Authorization',
                            render: (row) =>
                                row.pending_document_reason ? `${row.pending_document_reason} / ${row.pending_document_reference ?? '-'}` : '-',
                        },
                    ]}
                />
            </div>
        </AppLayout>
    );
}
