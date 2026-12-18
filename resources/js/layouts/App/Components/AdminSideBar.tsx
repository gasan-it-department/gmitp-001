import { PackageMinus } from 'lucide-react';
import executive from '@/routes/executive';
import ShowGoodsRecipientsController from '@/actions/App/External/Web/Controllers/GoodsDistribution/ShowGoodsRecipientsController';
import Houses from '@/components/icons/Houses';
import { Button } from '@/components/ui/button';
import {
    Sidebar,
    SidebarContent,
    SidebarGroup,
    SidebarHeader,
    SidebarMenu,
    SidebarMenuButton,
    SidebarMenuItem,
    SidebarMenuSub,
    SidebarMenuSubButton,
    SidebarMenuSubItem,
} from '@/components/ui/sidebar';
import { useMunicipality } from '@/Core/Context/MunicipalityContext';
import { usePermissions } from '@/Core/Hooks/Shared/usePermissions';
import ClassicDialog from '@/pages/Utility/ClassicDialog';
import { home } from '@/routes';
import actionCenter from '@/routes/actionCenter';
import announcement from '@/routes/announcement';
import cemetery from '@/routes/cemetery';
import communityReport from '@/routes/communityReport';
import department from '@/routes/department';
import event from '@/routes/event';
import feedback from '@/routes/feedback';
import goodsDistribution from '@/routes/goodsDistribution';
import government from '@/routes/government';
import municipality from '@/routes/municipality';
import procurement from '@/routes/procurement';
import supportTicket from '@/routes/supportTicket';
import tourism from '@/routes/tourism';
import { SharedData } from '@/types';
import { router, usePage } from '@inertiajs/react';
import {
    Binoculars,
    Boxes,
    Building2,
    CalendarDays,
    CalendarRange,
    ChartNoAxesCombined,
    ClipboardList,
    Contact,
    FileInput,
    Flower,
    Gavel,
    HandHeart,
    Landmark,
    Layers,
    LayoutTemplate,
    LifeBuoy,
    LogOut,
    MapPinMinus,
    Megaphone,
    MessageSquareText,
    Package,
    PackageCheck,
    Palmtree,
    ReceiptText,
    ScrollText,
    Settings2,
    Siren,
    User2Icon,
    UserSearch,
} from 'lucide-react';
import * as React from 'react';
import { useEffect, useRef } from 'react';

