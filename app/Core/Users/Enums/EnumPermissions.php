<?php

namespace App\Core\Users\Enums;

/**
 * Single source of truth for every admin permission string.
 *
 * Naming convention: `{module}.{ability}` (snake_case module = its Core folder).
 *  - `access`  -> umbrella switch: may the admin enter the module at all
 *               (menu visibility + route-group entry).
 *  - verbs     -> `view` / `create` / `update` / `delete` (+ module-specific verbs
 *               such as `bug.escalate`) gate individual actions WITHIN a module.
 *
 * Adding a permission post-deploy is safe & idempotent: add a case here, then run
 *   php artisan db:seed --class=Database\Seeders\PermissionSeeder
 *   php artisan permission:cache-reset
 * `firstOrCreate` only inserts the new row; existing grants are untouched.
 * See docs/permissions.md for the full procedure.
 */
enum EnumPermissions: string
{
    // action center
    case ACTION_CENTER_ACCESS = 'action_center.access';
    case ACTION_CENTER_BENEFICIARIES_VIEW = 'action_center.beneficiaries.view';
    case ACTION_CENTER_BENEFICIARIES_MANAGE = 'action_center.beneficiaries.manage';
    case ACTION_CENTER_BENEFICIARIES_VERIFY = 'action_center.beneficiaries.verify';
    case ACTION_CENTER_BENEFICIARIES_CORRECT = 'action_center.beneficiaries.correct';
    case ACTION_CENTER_REQUESTS_VIEW = 'action_center.requests.view';
    case ACTION_CENTER_REQUESTS_INTAKE = 'action_center.requests.intake';
    case ACTION_CENTER_REQUESTS_PROCESS = 'action_center.requests.process';
    case ACTION_CENTER_REQUESTS_VERIFY = 'action_center.requests.verify';
    case ACTION_CENTER_REQUESTS_DECIDE = 'action_center.requests.decide';
    case ACTION_CENTER_REQUESTS_DISBURSE = 'action_center.requests.disburse';
    case ACTION_CENTER_REQUESTS_RELEASE = 'action_center.requests.release';
    case ACTION_CENTER_REQUESTS_CORRECT = 'action_center.requests.correct';
    case ACTION_CENTER_REPORTS_VIEW = 'action_center.reports.view';
    case ACTION_CENTER_SETTINGS_MANAGE = 'action_center.settings.manage';

    // goods distribution
    case EXECUTIVE_ACCESS = 'executive.access';
    case EXECUTIVE_GOODS_VIEW = 'executive.goods_distribution.view';
    case GOODS_DISTRIBUTION_ACCESS = 'goods_distribution.access';
    case GOODS_DISTRIBUTION_INVENTORY_VIEW = 'goods_distribution.inventory.view';
    case GOODS_DISTRIBUTION_INVENTORY_MANAGE = 'goods_distribution.inventory.manage';
    case GOODS_DISTRIBUTION_INVENTORY_ADJUST = 'goods_distribution.inventory.adjust';
    case GOODS_DISTRIBUTION_REQUESTS_VIEW = 'goods_distribution.requests.view';
    case GOODS_DISTRIBUTION_REQUESTS_INTAKE = 'goods_distribution.requests.intake';
    case GOODS_DISTRIBUTION_REQUESTS_PROCESS = 'goods_distribution.requests.process';
    case GOODS_DISTRIBUTION_REQUESTS_DECIDE = 'goods_distribution.requests.decide';
    case GOODS_DISTRIBUTION_REQUESTS_RELEASE = 'goods_distribution.requests.release';
    case GOODS_DISTRIBUTION_DISPOSALS_VIEW = 'goods_distribution.disposals.view';
    case GOODS_DISTRIBUTION_DISPOSALS_PREPARE = 'goods_distribution.disposals.prepare';
    case GOODS_DISTRIBUTION_DISPOSALS_APPROVE = 'goods_distribution.disposals.approve';
    case GOODS_DISTRIBUTION_DISPOSALS_DISPOSE = 'goods_distribution.disposals.dispose';
    case GOODS_DISTRIBUTION_BULK_VIEW = 'goods_distribution.bulk_dispatches.view';
    case GOODS_DISTRIBUTION_BULK_PREPARE = 'goods_distribution.bulk_dispatches.prepare';
    case GOODS_DISTRIBUTION_BULK_APPROVE = 'goods_distribution.bulk_dispatches.approve';
    case GOODS_DISTRIBUTION_BULK_DISPATCH = 'goods_distribution.bulk_dispatches.dispatch';
    case GOODS_DISTRIBUTION_BULK_RECONCILE = 'goods_distribution.bulk_dispatches.reconcile';
    case GOODS_DISTRIBUTION_BULK_CORRECT = 'goods_distribution.bulk_dispatches.correct';

