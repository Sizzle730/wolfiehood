'use client';

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, useState } from "react";
import { useAccount } from "@/hooks/useAccount";
import { useViewer } from "./ViewerProvider";

const publicPages = [
    { href: '/markets', label: 'Markets' },
    { href: '/trending', label: 'Trending' },
    { href: '/lists', label: 'Lists' },
    { href: '/investors', label: 'Investors' },
];

const portfolioPage = { href: '/portfolio', label: 'Portfolio' };

const menuItemClasses = 
    'block w-full rounded-md px-3 py-2 text-left text-sm hover:bg-red-50 ' +
    'focus-visible:outline-2 focus-visible:outline-red-900';

export default function SiteHeader() {
    return (
        <header
            className="flex shrink-0 flex-wrap items-center gap-x-5 gap-y-2
                       bg-red-900 px-4 py-2.5 text-white sm:px-6"
        >
            <Link
                href="/"
                aria-label="Wolfiehood Home"
                className="flex items-center gap-2 rounded font-bold tracking-tight
                           focus-visible:outline-2 focus-visible:outline-offset-4"
            >
                <Image
                    src="/images/wolfie-logo.png"
                    width={48}
                    height={35}
                    alt=""
                    loading="eager"
                    unoptimized
                />
                <span className="text-xl">Wolfiehood</span>
            </Link>

            <PrimaryNav />
            
            <AccountMenu />
        </header>
    );
}

function PrimaryNav() {
    const pathname = usePathname();
    const viewer = useViewer();
    const pages = viewer ? [...publicPages, portfolioPage] : publicPages;

    return (
        <nav
            aria-label="Main Navigation"
            className="order-last flex w-full flex-wrap gap-1 sm:order-0 sm:w-auto"
        >
            {pages.map(({ href, label }) => {
                const active = pathname === href || pathname.startsWith(`${href}/`) || (href === '/markets' && (pathname.startsWith('/stock/') || pathname.startsWith('/stocks/')));
                return (
                    <Link
                        key={href}
                        href={href}
                        aria-current={active ? (pathname === href ? 'page' : 'location') : undefined}
                        className={`rounded-md px-3 py-2 text-sm font-semibold
                                    hover:bg-red-950 focus-visible:outline-2 focus-visible:outline-offset-2
                                    ${active ? 'bg-red-950' : ''}`}
                    >
                        {label}
                    </Link>
                );
            })}
        </nav>
    );
}

function AccountMenu() {
    const viewer = useViewer();
    const { logout } = useAccount();
    const [logoutPending, setLogoutPending] = useState(false);
    const [logoutError, setLogoutError] = useState('');
    const menuRef = useRef<HTMLDetailsElement>(null);
    const initials = viewer?.username.trim().split(/\s+/).slice(0, 2).map((word) => Array.from(word)[0]).join('').toUpperCase();
    const pathname = usePathname();
    
    function closeMenu() {
        if (menuRef.current) menuRef.current.open = false;
    }

    async function handleLogout() {
        if (logoutPending) return;

        setLogoutPending(true);
        setLogoutError('');
        if (await logout()) {
            window.location.replace('/');
            return;
        }

        setLogoutError('Could not sign out. Please try again.');
        setLogoutPending(false);
    }

    return (
        <details ref={menuRef} className="relative ml-auto">
            <summary
                aria-label={viewer ? `Account menu for ${viewer.username}` : 'Account menu'}
                className="flex min-h-9 min-w-9 cursor-pointer list-none items-center justify-center
                            rounded-full border border-white/60 bg-red-950 text-sm font-semibold
                            focus-visible:outline-2 focus-visible:outline-offset-4
                            [&::-webkit-details-marker]:hidden"
            >
                {viewer?.avatarUrl ? (
                    <Image
                        src={viewer.avatarUrl}
                        width={36}
                        height={36}
                        alt=""
                        unoptimized
                        className="size-9 rounded-full object-cover"
                    />
                ) : viewer ? (
                    <span className="px-2">{initials}</span>
                ) : (
                    <span className="px-3">Account</span>
                )}
            </summary>

            <div
                className="absolute top-full right-0 z-10 mt-2 w-44 rounded-lg border
                    border-gray-200 bg-white p-1 text-gray-900 shadow-lg"
            >
                {viewer ? (
                    <>
                        <Link href={`/account?returnTo=${encodeURIComponent(pathname)}`} onClick={closeMenu} className={menuItemClasses}>
                            Edit Account
                        </Link>
                        <button 
                            type="button"
                            onClick={handleLogout}
                            disabled={logoutPending}
                            className={`${menuItemClasses} disabled:cursor-wait disabled:opacity-60`}
                        >
                            {logoutPending ? 'Signing out…' : 'Logout'}
                        </button>

                        {logoutError && (
                            <p role="alert" className="px-3 py-2 text-sm text-red-900">
                                {logoutError}
                            </p>
                        )}
                    </>
                ) : (
                    <>
                        <Link href="/register" onClick={closeMenu} className={menuItemClasses}>
                            Create Account
                        </Link>
                        <Link href="/login" onClick={closeMenu} className={menuItemClasses}>
                            Login
                        </Link>
                    </>
                )}
            </div>
        </details>
    );
}