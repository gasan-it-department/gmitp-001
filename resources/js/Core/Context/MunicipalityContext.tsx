import { usePage } from '@inertiajs/react';
import { createContext, ReactNode, useContext } from 'react';

type MunicipalityContact = {
    contact_email: string | null;
    trunkline_phone: string | null;
    office_hours: string | null;
    facebook_url: string | null;
    primary_color_hex: string | null;
};

type Hotline = { id: string; name: string; number: string };

type MunicipalitySettings = {
    id: string;
    logo_url: string | null;
    banner_urls: { id: string | number; name: string; url: string }[];
    settings: MunicipalityContact;
};

type Municipality = {
    id: string;
    name: string;
    slug: string;
    zip_code: string;
    settings: MunicipalitySettings | null;
    hotlines: Hotline[];
};

type MunicipalityContextType = {
    currentMunicipality: Municipality;
    logoUrl: string | null;
    settingsId: string | undefined;
    contact: MunicipalityContact | null;
    hotlines: Hotline[];
};

const MunicipalityContext = createContext<MunicipalityContextType | undefined>(undefined);

export const MunicipalityProvider = ({ children }: { children: ReactNode }) => {
    // Fetch data from Inertia shared props
    const { currentMunicipality } = usePage<{ currentMunicipality: Municipality }>().props;

    const logoUrl = currentMunicipality?.settings?.logo_url ?? null;
    const settingsId = currentMunicipality?.settings?.id;

    return (
        <MunicipalityContext.Provider
            value={{
                currentMunicipality,
                logoUrl,
                settingsId,
                contact: currentMunicipality?.settings?.settings ?? null,
                hotlines: currentMunicipality?.hotlines ?? [],
            }}
        >
            {children}
        </MunicipalityContext.Provider>
    );
};

export const useMunicipality = () => {
    const context = useContext(MunicipalityContext);
    if (!context) throw new Error('useMunicipality must be used within a MunicipalityProvider');
    return context;
};
