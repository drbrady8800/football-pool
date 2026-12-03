"use client"

import * as React from "react"
import { X, CheckIcon, XIcon, Plus } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Command, CommandGroup, CommandItem, CommandList } from "@/components/ui/command"
import { Command as CommandPrimitive } from "cmdk"
import { Checkbox } from "@/components/ui/checkbox"
import { Separator } from "@/components/ui/separator"

interface MultiSelectProps {
  options: { value: string; label: string }[]
  selected: string[]
  onChange: (values: string[]) => void
  placeholder?: string
  className?: string
  id?: string
  max?: number // at max, unchecked options are disabled and "Select All" is hidden
}

export default function MultiSelectClient({
  options,
  selected,
  onChange,
  placeholder = "Select items...",
  className,
  id,
  max,
}: MultiSelectProps) {
  const [open, setOpen] = React.useState(false)
  const inputRef = React.useRef<HTMLInputElement>(null)

  const selectedOptions = React.useMemo(() => 
    options.filter(opt => selected.includes(opt.value))
  , [options, selected])
  
  const displayCount = 5
  const remainingCount = Math.max(0, selectedOptions.length - displayCount)

  const handleUnselect = (value: string) => {
    onChange(selected.filter((s) => s !== value))
  }

  const handleSelectAll = () => {
    onChange(options.map(opt => opt.value).slice(0, max))
  }

  const atMax = max !== undefined && selected.length >= max

  const handleClearAll = () => {
    onChange([])
  }

  // Handle clicking outside
  const commandRef = React.useRef<HTMLDivElement>(null)

  React.useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (commandRef.current && !commandRef.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [])

  // Handle ESC key
  React.useEffect(() => {
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false)
      }
    }

    document.addEventListener('keydown', handleEsc)
    return () => {
      document.removeEventListener('keydown', handleEsc)
    }
  }, [])

  return (
    <Command 
      ref={commandRef}
      className={`w-full min-w-0 overflow-visible bg-transparent ${className ?? ""}`}
    >
      <div
        className="group border border-input px-3 py-2 text-sm ring-offset-background rounded-control focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2"
      >
        <div className="flex gap-1 flex-wrap items-center">
          {selectedOptions.slice(0, displayCount).map((option) => (
            <Badge
              key={option.value}
              variant="outline"
              className="max-w-full hover:bg-secondary/80"
            >
              <span className="min-w-0 truncate">{option.label}</span>
              <button
                type="button"
                aria-label={`Remove ${option.label}`}
                className="-my-3 -mr-3.5 ml-1 inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center ring-offset-background rounded-full outline-hidden focus:ring-2 focus:ring-ring focus:ring-offset-2"
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    handleUnselect(option.value)
                  }
                }}
                onMouseDown={(e) => {
                  e.preventDefault()
                  e.stopPropagation()
                }}
                onClick={() => handleUnselect(option.value)}
              >
                <X className="h-3 w-3 text-muted-foreground hover:text-foreground" />
              </button>
            </Badge>
          ))}
          {remainingCount > 0 && (
            <Badge variant="outline">+{remainingCount} more</Badge>
          )}
          <div 
            className="min-w-20 flex-1"
            onClick={() => {
              inputRef.current?.focus()
            }}
          >
            <div className="flex min-w-0 items-center gap-1">
              <Plus className="h-4 w-4 shrink-0 opacity-50" />
              <CommandPrimitive.Input
                ref={inputRef}
                id={id}
                placeholder={placeholder}
                className="flex h-8 w-full min-w-0 rounded-control bg-transparent py-3 text-sm outline-hidden placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50"
                onFocus={() => setOpen(true)}
              />
            </div>
          </div>
        </div>
      </div>
      {open && (
        <div className="relative mt-2">
          <div className="absolute w-full z-10 top-0 rounded-control border bg-popover text-popover-foreground shadow-overlay outline-hidden animate-in">
            <div className="flex items-center gap-2 p-2 border-b">
              {!atMax && (
                <>
                  <Button
                    variant="ghost"
                    size="compact"
                    className="h-8 text-xs"
                    onClick={(e) => {
                      e.preventDefault()
                      handleSelectAll()
                    }}
                  >
                    <CheckIcon className="mr-2 h-3 w-3" />
                    Select All
                  </Button>
                  <Separator orientation="vertical" className="h-4" />
                </>
              )}
              <Button
                variant="ghost"
                size="compact"
                className="h-8 text-xs"
                onClick={(e) => {
                  e.preventDefault()
                  handleClearAll()
                }}
              >
                <XIcon className="mr-2 h-3 w-3" />
                Clear All
              </Button>
            </div>
            <CommandList>
              <CommandGroup>
                {options.map((option) => {
                  const isSelected = selected.includes(option.value)
                  return (
                    <CommandItem
                      key={option.value}
                      value={option.label}
                      disabled={atMax && !isSelected}
                      onSelect={() => {
                        onChange(
                          isSelected
                            ? selected.filter((s) => s !== option.value)
                            : [...selected, option.value]
                        )
                        // Keep the dropdown open after selection
                        inputRef.current?.focus()
                      }}
                    >
                      <Checkbox checked={isSelected} />
                      {option.label}
                    </CommandItem>
                  )
                })}
              </CommandGroup>
            </CommandList>
          </div>
        </div>
      )}
    </Command>
  )
}
