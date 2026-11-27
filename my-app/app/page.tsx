import Image from "next/image";
import Link from "next/link";


const buttonClasses =
    'rounded-lg border border-red-800 px-4 py-2.5 text-sm font-bold ' +
    'focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-red-900';

export default function WelcomePage() {
  return (
    <main className="grid min-h-svh content-start justify-items-center
                    bg-[#100305]
                    bg-[radial-gradient(ellipse_at_50%_28%,#651323_0%,#2e0811_45%,#100305_80%)]
                    px-4 pt-[clamp(2rem,9vh,6rem)] pb-12"
    >
      <section aria-labelledby="welcome-title" 
               className="grid w-full max-w-[37rem] justify-items-center gap-5 rounded-xl
                          border border-gray-200 bg-white p-6 text-center text-gray-900 shadow-lg shadow-red-950/30 sm:p-10">
        <Image 
          src="/images/wolfie-logo.png"
          width={200}
          height={144}
          alt=""
          loading="eager"
          unoptimized
          className="h-auto w-[min(45vw,12,5rem)]"
        />
        <h1 id="welcome-title" className="text-3xl leading-tight font-bold tracking-light sm:text-4xl">Welcome to Wolfiehood</h1>
        <p className="max-w-sm text-gray-600">
          Research real stocks, trade with simulated money, and share your stock prices.
        </p>
        <WelcomeActions />
      </section>
    </main>
  );
}

function WelcomeActions() {
  return (
    <div className="mt-1 flex flex-wrap justify-center gap-3">
      <Link className={`${buttonClasses} bg-red-800 text-white hover:bg-red-900`} href="/register">
        Create Account
      </Link>
      <Link className={`${buttonClasses} bg-white text-red-900 hover:bg-red-50`} href="/login">
        Log In
      </Link>
      <Link className="mt-1 basis-full text-sm font-bold text-red-900 underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4" href="/markets">
        Continue as Guest
      </Link>
    </div>
  );
}