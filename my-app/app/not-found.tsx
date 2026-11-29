import Link from 'next/link';

export default function NotFound() {
    return (
        <main className="grid flex-1 content-start justify-items-center px-4 py-12">
            <section
                aria-labelledby="not-found-title"
                className="w-full max-w-md rounded-xl border border-gray-200 bg-white
                            p-6 text-center text-gray-900 shadow-md shadow-red-950/30"
            >
                <h1 id="not-found-title" className="text-2xl font-bold">
                    404 • Page not found
                </h1>

                <p className="mt-2 text-gray-600">
                    We couldn’t find the page you requested.
                </p>

                <Link
                    href="/"
                    className="mt-4 inline-block rounded-md px-2 py-1 font-semibold
                                text-red-900 underline underline-offset-4 focus-visible:outline-2
                                focus-visible:outline-offset-2"
                >
                    Return to Welcome
                </Link>
            </section>
        </main>
    );
}