    // announcement & events
    case BULLETIN_BOARD_ACCESS = 'bulletin_board.access';

    // community reports
    case COMMUNITY_REPORT_ACCESS = 'community_report.access';

    // support ticket
    case SUPPORT_TICKET_ACCESS = 'support_ticket.access';

    // feedback
    case FEEDBACK_ACCESS = 'feedback.access';

    // municipality settings
    case MUNICIPALITY_SETTINGS_ACCESS = 'municipality_settings.access';

    // public information
    case PUBLIC_INFORMATION_ACCESS = 'public_information.access';

    // tourism
    case TOURISM_ACCESS = 'tourism.access';

    // users
    case USERS_ACCESS = 'users.access';

    // wedding
    case WEDDING_ACCESS = 'wedding.access';

    // cemetery
    case CEMETERY_ACCESS = 'cemetery.access';
    case CEMETERY_MAPS_MANAGE = 'cemetery.maps.manage';
    case CEMETERY_DECEDENTS_VIEW = 'cemetery.decedents.view';
    case CEMETERY_DECEDENTS_MANAGE = 'cemetery.decedents.manage';
    case CEMETERY_DECEDENTS_VERIFY = 'cemetery.decedents.verify';
    case CEMETERY_DECEDENTS_CORRECT = 'cemetery.decedents.correct';
    case CEMETERY_DECEDENTS_OVERRIDE = 'cemetery.decedents.override';
    case CEMETERY_DECEDENTS_DOCUMENTS_VIEW = 'cemetery.decedents.documents.view';

    // government
    case GOVERNMENT_ACCESS = 'government.access';

    // department
    case DEPARTMENT_ACCESS = 'department.access';

    // Public facilities and operating hours.
    case FACILITY_ACCESS = 'facility.access';
    case FACILITY_VIEW = 'facility.view';
    case FACILITY_MANAGE = 'facility.manage';
    case FACILITY_PUBLISH = 'facility.publish';
    case FACILITY_DELETE = 'facility.delete';
    case ESTABLISHMENT_ACCESS = 'establishment.access';
    case ESTABLISHMENT_VIEW = 'establishment.view';
    case ESTABLISHMENT_MANAGE = 'establishment.manage';
    case ESTABLISHMENT_PUBLISH = 'establishment.publish';
    case ESTABLISHMENT_DELETE = 'establishment.delete';

    // --- Reserved for delegation (NOT seeded yet) -------------------------
    // Uncomment + add labels + re-seed when you let municipal admins manage
    // other admins within their own municipality. CreateAdminUseCase already
    // enforces the matching anti-escalation / municipality-lock guards.
    // case USERS_CREATE = 'users.create';
    // case USERS_UPDATE = 'users.update';
    // case USERS_DELETE = 'users.delete';
    // ---------------------------------------------------------------------

