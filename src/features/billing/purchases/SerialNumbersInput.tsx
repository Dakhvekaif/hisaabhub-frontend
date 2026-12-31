import { useState, type ClipboardEvent, type KeyboardEvent } from 'react'

const fieldClass =
  'w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-500 dark:border-[#343942] dark:bg-[#2A2E35] dark:text-[#E5E7EB]'

function normalizeSerial(serial: string): string {
  return serial.trim().toLocaleLowerCase()
}

export function SerialNumbersInput({
  value,
  quantity,
  allSerialNumbers,
  rowIndex,
  disabled = false,
  onChange,
  onMatchQuantity,
}: {
  value: string[]
  quantity: number
  allSerialNumbers: string[][]
  rowIndex: number
  disabled?: boolean
  onChange: (serialNumbers: string[]) => void
  onMatchQuantity: (quantity: number) => void
}) {
  const [input, setInput] = useState('')
  const serialCounts = new Map<string, number>()
  allSerialNumbers.forEach((serials) => {
    serials.forEach((serial) => {
      const normalized = normalizeSerial(serial)
      if (normalized) {
        serialCounts.set(normalized, (serialCounts.get(normalized) ?? 0) + 1)
      }
    })
  })

  function addSerials(text: string) {
    const additions = text
      .split(/[,\n\t]+/)
      .map((serial) => serial.trim())
      .filter(Boolean)
    if (additions.length > 0) onChange([...value, ...additions])
    setInput('')
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== 'Enter') return
    event.preventDefault()
    addSerials(input)
  }

  function handlePaste(event: ClipboardEvent<HTMLInputElement>) {
    const pastedText = event.clipboardData.getData('text')
    if (!pastedText) return
    event.preventDefault()
    addSerials(pastedText)
  }

  const countMatches = value.length === quantity

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <input
          aria-label={`Add serial numbers for line ${rowIndex + 1}`}
          className={`${fieldClass} w-full min-w-0 sm:min-w-[180px] sm:flex-1`}
          disabled={disabled}
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          placeholder="Type or paste serial numbers"
          value={input}
        />
        <button
          className="rounded-md border border-slate-300 px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-[#343942] dark:text-[#E5E7EB] dark:hover:bg-[#2A2E35]"
          disabled={disabled}
          onClick={() => onChange([])}
          type="button"
        >
          Clear all
        </button>
      </div>
      {value.length > 0 && (
        <ul aria-label="Serial numbers" className="flex flex-wrap gap-1.5">
          {value.map((serial, index) => {
            const duplicate = (serialCounts.get(normalizeSerial(serial)) ?? 0) > 1
            return (
              <li
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs tabular-nums ${
                  duplicate
                    ? 'border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300'
                    : 'border-slate-200 bg-slate-50 text-slate-700 dark:border-[#343942] dark:bg-[#2A2E35] dark:text-[#E5E7EB]'
                }`}
                key={`${serial}-${index}`}
                title={duplicate ? 'Duplicate serial number in this bill' : undefined}
              >
                {serial}
                <button
                  aria-label={`Remove serial number ${serial}`}
                  className="font-semibold hover:text-rose-700 disabled:opacity-50 dark:hover:text-rose-300"
                  disabled={disabled || value.length === 0}
                  onClick={() =>
                    onChange(value.filter((_, serialIndex) => serialIndex !== index))
                  }
                  type="button"
                >
                  ×
                </button>
              </li>
            )
          })}
        </ul>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p
          className={`text-xs tabular-nums ${
            countMatches
              ? 'text-slate-500 dark:text-[#9CA3AF]'
              : 'text-amber-700 dark:text-amber-300'
          }`}
        >
          {countMatches
            ? `Entered: ${value.length} / Qty: ${quantity}`
            : `Entered: ${value.length} / Qty: ${quantity} — serial count must match quantity`}
        </p>
        {!countMatches && (
          <button
            className="rounded-md border border-amber-300 px-2 py-1 text-xs font-medium text-amber-800 hover:bg-amber-50 disabled:opacity-50 dark:border-amber-900/60 dark:text-amber-300 dark:hover:bg-amber-950/30"
            disabled={disabled || value.length === 0}
            onClick={() => onMatchQuantity(value.length)}
            type="button"
          >
            Match qty ({value.length})
          </button>
        )}
      </div>
    </div>
  )
}
