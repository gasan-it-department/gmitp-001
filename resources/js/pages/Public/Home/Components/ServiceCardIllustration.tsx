export default function ServiceCardIllustration({ name }: { name: 'feedback' | 'action-center' | 'community-report' }) {
    return (
        <img
            src={`/assets/home-services/${name}.svg`}
            alt=""
            loading="lazy"
            className="pointer-events-none absolute top-1/2 right-4 -z-10 hidden h-[125%] w-auto max-w-none -translate-y-1/2 mask-[linear-gradient(to_right,transparent,black_40%)] opacity-10 sm:block"
        />
    );
}