    public function label(): string
    {
        return match ($this) {
            self::ACTION_CENTER_ACCESS => 'Action Center',
            self::ACTION_CENTER_BENEFICIARIES_VIEW => 'Action Center - View Beneficiaries',
            self::ACTION_CENTER_BENEFICIARIES_MANAGE => 'Action Center - Manage Beneficiaries',
            self::ACTION_CENTER_BENEFICIARIES_VERIFY => 'Action Center - Verify Beneficiaries',
            self::ACTION_CENTER_BENEFICIARIES_CORRECT => 'Action Center - Correct Beneficiary Records',
            self::ACTION_CENTER_REQUESTS_VIEW => 'Action Center - View Assistance Requests',
            self::ACTION_CENTER_REQUESTS_INTAKE => 'Action Center - Intake Assistance Requests',
            self::ACTION_CENTER_REQUESTS_PROCESS => 'Action Center - MSWD Assessment / Document Preparation',
            self::ACTION_CENTER_REQUESTS_VERIFY => 'Action Center - Verify Assistance Requests',
            self::ACTION_CENTER_REQUESTS_DECIDE => 'Action Center - Approve or Reject Requests',
            self::ACTION_CENTER_REQUESTS_DISBURSE => 'Action Center - Prepare Assistance Disbursements',
            self::ACTION_CENTER_REQUESTS_RELEASE => 'Action Center - Release Assistance',
            self::ACTION_CENTER_REQUESTS_CORRECT => 'Action Center - Correct Approved Request Data',
            self::ACTION_CENTER_REPORTS_VIEW => 'Action Center - View Reports',
            self::ACTION_CENTER_SETTINGS_MANAGE => 'Action Center - Manage Assistance Settings',
            self::EXECUTIVE_ACCESS => 'Executive Dashboard',
            self::EXECUTIVE_GOODS_VIEW => 'Executive Dashboard - View Goods Distribution',
            self::GOODS_DISTRIBUTION_ACCESS => 'Goods Distribution',
            self::GOODS_DISTRIBUTION_INVENTORY_VIEW => 'Goods Distribution - View Inventory',
            self::GOODS_DISTRIBUTION_INVENTORY_MANAGE => 'Goods Distribution - Manage Setup and Receive Stock',
            self::GOODS_DISTRIBUTION_INVENTORY_ADJUST => 'Goods Distribution - Adjust and Reverse Stock',
            self::GOODS_DISTRIBUTION_REQUESTS_VIEW => 'Goods Distribution - View Distribution Requests',
            self::GOODS_DISTRIBUTION_REQUESTS_INTAKE => 'Goods Distribution - Encode Distribution Requests',
            self::GOODS_DISTRIBUTION_REQUESTS_PROCESS => 'Goods Distribution - Review Requests and Documents',
            self::GOODS_DISTRIBUTION_REQUESTS_DECIDE => 'Goods Distribution - Approve, Return Approved, or Cancel Requests',
            self::GOODS_DISTRIBUTION_REQUESTS_RELEASE => 'Goods Distribution - Record Goods Handover',
            self::GOODS_DISTRIBUTION_DISPOSALS_VIEW => 'Goods Distribution - View disposals',
            self::GOODS_DISTRIBUTION_DISPOSALS_PREPARE => 'Goods Distribution - Prepare disposals',
            self::GOODS_DISTRIBUTION_DISPOSALS_APPROVE => 'Goods Distribution - Approve disposals',
            self::GOODS_DISTRIBUTION_DISPOSALS_DISPOSE => 'Goods Distribution - Confirm physical disposal',
            self::GOODS_DISTRIBUTION_BULK_VIEW => 'Goods Distribution - View Bulk Dispatches',
            self::GOODS_DISTRIBUTION_BULK_PREPARE => 'Goods Distribution - Prepare Bulk Dispatches',
            self::GOODS_DISTRIBUTION_BULK_APPROVE => 'Goods Distribution - Approve Bulk Dispatches',
            self::GOODS_DISTRIBUTION_BULK_DISPATCH => 'Goods Distribution - Dispatch Bulk Goods',
            self::GOODS_DISTRIBUTION_BULK_RECONCILE => 'Goods Distribution - Reconcile Bulk Goods and Returns',
            self::GOODS_DISTRIBUTION_BULK_CORRECT => 'Goods Distribution - Correct Bulk Reconciliation',
            self::BULLETIN_BOARD_ACCESS => 'Bulletin Board',
            self::COMMUNITY_REPORT_ACCESS => 'Community Reporting',
            self::SUPPORT_TICKET_ACCESS => 'Support & Help Desk',
            self::FEEDBACK_ACCESS => 'Feedback & Suggestions',
            self::MUNICIPALITY_SETTINGS_ACCESS => 'Municipality Settings',
            self::PUBLIC_INFORMATION_ACCESS => 'Awards & Public Info',
            self::TOURISM_ACCESS => 'Tourism Module',
            self::USERS_ACCESS => 'User Management',
            self::WEDDING_ACCESS => 'Wedding Management',
            self::CEMETERY_ACCESS => 'Cemetery Management',
            self::CEMETERY_MAPS_MANAGE => 'Cemetery - Manage Map',
            self::CEMETERY_DECEDENTS_VIEW => 'Cemetery - View Decedents',
            self::CEMETERY_DECEDENTS_MANAGE => 'Cemetery - Manage Decedents',
            self::CEMETERY_DECEDENTS_VERIFY => 'Cemetery - Verify Decedents',
            self::CEMETERY_DECEDENTS_CORRECT => 'Cemetery - Correct Decedents',
            self::CEMETERY_DECEDENTS_OVERRIDE => 'Cemetery - Readiness Override',
            self::CEMETERY_DECEDENTS_DOCUMENTS_VIEW => 'Cemetery - View Documents',
            self::GOVERNMENT_ACCESS => 'Government Management',
            self::DEPARTMENT_ACCESS => 'Department Management',
            self::FACILITY_ACCESS => 'Public Facilities',
            self::FACILITY_VIEW => 'Facilities - View',
            self::FACILITY_MANAGE => 'Facilities - Manage Details and Schedules',
            self::FACILITY_PUBLISH => 'Facilities - Publish',
            self::FACILITY_DELETE => 'Facilities - Delete',
            self::ESTABLISHMENT_ACCESS => 'Establishments',
            self::ESTABLISHMENT_VIEW => 'Establishments - View',
            self::ESTABLISHMENT_MANAGE => 'Establishments - Manage Listings',
            self::ESTABLISHMENT_PUBLISH => 'Establishments - Publish',
            self::ESTABLISHMENT_DELETE => 'Establishments - Delete',
        };
    }

