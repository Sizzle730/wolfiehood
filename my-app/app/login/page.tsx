import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import LoginForm from "@/components/LoginForm";
import { getViewer } from "@/lib/session";

export const metadata: Metadata = { title: 'Log In - Wolfiehood'}
export const instant = false;

export default function LoginPage() {
    return (
        <main className="grid min-h-svh content-start justify-items-center
                        bg-[#100305]
                        bg-[radial-gradient(ellipse_at_50%_28%,#651323_0%,#2e0811_45%,#100305_80%)]
                        px-4 pt-[clamp(2rem,9vh,6rem)] pb-12"
        >
            <Suspense>
                <LoginContent />
            </Suspense>
        </main>
    );
}

async function LoginContent() {
    if (await getViewer()) {
        redirect('/portfolio');
    }
    return <LoginForm />;
}