export function AdminSidebar({ ...props }: React.ComponentProps<typeof Sidebar>) {
    const page = usePage<SharedData & { program?: { id: string } | null; filters?: Record<string, string> }>();
    const { auth, url } = usePage<SharedData>().props;
    const userRole = auth.roles;
    const { currentMunicipality } = useMunicipality();
    const activeItemRef = useRef<HTMLLIElement>(null);

    const [classicDialog, setClassicDialog] = React.useState({
        isOpen: false,
        title: '',
        message: '',
        positiveButtonText: 'Ok',
        negativeButtonText: 'Cancel',
        isNegativeButtonHidden: true,
        action: '',
    });

    const cachedUrl = typeof window !== 'undefined' ? localStorage.getItem('activeSidebarUrl') || String(url) : String(url);
    const recipientsUrl = ShowGoodsRecipientsController.url({ municipality: currentMunicipality.slug });
    const isGoodsDistributionUrl = (linkUrl: string) => linkUrl === recipientsUrl || linkUrl.startsWith(`${recipientsUrl}/`);

    const isRouteActive = (linkUrl: string) => {
        if (!linkUrl) return false;
        if (isGoodsDistributionUrl(linkUrl)) {
            const path = page.url.split('?')[0].replace(/\/$/, '');
            if (linkUrl === recipientsUrl) return path === recipientsUrl;
            if (path.startsWith(`${recipientsUrl}/recipients/`) || path.startsWith(`${recipientsUrl}/household-members/`)) {
                return linkUrl === goodsDistribution.requests.index.url({ municipality: currentMunicipality.slug });
            }
            const disposalUrl = goodsDistribution.disposals.index.url({ municipality: currentMunicipality.slug });
            if (path === disposalUrl || path.startsWith(`${disposalUrl}/`)) return linkUrl === disposalUrl;
            const bulkUrl = goodsDistribution.bulk.index.url({ municipality: currentMunicipality.slug });
            if (path === bulkUrl || path.startsWith(`${bulkUrl}/`)) return linkUrl === bulkUrl;
            const programsUrl = goodsDistribution.inventory.programs.url({ municipality: currentMunicipality.slug });
            const inProgram = path.startsWith(`${programsUrl}/`) || (isGoodsDistributionUrl(path) && !!page.props.program);
            if (inProgram) return linkUrl === programsUrl;
            return path === linkUrl || path.startsWith(`${linkUrl}/`);
        }
        return cachedUrl === linkUrl || cachedUrl.startsWith(linkUrl + '/') || cachedUrl.includes(linkUrl);
    };

    const handleLinkClick = (linkUrl: string) => {
        if (!isGoodsDistributionUrl(linkUrl)) localStorage.setItem('activeSidebarUrl', linkUrl);
        router.visit(linkUrl);
    };

    const handleExitAdminClick = () => {
        setClassicDialog((prev) => ({
            ...prev,
            isOpen: true,
            title: 'Exit admin panel',
            message: 'Are you sure you want to exit the admin panel?',
            positiveButtonText: 'Exit',
            negativeButtonText: 'Cancel',
            isNegativeButtonHidden: false,
            action: 'exit',
        }));
    };

    useEffect(() => {
        if (activeItemRef.current) {
            activeItemRef.current.scrollIntoView({
                behavior: 'smooth',
                block: 'nearest',
            });
        }
    }, [page.url, url]);

    const { can } = usePermissions();
    const hasPermission = (permission?: string) => !permission || can(permission);

    // 2. DATA
    const RawSidebarItems = [
        {
            title: 'CITIZEN SERVICES',
            icon: ClipboardList,
            items: [
                {
                    title: 'Assistance Requests',
                    url: actionCenter.admin.list.assistance.url({ municipality: currentMunicipality.slug }),
                    icon: FileInput,
                    permission: 'action_center.requests.view',
                },
                {
                    title: 'Assistance Types',
                    url: actionCenter.admin.list.assistance.types.url({ municipality: currentMunicipality.slug }),
                    icon: Layers,
                    permission: 'action_center.settings.manage',
                },
                {
                    title: 'Beneficiaries',
                    url: actionCenter.admin.beneficiary.index.url({ municipality: currentMunicipality.slug }),
                    icon: Contact,
                    permission: 'action_center.beneficiaries.view',
                },
                {
                    title: 'Search People',
                    url: actionCenter.admin.beneficiary.search.url({ municipality: currentMunicipality.slug }),
                    icon: UserSearch,
                    permission: 'action_center.beneficiaries.view',
                },
                {
                    title: 'Reports',
                    url: actionCenter.admin.reports.index.url({ municipality: currentMunicipality.slug }),
                    icon: ChartNoAxesCombined,
                    permission: 'action_center.reports.view',
                },
            ],
        },
        {
            title: 'EXECUTIVE DASHBOARD',
            icon: ChartNoAxesCombined,
            items: [
                {
                    title: 'Goods Distribution',
                    url: executive.goods.url({ municipality: currentMunicipality.slug }),
                    icon: ChartNoAxesCombined,
                    permission: 'executive.goods_distribution.view',
                },
            ],
        },
        {
            title: 'GOODS DISTRIBUTION',
            icon: Package,
            items: [
                {
                    title: 'Programs',
                    url: goodsDistribution.inventory.programs.url({ municipality: currentMunicipality.slug }),
                    icon: ClipboardList,
                    permission: 'goods_distribution.inventory.view',
                },
                {
                    title: 'Distribution',
                    url: goodsDistribution.requests.index.url({ municipality: currentMunicipality.slug }),
                    icon: HandHeart,
                    permission: 'goods_distribution.requests.view',
                },
                {
                    title: 'Bulk Dispatches',
                    url: goodsDistribution.bulk.index.url({ municipality: currentMunicipality.slug }),
                    icon: PackageCheck,
                    permission: 'goods_distribution.bulk_dispatches.view',
                },
                {
                    title: 'Stock Receipts',
                    url: goodsDistribution.inventory.receipts.index.url({ municipality: currentMunicipality.slug }),
                    icon: ReceiptText,
                    permission: 'goods_distribution.inventory.view',
                },
                {
                    title: 'Disposals',
                    url: goodsDistribution.disposals.index.url({ municipality: currentMunicipality.slug }),
                    icon: PackageMinus,
                    permission: 'goods_distribution.disposals.view',
                },
                {
                    title: 'Items',
                    url: goodsDistribution.inventory.items.url({ municipality: currentMunicipality.slug }),
                    icon: Boxes,
                    permission: 'goods_distribution.inventory.view',
                },
                {
                    title: 'Find/Register Recipient',
                    url: ShowGoodsRecipientsController.url({ municipality: currentMunicipality.slug }),
                    icon: UserSearch,
                    permission: 'action_center.beneficiaries.view',
                },
                {
                    title: 'Settings',
                    url: goodsDistribution.inventory.settings.url({ municipality: currentMunicipality.slug }),
                    icon: Settings2,
                    permission: 'goods_distribution.inventory.view',
                },
            ],
        },
        {
            title: 'COMMUNICATION',
            icon: Megaphone,
            items: [
                {
                    title: 'Announcements',
                    url: announcement.admin.index.url({ municipality: currentMunicipality.slug }),
                    icon: Megaphone,
                    permission: 'bulletin_board.access',
                },
                {
                    title: 'Events Calendar',
                    url: event.admin.index.url({ municipality: currentMunicipality.slug }),
                    icon: CalendarDays,
                    permission: 'bulletin_board.access',
                },
                {
                    title: 'Citizen Feedback',
                    url: feedback.admin.index.url({ municipality: currentMunicipality.slug }),
                    icon: MessageSquareText,
                    permission: 'feedback.access',
                },
                {
                    title: 'Community Reports',
                    url: communityReport.admin.index.url({ municipality: currentMunicipality.slug }),
                    icon: Siren,
                    permission: 'community_report.access',
                },
                {
                    title: 'Support Tickets',
                    url: supportTicket.admin.index.url({ municipality: currentMunicipality.slug }),
                    icon: LifeBuoy,
                    permission: 'support_ticket.access',
                },
            ],
        },
        {
            title: 'TOURISM & CONTENT',
            icon: Palmtree,
            items: [
                {
                    title: 'Establishments',
                    url: `/${currentMunicipality.slug}/admin/establishments`,
                    icon: Building2,
                    permission: 'establishment.view',
                },
                {
                    title: 'Tourism Assets',
                    url: tourism.admin.asset.list.url({ municipality: currentMunicipality.slug }),
                    icon: Palmtree,
                    permission: 'tourism.access',
                },
                {
                    title: 'Categories',
                    url: tourism.admin.category.show.url({ municipality: currentMunicipality.slug }),
                    icon: Binoculars,
                    permission: 'tourism.access',
                },
            ],
        },
        {
            title: 'PROCUREMENT',
            icon: Gavel,
            items: [
                {
                    title: 'Bid Opportunities',
                    url: procurement.admin.page.url({ municipality: currentMunicipality.slug }),
                    icon: ScrollText,
                    permission: 'public_information.access',
                },
            ],
        },
        {
            title: 'FACILITIES',
            icon: Building2,
            items: [
                {
                    title: 'Public Facilities',
                    url: `/${currentMunicipality.slug}/admin/facility`,
                    icon: Houses,
                    permission: 'facility.view',
                },
            ],
        },
        {
            title: 'GOVERNANCE',
            icon: Landmark,
            items: [
                {
                    title: 'Terms of Office',
                    url: government.admin.terms.page.url({ municipality: currentMunicipality.slug }),
                    icon: CalendarRange,
                    permission: 'government.access',
                },
                {
                    title: 'Officials Directory',
                    url: government.admin.officials.page.url({ municipality: currentMunicipality.slug }),
                    icon: Contact,
                    permission: 'government.access',
                },
                {
                    title: 'Site Pages (CMS)',
                    url: municipality.admin.settings.edit.url({ municipality: currentMunicipality.slug }),
                    icon: LayoutTemplate,
                    permission: 'municipality_settings.access',
                },
            ],
        },
        {
            title: 'DEPARTMENTS',
            icon: Landmark,
            items: [
                {
                    title: 'Departments',
                    url: department.index.url({ municipality: currentMunicipality.slug }),
                    icon: Landmark,
                    permission: 'municipality_settings.access',
                },
            ],
        },
        {
            title: 'CEMETERY OPERATIONS',
            icon: Flower,
            items: [
                {
                    title: 'Cemetery Site',
                    url: cemetery.admin.sites.list.page.url({ municipality: currentMunicipality.slug }),
                    icon: MapPinMinus,
                    permission: 'cemetery.access',
                },
                {
                    title: 'Decedents Records',
                    url: cemetery.admin.decedents.list.page.url({ municipality: currentMunicipality.slug }),
                    icon: User2Icon,
                    permission: 'cemetery.access',
                },
                {
                    title: 'Reports',
                    url: `/${currentMunicipality.slug}/cemetery/admin/reports`,
                    icon: ScrollText,
                    permission: 'cemetery.access',
                },
            ],
        },
    ];

    // 3. LOGIC: Filter the groups
    const VisibleSidebarItems = RawSidebarItems.map((group) => {
        const visibleSubItems = group.items.filter((item) => hasPermission(item.permission));
        return { ...group, items: visibleSubItems };
    }).filter((group) => group.items.length > 0);

    return (
        // Theme Update: 'bg-sidebar', 'border-sidebar-border'
        <Sidebar {...props} className="border-r border-sidebar-border bg-sidebar shadow-none">
            <SidebarHeader className="border-b border-sidebar-border pb-3">
                <SidebarMenu>
                    <SidebarMenuItem>
                        {/* Hover state uses sidebar-accent variables */}
                        <SidebarMenuButton
                            size="lg"
                            asChild
                            className="w-full rounded-xl pt-8 pb-8 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                        >
                            <a href="#" className="flex items-center gap-3">
                                {/* Icon Box: Uses 'sidebar-primary' (Usually Dark/Black) */}
                                <div className="flex aspect-square size-10 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground shadow-sm">
                                    <span className="text-lg font-semibold">
                                        {auth.user?.first_name?.[0]}
                                        {auth.user?.last_name?.[0]}
                                    </span>
                                </div>
                                <div className="flex flex-col leading-none">
                                    {/* Text: Uses 'sidebar-foreground' */}
                                    <span className="font-semibold text-sidebar-foreground">
                                        {auth.user?.first_name} {auth.user?.last_name}
                                    </span>
                                    <span className="mt-1 mb-1 text-xs text-muted-foreground">
                                        {userRole?.isAdmin ? 'Administrator' : userRole?.isSuperAdmin ? 'Super-Admin' : 'User'}
                                    </span>
                                </div>
                            </a>
                        </SidebarMenuButton>
                    </SidebarMenuItem>
                </SidebarMenu>
            </SidebarHeader>

            <SidebarContent className="py-4">
                <SidebarGroup>
                    <SidebarMenu className="space-y-5">
                        {VisibleSidebarItems.map((group) => (
                            <SidebarMenuItem key={group.title}>
                                {/* Group Title: Muted foreground */}
                                <div className="mb-2 flex items-center gap-2 px-3 text-xs font-semibold tracking-wide text-muted-foreground/70 uppercase">
                                    {/* Icon: Primary color */}
                                    <group.icon size={14} className="text-sidebar-primary" />
                                    {group.title}
                                </div>

                                <SidebarMenuSub className="space-y-1 border-l border-sidebar-border pl-4">
                                    {group.items.map((sub) => {
                                        const SubIcon = sub.icon;

                                        if ('disabled' in sub && sub.disabled) {
                                            return (
                                                <SidebarMenuSubItem key={sub.title} title="Not yet available">
                                                    <SidebarMenuSubButton asChild aria-disabled="true" className="px-3 py-1.5 text-sm font-medium">
                                                        <button type="button" disabled>
                                                            <SubIcon size={14} />
                                                            <span>{sub.title}</span>
                                                        </button>
                                                    </SidebarMenuSubButton>
                                                </SidebarMenuSubItem>
                                            );
                                        }

                                        const isActive = isRouteActive(sub.url);

                                        return (
                                            <SidebarMenuSubItem key={sub.title} ref={isActive ? activeItemRef : null}>
                                                <SidebarMenuSubButton
                                                    asChild
                                                    isActive={isActive}
                                                    // Active/Inactive Logic updated to Sidebar Theme
                                                    className={`group flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium transition-all duration-200 ease-out ${
                                                        isActive
                                                            ? 'bg-sidebar-accent font-semibold text-sidebar-accent-foreground shadow-sm'
                                                            : 'text-sidebar-foreground/80 hover:translate-x-[2px] hover:bg-sidebar-accent hover:text-sidebar-accent-foreground'
                                                    }`}
                                                >
                                                    <a
                                                        aria-current={isActive ? 'page' : undefined}
                                                        onClick={() => handleLinkClick(sub.url)}
                                                        className="flex w-full cursor-pointer items-center gap-2"
                                                    >
                                                        <SubIcon
                                                            size={14}
                                                            className={`transition-all duration-200 ease-out ${
                                                                isActive
                                                                    ? 'scale-110 text-sidebar-primary'
                                                                    : 'text-muted-foreground group-hover:scale-110 group-hover:text-sidebar-primary'
                                                            }`}
                                                        />
                                                        <span>{sub.title}</span>
                                                    </a>
                                                </SidebarMenuSubButton>
                                            </SidebarMenuSubItem>
                                        );
                                    })}
                                </SidebarMenuSub>
                            </SidebarMenuItem>
                        ))}
                    </SidebarMenu>
                </SidebarGroup>
            </SidebarContent>

            {/* Footer */}
            <div className="mt-auto border-t border-sidebar-border px-3 py-3">
                <Button
                    variant="default"
                    onClick={handleExitAdminClick}
                    // Uses 'primary' color from global theme (typically slate-900/black)
                    className="flex w-full items-center justify-start gap-3 rounded-lg bg-primary text-primary-foreground shadow-sm transition-all duration-200 hover:bg-primary/90"
                >
                    <LogOut size={18} className="flex-shrink-0" />
                    <span className="font-medium">Exit Admin</span>
                </Button>
            </div>

            <ClassicDialog
                title={classicDialog.title}
                message={classicDialog.message}
                open={classicDialog.isOpen}
                positiveButtonText={classicDialog.positiveButtonText}
                negativeButtonText={classicDialog.negativeButtonText}
                hideNegativeButton={classicDialog.isNegativeButtonHidden}
                onPositiveClick={() => {
                    setClassicDialog((prev) => ({ ...prev, isOpen: false }));
                    if (classicDialog.action === 'exit') {
                        router.visit(home.url({ municipality: currentMunicipality.slug }));
                    }
                }}
                onNegativeClick={() => setClassicDialog((prev) => ({ ...prev, isOpen: false }))}
            />
        </Sidebar>
    );
}
