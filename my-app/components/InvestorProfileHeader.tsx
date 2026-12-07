import { STARTING_CASH } from "@/lib/tradingRules";

interface InvestorProfileHeaderProps {
    username: string;
    avatarUrl: string | null;
    totalReturn: number | null;
}

function formatSignedDollars(amount: number): string {
    const dollars = Math.abs(amount).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
    if (amount < 0) {
        return `-${dollars}`;
    }
    return `+${dollars}`;
}

export default function InvestorProfileHeader({ username, avatarUrl, totalReturn }: InvestorProfileHeaderProps) {
    let initials = '';
    for (const word of username.trim().split(/\s+/).slice(0, 2)) {
        initials += word.charAt(0).toUpperCase();
    }

    return (
        <header className="flex items-center justify-center gap-5">
            {avatarUrl !== null ? (
                <img src={avatarUrl} alt="" className="h-20 w-20 rounded-full object-cover"/>
            ) : (
                <span aria-hidden="true" className="flex h-20 w-20 items-center justify-center rounded-full bg-gray-300 text-2xl font-semibold text-gray-700">
                    {initials}
                </span>
            )}

            <div className="flex flex-col gap-1">
                <h1 className="text-2xl font-semibold">{username}</h1>
                {totalReturn !== null ? (
                    <TotalReturn amount={totalReturn * STARTING_CASH} />
                ) : (
                    <p className="text-sm text-gray-700">Private</p>
                )}
            </div>
        </header>
    );
}

function TotalReturn({ amount }: { amount: number }) {
    let color = 'text-green-800';
    if (amount < 0) {
        color = 'text-red-800';
    }

    return (
        <p className={`text-sm font-semibold tabular-nums ${color}`}>
            <span className="sr-only">Total return: </span>
            {formatSignedDollars(amount)}
        </p>
    );
}