    public function module(): EnumPermissionModule
    {
        return match ($this) {
            self::ACTION_CENTER_ACCESS,
            self::ACTION_CENTER_BENEFICIARIES_VIEW,
            self::ACTION_CENTER_BENEFICIARIES_MANAGE,
            self::ACTION_CENTER_BENEFICIARIES_VERIFY,
            self::ACTION_CENTER_BENEFICIARIES_CORRECT,
            self::ACTION_CENTER_REQUESTS_VIEW,
            self::ACTION_CENTER_REQUESTS_INTAKE,
            self::ACTION_CENTER_REQUESTS_PROCESS,
            self::ACTION_CENTER_REQUESTS_VERIFY,
            self::ACTION_CENTER_REQUESTS_DECIDE,
            self::ACTION_CENTER_REQUESTS_DISBURSE,
            self::ACTION_CENTER_REQUESTS_RELEASE,
            self::ACTION_CENTER_REQUESTS_CORRECT,
            self::ACTION_CENTER_REPORTS_VIEW,
            self::ACTION_CENTER_SETTINGS_MANAGE => EnumPermissionModule::ACTION_CENTER,
            self::EXECUTIVE_ACCESS, self::EXECUTIVE_GOODS_VIEW => EnumPermissionModule::EXECUTIVE,
            self::GOODS_DISTRIBUTION_ACCESS,
            self::GOODS_DISTRIBUTION_INVENTORY_VIEW,
            self::GOODS_DISTRIBUTION_INVENTORY_MANAGE,
            self::GOODS_DISTRIBUTION_INVENTORY_ADJUST,
            self::GOODS_DISTRIBUTION_REQUESTS_VIEW,
            self::GOODS_DISTRIBUTION_REQUESTS_INTAKE,
            self::GOODS_DISTRIBUTION_REQUESTS_PROCESS,
            self::GOODS_DISTRIBUTION_REQUESTS_DECIDE,
            self::GOODS_DISTRIBUTION_REQUESTS_RELEASE,
            self::GOODS_DISTRIBUTION_DISPOSALS_VIEW,
            self::GOODS_DISTRIBUTION_DISPOSALS_PREPARE,
            self::GOODS_DISTRIBUTION_DISPOSALS_APPROVE,
            self::GOODS_DISTRIBUTION_DISPOSALS_DISPOSE,
            self::GOODS_DISTRIBUTION_BULK_VIEW,
            self::GOODS_DISTRIBUTION_BULK_PREPARE,
            self::GOODS_DISTRIBUTION_BULK_APPROVE,
            self::GOODS_DISTRIBUTION_BULK_DISPATCH,
            self::GOODS_DISTRIBUTION_BULK_RECONCILE,
            self::GOODS_DISTRIBUTION_BULK_CORRECT => EnumPermissionModule::GOODS_DISTRIBUTION,
            self::BULLETIN_BOARD_ACCESS => EnumPermissionModule::BULLETIN_BOARD,
            self::COMMUNITY_REPORT_ACCESS => EnumPermissionModule::COMMUNITY_REPORT,
            self::SUPPORT_TICKET_ACCESS => EnumPermissionModule::SUPPORT_TICKET,
            self::FEEDBACK_ACCESS => EnumPermissionModule::FEEDBACK,
            self::MUNICIPALITY_SETTINGS_ACCESS => EnumPermissionModule::MUNICIPALITY_SETTINGS,
            self::PUBLIC_INFORMATION_ACCESS => EnumPermissionModule::PUBLIC_INFORMATION,
            self::TOURISM_ACCESS => EnumPermissionModule::TOURISM,
            self::USERS_ACCESS => EnumPermissionModule::USERS,
            self::WEDDING_ACCESS => EnumPermissionModule::WEDDING,
            self::CEMETERY_ACCESS,
            self::CEMETERY_MAPS_MANAGE,
            self::CEMETERY_DECEDENTS_VIEW,
            self::CEMETERY_DECEDENTS_MANAGE,
            self::CEMETERY_DECEDENTS_VERIFY,
            self::CEMETERY_DECEDENTS_CORRECT,
            self::CEMETERY_DECEDENTS_OVERRIDE,
            self::CEMETERY_DECEDENTS_DOCUMENTS_VIEW => EnumPermissionModule::CEMETERY,
            self::GOVERNMENT_ACCESS => EnumPermissionModule::GOVERNMENT,
            self::DEPARTMENT_ACCESS => EnumPermissionModule::DEPARTMENT,
            self::FACILITY_ACCESS,
            self::FACILITY_VIEW,
            self::FACILITY_MANAGE,
            self::FACILITY_PUBLISH,
            self::FACILITY_DELETE => EnumPermissionModule::FACILITY,
            self::ESTABLISHMENT_ACCESS,
            self::ESTABLISHMENT_VIEW,
            self::ESTABLISHMENT_MANAGE,
            self::ESTABLISHMENT_PUBLISH,
            self::ESTABLISHMENT_DELETE => EnumPermissionModule::ESTABLISHMENT,
        };
    }

