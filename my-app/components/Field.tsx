interface FieldProps {
    id: string;
    label: string;
    type: string;
    autoComplete: string;   // for password managers
    value: string;
    error?: string;
    disabled?: boolean;
    onChange?: (value: string) => void;
    onBlur?: () => void;
    readOnly?: boolean;
}

export default function Field({ id, label, type, autoComplete, value, error, disabled, onChange, onBlur, readOnly }: FieldProps) {
    const errorId = `${id}-error`;
    const hasError = error !== undefined;

    let borderColor = 'border-gray-400';
    if (hasError) {
        borderColor = 'border-red-400';
    }

    return (
        <div className="flex flex-col gap-1">
            <label htmlFor={id} className="text-sm font-semibold">{label}</label>
            <input className={`rounded-md border ${borderColor} px-3 py-2 text-sm outline-none`}
                id={id} 
                type={type} 
                autoComplete={autoComplete} 
                value={value}
                disabled={disabled}
                onChange={(event) => onChange?.(event.target.value)}
                readOnly={readOnly}
                onBlur={onBlur}/>
            {hasError && <p id={errorId} className="text-sm text-red-400">{error}</p>}
        </div>
    )
}