    public function isAccess(): bool
    {
        return str_ends_with($this->value, '.access');
    }

    /**
     * Permissions that must accompany this permission when it is assigned.
     *
     * @return list<string>
     */
    public function dependencies(): array
    {
        return match ($this) {
            self::EXECUTIVE_GOODS_VIEW => [self::EXECUTIVE_ACCESS->value],
            self::CEMETERY_MAPS_MANAGE => [self::CEMETERY_ACCESS->value],
            self::FACILITY_VIEW => [self::FACILITY_ACCESS->value],
            self::FACILITY_MANAGE, self::FACILITY_PUBLISH, self::FACILITY_DELETE => [self::FACILITY_ACCESS->value, self::FACILITY_VIEW->value],
            self::ESTABLISHMENT_VIEW => [self::ESTABLISHMENT_ACCESS->value],
            self::ESTABLISHMENT_MANAGE, self::ESTABLISHMENT_PUBLISH, self::ESTABLISHMENT_DELETE => [self::ESTABLISHMENT_ACCESS->value, self::ESTABLISHMENT_VIEW->value],
            self::GOODS_DISTRIBUTION_INVENTORY_VIEW => [self::GOODS_DISTRIBUTION_ACCESS->value],
            self::GOODS_DISTRIBUTION_REQUESTS_VIEW => [self::GOODS_DISTRIBUTION_ACCESS->value],
            self::GOODS_DISTRIBUTION_DISPOSALS_VIEW => [self::GOODS_DISTRIBUTION_ACCESS->value],
            self::GOODS_DISTRIBUTION_DISPOSALS_PREPARE,
            self::GOODS_DISTRIBUTION_DISPOSALS_APPROVE,
            self::GOODS_DISTRIBUTION_DISPOSALS_DISPOSE => [self::GOODS_DISTRIBUTION_ACCESS->value, self::GOODS_DISTRIBUTION_DISPOSALS_VIEW->value],
            self::GOODS_DISTRIBUTION_BULK_VIEW => [self::GOODS_DISTRIBUTION_ACCESS->value],
            self::GOODS_DISTRIBUTION_BULK_PREPARE,
            self::GOODS_DISTRIBUTION_BULK_APPROVE,
            self::GOODS_DISTRIBUTION_BULK_DISPATCH,
            self::GOODS_DISTRIBUTION_BULK_RECONCILE => [self::GOODS_DISTRIBUTION_ACCESS->value, self::GOODS_DISTRIBUTION_BULK_VIEW->value],
            self::GOODS_DISTRIBUTION_BULK_CORRECT => [self::GOODS_DISTRIBUTION_ACCESS->value, self::GOODS_DISTRIBUTION_BULK_VIEW->value, self::GOODS_DISTRIBUTION_BULK_RECONCILE->value],
            self::GOODS_DISTRIBUTION_REQUESTS_INTAKE,
            self::GOODS_DISTRIBUTION_REQUESTS_PROCESS,
            self::GOODS_DISTRIBUTION_REQUESTS_DECIDE,
            self::GOODS_DISTRIBUTION_REQUESTS_RELEASE => [self::GOODS_DISTRIBUTION_ACCESS->value, self::GOODS_DISTRIBUTION_REQUESTS_VIEW->value],
            self::GOODS_DISTRIBUTION_INVENTORY_MANAGE,
            self::GOODS_DISTRIBUTION_INVENTORY_ADJUST => [self::GOODS_DISTRIBUTION_ACCESS->value, self::GOODS_DISTRIBUTION_INVENTORY_VIEW->value],
            self::ACTION_CENTER_BENEFICIARIES_VIEW => [
                self::ACTION_CENTER_ACCESS->value,
            ],
            self::ACTION_CENTER_BENEFICIARIES_MANAGE,
            self::ACTION_CENTER_BENEFICIARIES_VERIFY,
            self::ACTION_CENTER_BENEFICIARIES_CORRECT => [
                self::ACTION_CENTER_ACCESS->value,
                self::ACTION_CENTER_BENEFICIARIES_VIEW->value,
            ],
            self::ACTION_CENTER_REQUESTS_VIEW,
            self::ACTION_CENTER_REPORTS_VIEW,
            self::ACTION_CENTER_SETTINGS_MANAGE => [
                self::ACTION_CENTER_ACCESS->value,
            ],
            self::ACTION_CENTER_REQUESTS_INTAKE,
            self::ACTION_CENTER_REQUESTS_PROCESS,
            self::ACTION_CENTER_REQUESTS_DECIDE,
            self::ACTION_CENTER_REQUESTS_DISBURSE,
            self::ACTION_CENTER_REQUESTS_RELEASE => [
                self::ACTION_CENTER_ACCESS->value,
                self::ACTION_CENTER_REQUESTS_VIEW->value,
            ],
            self::ACTION_CENTER_REQUESTS_CORRECT => [
                self::ACTION_CENTER_ACCESS->value,
                self::ACTION_CENTER_REQUESTS_VIEW->value,
            ],
            self::ACTION_CENTER_REQUESTS_VERIFY => [
                self::ACTION_CENTER_ACCESS->value,
                self::ACTION_CENTER_REQUESTS_VIEW->value,
                self::ACTION_CENTER_REQUESTS_PROCESS->value,
            ],
            default => [],
        };
    }

    /**
     * @return list<string>
     */
    public static function values(): array
    {
        return array_map(
            fn (self $permission): string => $permission->value,
            self::cases(),
        );
    }
}
